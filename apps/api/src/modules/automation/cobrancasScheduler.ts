// Agendador das cobranças automáticas: roda a cada virada de minuto e envia
// as regras de cada conta. As partes ficam em arquivos próprios:
// cobrancaAutomatica.ts (uma regra), cobrancaDisparoManual.ts (botão da tela),
// cobrancaEnvioRegistro.ts (reservas e resultados) e cobrancaRitmo.ts (pausas).
import { automationsEnabled } from '../../core/security/automationPolicy.ts';
import type { SchedulerObserver } from '../monitoring/schedulerHealth.ts';
import type { DeliveryTracker } from '../../../../../shared/deliveryMonitoring.ts';
import { setTimeout as sleep } from 'node:timers/promises';
import { queryRows } from '../../core/db/mysql.ts';
import { env } from '../../core/config/env.ts';
import {
  appHhmm,
  appTodayIso,
  appWeekday,
} from '../../../../../shared/dates.ts';
import { createLogger } from '../../core/lib/logger.ts';
import { withSchedulerLock } from './schedulerLock.ts';
import { ensureCobrancasEnviosTable } from './cobrancaEnvioRegistro.ts';
import {
  processarCobrancaAutomatica,
  type ContextoCobranca,
} from './cobrancaAutomatica.ts';
export { dispararRegraManual } from './cobrancaDisparoManual.ts';
export {
  ensureCobrancasEnviosTable,
  reservarEnvioCobranca,
  finalizarEnvioCobranca,
} from './cobrancaEnvioRegistro.ts';
const logger = createLogger('agendador-cobrancas');
let timer = null;
// Evita sobrepor ciclos do timer enquanto um lote ainda está sendo enviado.
let rodando = false;
let observer: SchedulerObserver | undefined;
let tracker: DeliveryTracker | undefined;
const shutdownSignal = new AbortController();
export async function stopCobrancasScheduler() {
  observer?.stop();
  shutdownSignal.abort();
  if (timer) clearTimeout(timer);
  timer = null;
  while (rodando) await sleep(50);
}
async function esperarEnvio(ms) {
  try {
    await sleep(ms, undefined, { signal: shutdownSignal.signal });
  } catch (error) {
    if (!shutdownSignal.signal.aborted) throw error;
  }
}
export function startCobrancasScheduler(
  monitor?: SchedulerObserver,
  deliveryTracker?: DeliveryTracker,
) {
  if (!automationsEnabled(env) || shutdownSignal.signal.aborted || timer)
    return;
  observer = monitor;
  tracker = deliveryTracker;
  observer?.start();
  const tick = () => {
    manterApiWhatsappAtiva();
    void executarCobrancasAutomaticas().catch((error) =>
      logger.error('erro no agendador de cobranças', error),
    );
  };
  const schedule = () => {
    if (shutdownSignal.signal.aborted) return;
    // Recalcula a próxima virada; iniciar às 14:58:54 não desloca todos os ciclos.
    timer = setTimeout(
      () => {
        schedule();
        tick();
      },
      60000 - (Date.now() % 60000),
    );
  };
  schedule();
  tick();
}
// A hospedagem encerra a API do WhatsApp quando ela fica ociosa. Dormindo, ela
// não envia na hora, não recebe as confirmações de entrega e não atende os
// pedidos de reenvio do celular do cliente ("Aguardando mensagem"). Um acesso
// por minuto mantém a API e a sessão ativas enquanto o painel estiver no ar.
function manterApiWhatsappAtiva() {
  const base = String(env.whatsapp.sessionApiUrl || '').replace(/\/+$/, '');
  if (!base) return;
  void fetch(`${base}/health`, { signal: AbortSignal.timeout(20000) }).catch(
    () => {
      /* A próxima rodada tenta de novo; o envio confere a conexão. */
    },
  );
}
export async function executarCobrancasAutomaticas() {
  if (!automationsEnabled(env) || shutdownSignal.signal.aborted)
    return { skipped: true };
  if (rodando) return { skipped: true };
  rodando = true;
  observer?.checking();
  try {
    const locked = await withSchedulerLock('cobrancas', () =>
      executarCobrancasAutomaticasInterno(),
    );
    if (!locked.acquired) {
      observer?.idle();
      return { skipped: true, reason: 'already-running' };
    }
    const result = locked.value!;
    observer?.idle();
    return result;
  } catch (error) {
    observer?.failed();
    throw error;
  } finally {
    rodando = false;
  }
}

// Execução avulsa (cron da hospedagem): usa o observador e o rastreador
// informados só durante esta rodada.
export async function executarCobrancasAutomaticasUmaVez(
  monitor?: SchedulerObserver,
  deliveryTracker?: DeliveryTracker,
) {
  const previousObserver = observer;
  const previousTracker = tracker;
  observer = monitor;
  tracker = deliveryTracker;
  try {
    return await executarCobrancasAutomaticas();
  } finally {
    observer = previousObserver;
    tracker = previousTracker;
  }
}

async function executarCobrancasAutomaticasInterno() {
  await ensureCobrancasEnviosTable();
  const now = new Date();
  const hhmm = appHhmm(now);
  const weekday = appWeekday(now);
  const today = appTodayIso(now);
  const cobrancas = await queryRows(
    `SELECT c.id, c.titulo, c.user_id AS userId, c.tipo, c.periodo, c.tipo_periodo AS tipoPeriodo, c.hora_envio AS horaEnvio, c.dias_semana AS diasSemana,
            (DATE(c.ultima_execucao) = :today) AS jaRodouHoje, c.min_delay AS minDelay, c.max_delay AS maxDelay,
            c.filtro_servidor AS filtroServidor, c.filtro_plano AS filtroPlano,
            c.filtro_arquivados AS filtroArquivados,
            c.rodape_antiban AS rodapeAntiban, c.envio_lotes AS envioLotes, c.lote_tamanho AS loteTamanho, c.lote_pausa AS lotePausa,
            c.campanha_config AS campanhaConfig,
            m.mensagem, m.media_tipo AS mediaTipo, m.media_path AS mediaPath
       FROM cobrancas c LEFT JOIN mensagens m ON m.id = c.mensagem_id AND m.user_id = c.user_id
      WHERE c.automatica = 1 AND c.status = 'Ativo'`,
    { today },
  );
  observer?.checked();
  const errors: unknown[] = [];
  const context: ContextoCobranca = {
    now,
    hhmm,
    weekday,
    today,
    errors,
    shutdownSignal,
    getTracker: () => tracker,
    esperarEnvio,
  };
  const byUser = new Map<number, typeof cobrancas>();
  for (const cobranca of cobrancas) {
    const key = Number(cobranca.userId);
    const rules = byUser.get(key) ?? [];
    rules.push(cobranca);
    byUser.set(key, rules);
  }
  // Prioriza regras com hora mais recente e processa usuários em paralelo.
  // Uma lista extensa de outra conta não deve segurar o envio desta conta.
  const userQueues = Array.from(byUser.values());
  for (const rules of userQueues)
    rules.sort((a, b) =>
      String(b.horaEnvio || '').localeCompare(String(a.horaEnvio || '')),
    );
  const queue: Array<{ rules: typeof cobrancas; index: number }> =
    userQueues.map((rules) => ({ rules, index: 0 }));
  const concurrency = Math.min(4, queue.length);
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (queue.length && !shutdownSignal.signal.aborted) {
        const task = queue.shift()!;
        await processarCobrancaAutomatica(task.rules[task.index], context);
        if (task.index + 1 < task.rules.length)
          queue.push({ rules: task.rules, index: task.index + 1 });
      }
    }),
  );
  // Uma regra com problema não bloqueia as demais, mas o monitor indica a falha.
  if (errors.length)
    throw new AggregateError(errors, 'Falha ao executar regras de cobrança.');
  return {};
}
