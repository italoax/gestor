import { automationsEnabled } from '../../core/security/automationPolicy.ts';
import type { SchedulerObserver } from '../monitoring/schedulerHealth.ts';
import type {
  DeliveryTracker,
  DeliveryOrigin,
} from '../../../../../shared/deliveryMonitoring.ts';
import type { RowDataPacket } from 'mysql2/promise';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  queryRows,
  queryOne,
  execute,
  withTransaction,
} from '../../core/db/mysql.ts';
import { env } from '../../core/config/env.ts';
import {
  appHhmm,
  appNowSql,
  appTodayIso,
  appWeekday,
} from '../../../../../shared/dates.ts';
import {
  aguardarSessaoConectada,
  enviarMensagemModeloComRetry,
  verificarConexaoSessao,
} from '../whatsapp/whatsapp.ts';
import { ensureCobrancasEnviosSchema } from './cobrancasEnviosSchema.ts';
import {
  consultaDestinatariosCobranca,
  consultaReservaTesteAnterior,
  agruparAvisosCobranca,
  contextoAvisoCobranca,
  regraPorVencimento,
  regraEmMinutos,
  mensagemCobrancaPorAcesso,
} from './cobrancaDestinatarios.ts';
import { getPixConfig } from '../payments/pixConfig.ts';
import { createLogger } from '../../core/lib/logger.ts';
import { withSchedulerLock } from './schedulerLock.ts';
import {
  lerCampanha,
  campanhaExpirada,
  campanhaPodeExecutar,
  dataReservaCampanha,
} from './campanhas.ts';
const logger = createLogger('agendador-cobrancas');
let timer = null;
// Evita sobrepor ciclos do timer enquanto um lote ainda está sendo enviado.
let rodando = false;
let observer: SchedulerObserver | undefined;
let tracker: DeliveryTracker | undefined;
async function enviarComRegistro(
  monitor: DeliveryTracker | undefined,
  rule,
  client,
  origin: DeliveryOrigin,
  reference: Date,
  send,
) {
  let attempt: string | undefined;
  try {
    attempt = await monitor?.begin(rule, client, origin, reference);
  } catch (error) {
    logger.error('não foi possível registrar o início do envio', error);
  }
  try {
    const result = await send();
    if (attempt)
      await monitor!
        .finish(attempt, result)
        .catch((error) =>
          logger.error(
            'não foi possível registrar o resultado do envio',
            error,
          ),
        );
    return result;
  } catch (error) {
    if (attempt)
      await monitor!
        .finish(attempt, { ok: false, retrySafe: false })
        .catch((logError) =>
          logger.error('não foi possível registrar o erro do envio', logError),
        );
    throw error;
  }
}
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
// Intervalo aleatório entre cada envio para reduzir o risco de bloqueio do WhatsApp.
// Usa o min/max da própria regra (em segundos) se definidos; senão cai no padrão de WA_SEND_MIN/MAX_DELAY.
function delayEntreEnvios(minOverride, maxOverride) {
  const minSec =
    minOverride != null && Number.isFinite(minOverride)
      ? Math.max(0, minOverride)
      : Number.isFinite(env.whatsapp.sendMinDelaySec)
        ? Math.max(0, env.whatsapp.sendMinDelaySec)
        : 3;
  const maxSec =
    maxOverride != null && Number.isFinite(maxOverride)
      ? Math.max(minSec, maxOverride)
      : Number.isFinite(env.whatsapp.sendMaxDelaySec)
        ? Math.max(minSec, env.whatsapp.sendMaxDelaySec)
        : Math.max(minSec, 7);
  const minMs = minSec * 1000;
  const maxMs = maxSec * 1000;
  return minMs + Math.floor(Math.random() * (maxMs - minMs + 1));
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
  const context = { now, hhmm, weekday, today, errors };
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

async function processarCobrancaAutomatica(
  cobranca,
  { now, hhmm, weekday, today, errors },
) {
    try {
      if (shutdownSignal.signal.aborted) return { skipped: true };
      let campanha;
      try {
        campanha = lerCampanha(cobranca.campanhaConfig);
      } catch (error) {
        logger.error('configuração de campanha inválida', error);
        await execute(
          "UPDATE cobrancas SET status='Pausada', automatica=0 WHERE id=:id AND user_id=:userId",
          { id: cobranca.id, userId: cobranca.userId },
        );
        return;
      }
      const unico = campanha?.modo === 'unico';
      if (campanhaExpirada(campanha, today)) {
        await execute(
          "UPDATE cobrancas SET status='Pausada', automatica=0 WHERE id=:id AND user_id=:userId AND status='Ativo'",
          { id: cobranca.id, userId: cobranca.userId },
        );
        return;
      }
      if (
        unico &&
        !campanhaPodeExecutar(
          campanha,
          today,
          hhmm,
          String(cobranca.horaEnvio).slice(0, 5),
        )
      )
        return;
      // Robusto a minuto perdido / reinício: dispara no primeiro tick a partir da hora configurada.
      if (
        !unico &&
        !regraEmMinutos(cobranca) &&
        cobranca.horaEnvio &&
        hhmm < String(cobranca.horaEnvio).slice(0, 5)
      )
        return;
      if (!unico && !deveExecutarNoDia(cobranca.diasSemana, weekday)) return;
      if (!unico && !regraEmMinutos(cobranca) && cobranca.jaRodouHoje) return;
      const { from, params } = consultaDestinatariosCobranca(
        cobranca.userId,
        cobranca,
        appTodayIso(now),
        now,
      );
      const clientes = agruparAvisosCobranca(
        await queryRows(
          `SELECT * ${from} ORDER BY id, acessoChave = 'principal' DESC`,
          params,
        ),
        cobranca,
      );
      // Sessão do WhatsApp = dispositivo principal do usuário (não o servidor do cliente).
      const sessaoWa =
        (
          await queryRows(
            'SELECT sessao FROM whatsapp_devices WHERE user_id = :userId ORDER BY principal DESC, id ASC LIMIT 1',
            { userId: cobranca.userId },
          )
        )[0]?.sessao ?? '';
      // Se o usuário não tem nenhum dispositivo cadastrado, pula a regra inteira —
      // antes caía no session "default" e mandava pelo dispositivo de outra conta.
      if (!sessaoWa) {
        logger.warn(
          `regra ${cobranca.id} sem dispositivo WhatsApp do usuário ${cobranca.userId}; pulando`,
        );
        return;
      }
      // Sem conexão, nada é reservado nem marcado como executado: a regra é
      // tentada de novo na próxima rodada, em vez de acumular falhas e pausar.
      const conexao = await aguardarSessaoConectada(sessaoWa);
      if (!conexao.connected) {
        logger.warn(
          `regra ${cobranca.id}: WhatsApp do usuário ${cobranca.userId} desconectado; nova tentativa na próxima rodada`,
        );
        return;
      }
      // Config PIX do dono da regra — alimenta a tag {pix} nas mensagens automaticas.
      // Buscada 1x por cobranca (o service cacheia 60s de qualquer forma).
      const pixCfg = await getPixConfig(cobranca.userId);
      let enviadosNestaCobranca = 0;
      let falhasSeguidas = 0;
      let circuitBreaker = false;
      let interrompida = false;
      for (const grupo of clientes) {
        if (shutdownSignal.signal.aborted) return { skipped: true };
        // Espaça os envios (menos antes do primeiro) para não disparar em rajada.
        if (enviadosNestaCobranca > 0)
          await esperarEnvio(
            delayEntreEnvios(cobranca.minDelay, cobranca.maxDelay),
          );
        // Envio em lotes: a cada N mensagens, pausa o tempo configurado antes de continuar.
        if (cobranca.envioLotes && enviadosNestaCobranca > 0) {
          const tamanho = Math.max(1, Number(cobranca.loteTamanho) || 20);
          if (enviadosNestaCobranca % tamanho === 0) {
            const pausaSec = Math.max(0, Number(cobranca.lotePausa) || 60);
            if (pausaSec > 0) await esperarEnvio(pausaSec * 1000);
          }
        }
        if (shutdownSignal.signal.aborted) return { skipped: true };
        // Releia depois das pausas: desativar uma regra também deve parar seu lote.
        const atual = await queryOne(
          'SELECT status, automatica, campanha_config AS campanhaConfig FROM cobrancas WHERE id=:id AND user_id=:userId',
          { id: cobranca.id, userId: cobranca.userId },
        );
        if (
          !atual ||
          atual.status !== 'Ativo' ||
          !Number(atual.automatica) ||
          (campanha &&
            JSON.stringify(lerCampanha(atual.campanhaConfig)) !==
              JSON.stringify(campanha))
        ) {
          interrompida = true;
          break;
        }
        const reservados = await reservarGrupoCobranca(
          cobranca,
          grupo.acessosCobranca,
          now,
        );
        if (!reservados.length) continue;
        const acessos = reservados.map((r) => r.cliente);
        const cliente = {
          ...contextoAvisoCobranca(acessos),
          acessosCobranca: acessos,
        };
        enviadosNestaCobranca += 1;
        // Cada mensagem já fica diferente pelos placeholders ({nome}, {vencimento}, {valor}…),
        // então não precisamos de rodapé anti-ban — o conteúdo nunca é idêntico entre clientes.
        const mensagemBase =
          campanha?.mensagem ||
          cobranca.mensagem ||
          'Olá {nome}, seu plano {plano} vence em {vencimento}. Valor: {valor}.';
        const result = await enviarComRegistro(
          tracker,
          cobranca,
          cliente,
          'automatico',
          now,
          () =>
            enviarMensagemModeloComRetry(
              sessaoWa,
              cliente,
              {
                mensagem: regraPorVencimento(cobranca)
                  ? mensagemCobrancaPorAcesso(mensagemBase, cliente)
                  : mensagemBase,
                mediaTipo: campanha ? null : cobranca.mediaTipo,
                mediaPath: campanha ? null : cobranca.mediaPath,
              },
              undefined,
              undefined,
              pixCfg,
            ),
        );
        await finalizarGrupoCobranca(
          reservados.map((r) => r.id),
          result.ok,
          result.error,
          !result.ok && result.retrySafe !== true,
        );
        // Circuit-breaker: 5 erros seguidos = WhatsApp provavelmente caiu/banido.
        // Pausa a regra (status 'Pausada' não bate no WHERE do agendador) pra não
        // continuar martelando e piorar a situação.
        if (result.ok) {
          falhasSeguidas = 0;
        } else {
          falhasSeguidas += 1;
          if (falhasSeguidas >= 5) {
            circuitBreaker = true;
            break;
          }
        }
      }
      if (circuitBreaker) {
        await execute(
          "UPDATE cobrancas SET status = 'Pausada' WHERE id = :id",
          {
            id: cobranca.id,
          },
        );
        console.warn(
          `Regra ${cobranca.id} pausada por 5 falhas seguidas de envio.`,
        );
      }
      if (shutdownSignal.signal.aborted) return { skipped: true };
      if (interrompida) return;
      if (unico) {
        await execute(
          `UPDATE cobrancas SET
        status=IF((SELECT COUNT(*) FROM cobrancas_envios WHERE cobranca_id=:id AND data_envio=:data AND status='enviado')=:total,'Concluído','Pausada'),
        automatica=0 WHERE id=:id AND user_id=:userId AND status='Ativo'`,
          {
            id: cobranca.id,
            userId: cobranca.userId,
            data: campanha.data,
            total: clientes.length,
          },
        );
      }
      await execute(
        'UPDATE cobrancas SET ultima_execucao = :ultimaExecucao WHERE id = :id',
        { id: cobranca.id, ultimaExecucao: appNowSql(now) },
      );
    } catch (error) {
      errors.push(error);
      logger.error(`erro ao executar a regra ${cobranca.id}`, error);
    }
}
// Disparo manual de uma regra (botão "▶" no card da automação). Ignora hora_envio,
// dias da semana e ultima_execucao do dia, mas continua passando pela reserva em
// cobrancas_envios — então clientes que já receberam hoje por essa regra não
// recebem duas vezes (segura contra cliques duplos no botão).
export async function dispararRegraManual(
  userId,
  regraId,
  deliveryTracker?: DeliveryTracker,
) {
  if (
    !Number.isSafeInteger(Number(userId)) ||
    Number(userId) <= 0 ||
    !Number.isSafeInteger(Number(regraId)) ||
    Number(regraId) <= 0
  )
    return { ok: false, error: 'Regra inválida.' };
  await ensureCobrancasEnviosTable();
  const cobranca = await queryOne(
    `SELECT c.id, c.titulo, c.user_id AS userId, c.tipo, c.periodo, c.tipo_periodo AS tipoPeriodo, c.hora_envio AS horaEnvio, c.dias_semana AS diasSemana,
            0 AS jaRodouHoje, c.min_delay AS minDelay, c.max_delay AS maxDelay,
            c.filtro_servidor AS filtroServidor, c.filtro_plano AS filtroPlano,
            c.filtro_arquivados AS filtroArquivados,
            c.rodape_antiban AS rodapeAntiban, c.envio_lotes AS envioLotes, c.lote_tamanho AS loteTamanho, c.lote_pausa AS lotePausa,
            c.campanha_config AS campanhaConfig,
            m.mensagem, m.media_tipo AS mediaTipo, m.media_path AS mediaPath
       FROM cobrancas c LEFT JOIN mensagens m ON m.id = c.mensagem_id AND m.user_id = c.user_id
      WHERE c.id = :regraId AND c.user_id = :userId
      LIMIT 1`,
    { regraId, userId },
  );
  if (!cobranca) return { ok: false, error: 'Regra não encontrada.' };
  if (cobranca.campanhaConfig != null)
    return {
      ok: false,
      error: 'Este envio segue o agendamento da aba Envios automáticos.',
    };
  const now = new Date();
  const { from, params } = consultaDestinatariosCobranca(
    userId,
    cobranca,
    appTodayIso(now),
    now,
  );
  const clientes = agruparAvisosCobranca(
    await queryRows(
      `SELECT * ${from} ORDER BY id, acessoChave = 'principal' DESC`,
      params,
    ),
    cobranca,
  );
  const sessaoWa =
    (
      await queryRows(
        'SELECT sessao FROM whatsapp_devices WHERE user_id = :userId ORDER BY principal DESC, id ASC LIMIT 1',
        { userId },
      )
    )[0]?.sessao ?? '';
  if (!sessaoWa)
    return {
      ok: false,
      error: 'Cadastre um dispositivo em WhatsApp antes de disparar a regra.',
    };
  const pixCfg = await getPixConfig(userId);
  // Pré-check: se o WhatsApp está desconectado, falha cedo sem reservar nada.
  // Evita marcar clientes como "erro" desnecessariamente quando o usuário só
  // precisa reconectar antes.
  const conexao = await verificarConexaoSessao(sessaoWa);
  if (!conexao.connected) {
    return {
      ok: false,
      error:
        conexao.error || 'WhatsApp desconectado. Reconecte antes de disparar.',
    };
  }
  let tentativasNestaCobranca = 0;
  let enviadosNestaCobranca = 0;
  let falhas = 0;
  let semConfirmacao = 0;
  let falhasSeguidas = 0;
  let circuitBreaker = false;
  for (const grupo of clientes) {
    const reservados = await reservarGrupoCobranca(
      cobranca,
      grupo.acessosCobranca,
      now,
    );
    if (!reservados.length) continue;
    const acessos = reservados.map((r) => r.cliente);
    const cliente = {
      ...contextoAvisoCobranca(acessos),
      acessosCobranca: acessos,
    };
    if (tentativasNestaCobranca > 0)
      await sleep(delayEntreEnvios(cobranca.minDelay, cobranca.maxDelay));
    if (cobranca.envioLotes && tentativasNestaCobranca > 0) {
      const tamanho = Math.max(1, Number(cobranca.loteTamanho) || 20);
      if (tentativasNestaCobranca % tamanho === 0) {
        const pausaSec = Math.max(0, Number(cobranca.lotePausa) || 60);
        if (pausaSec > 0) await sleep(pausaSec * 1000);
      }
    }
    tentativasNestaCobranca += 1;
    const mensagemBase =
      cobranca.mensagem ||
      'Olá {nome}, seu plano {plano} vence em {vencimento}. Valor: {valor}.';
    const result = await enviarComRegistro(
      deliveryTracker,
      cobranca,
      cliente,
      'manual',
      now,
      () =>
        enviarMensagemModeloComRetry(
          sessaoWa,
          cliente,
          {
            mensagem: regraPorVencimento(cobranca)
              ? mensagemCobrancaPorAcesso(mensagemBase, cliente)
              : mensagemBase,
            mediaTipo: cobranca.mediaTipo,
            mediaPath: cobranca.mediaPath,
          },
          undefined,
          undefined,
          pixCfg,
        ),
    );
    await finalizarGrupoCobranca(
      reservados.map((r) => r.id),
      result.ok,
      result.error,
      !result.ok && result.retrySafe !== true,
    );
    if (result.ok) {
      enviadosNestaCobranca += 1;
      falhasSeguidas = 0;
    } else {
      falhas += 1;
      if (result.retrySafe !== true) semConfirmacao += 1;
      falhasSeguidas += 1;
      if (falhasSeguidas >= 5) {
        circuitBreaker = true;
        break;
      }
    }
  }
  if (circuitBreaker) {
    await execute("UPDATE cobrancas SET status = 'Pausada' WHERE id = :id", {
      id: cobranca.id,
    });
  }
  await execute(
    'UPDATE cobrancas SET ultima_execucao = :ultimaExecucao WHERE id = :id',
    { id: cobranca.id, ultimaExecucao: appNowSql(now) },
  );
  return {
    ok: !circuitBreaker && falhas === 0,
    enviados: enviadosNestaCobranca,
    falhas,
    semConfirmacao,
    bloqueados: clientes.length - tentativasNestaCobranca,
    elegiveis: clientes.length,
    error: circuitBreaker
      ? 'Regra pausada: 5 falhas seguidas de envio. Reative depois de checar a conexão do WhatsApp.'
      : falhas > 0
        ? `${enviadosNestaCobranca} mensagem(ns) enviada(s); ${falhas} sem envio confirmado. ${semConfirmacao > 0 ? 'Confira os envios sem confirmação no WhatsApp; eles não serão repetidos automaticamente.' : 'Reconecte o WhatsApp e tente recuperar os pendentes novamente.'}`
        : undefined,
  };
}
async function reservarGrupoCobranca(cobranca, clientes, now) {
  const reservar = async (conn?: import('mysql2/promise').PoolConnection) => {
    const reservas = [];
    for (const cliente of clientes) {
      const chave = regraPorVencimento(cobranca)
        ? cliente.acessoChave || 'principal'
        : 'principal';
      const id = await reservarEnvioCobranca(
        cobranca.id,
        cliente.id,
        now,
        chave,
        conn,
        dataReservaCampanha(cobranca.campanhaConfig, appTodayIso(now)),
      );
      if (id) reservas.push({ id, cliente });
    }
    return reservas;
  };
  const campanha = lerCampanha(cobranca.campanhaConfig);
  if (String(cobranca.tipo).toLowerCase().trim() === 'fim do teste')
    return withTransaction(async (conn) => {
      // Revalida após as pausas do lote: o teste pode ter acabado, sido
      // arquivado ou convertido em cliente desde a primeira consulta.
      const [locked] = await conn.query<RowDataPacket[]>(
        'SELECT id FROM clientes WHERE id = :id AND user_id = :userId FOR UPDATE',
        { id: clientes[0].id, userId: cobranca.userId },
      );
      if (!locked.length) return [];
      const current = new Date();
      const query = consultaDestinatariosCobranca(cobranca.userId, cobranca, appTodayIso(current), current);
      const [eligible] = await conn.query<RowDataPacket[]>(
        `SELECT * ${query.from} AND id = :clientId`,
        { ...query.params, clientId: clientes[0].id },
      );
      if (!eligible.length) return [];
      const cliente = eligible[0];
      // A janela pode atravessar a meia-noite. Uma reserva do dia anterior
      // continua bloqueando envios repetidos para o mesmo teste.
      const reservation = consultaReservaTesteAnterior(cobranca, cliente);
      const [previous] = await conn.query<RowDataPacket[]>(
        reservation.sql,
        reservation.params,
      );
      if (previous.length) return [];
      const id = await reservarEnvioCobranca(cobranca.id, cliente.id, current, 'principal', conn);
      return id ? [{ id, cliente }] : [];
    });
  if (campanha)
    return withTransaction(async (conn) => {
      const [rows] = await conn.query<RowDataPacket[]>(
        'SELECT status, campanha_config AS campanhaConfig FROM cobrancas WHERE id=:id AND user_id=:userId FOR UPDATE',
        { id: cobranca.id, userId: cobranca.userId },
      );
      if (
        !rows.length ||
        rows[0].status !== 'Ativo' ||
        JSON.stringify(lerCampanha(rows[0].campanhaConfig)) !==
          JSON.stringify(campanha)
      )
        return [];
      return reservar(conn);
    });
  if (clientes.length === 1) return reservar();
  // Reserva todos os acessos juntos antes do envio, inclusive em disparos simultâneos.
  return withTransaction(async (conn) => {
    const [rows] = await conn.query<RowDataPacket[]>(
      'SELECT id FROM clientes WHERE id = :id AND user_id = :userId FOR UPDATE',
      { id: clientes[0].id, userId: cobranca.userId },
    );
    if (!rows.length) return [];
    return reservar(conn);
  });
}
export async function ensureCobrancasEnviosTable() {
  await ensureCobrancasEnviosSchema();
}
export async function reservarEnvioCobranca(
  cobrancaId,
  clienteId,
  now = new Date(),
  acessoChave = 'principal',
  conn,
  dataReferencia?: string,
) {
  await ensureCobrancasEnviosTable();
  const dataEnvio = dataReferencia || appTodayIso(now);
  const executar = conn
    ? async (sql, params) => (await conn.execute(sql, params))[0]
    : execute;
  const buscar = conn
    ? async (sql, params) => (await conn.query(sql, params))[0][0]
    : queryOne;
  const insert = await executar(
    `INSERT IGNORE INTO cobrancas_envios (cobranca_id, cliente_id, acesso_chave, data_envio, status)
     VALUES (:cobrancaId, :clienteId, :acessoChave, :dataEnvio, 'pendente')`,
    { cobrancaId, clienteId, acessoChave, dataEnvio },
  );
  if (insert.affectedRows > 0) return insert.insertId;
  // Só recupera falhas comprovadamente anteriores ao envio. Erros antigos sem
  // essa garantia, envios confirmados e tentativas em andamento ficam bloqueados.
  const retry = await executar(
    `UPDATE cobrancas_envios SET status = 'pendente', erro = NULL
      WHERE cobranca_id = :cobrancaId AND cliente_id = :clienteId AND acesso_chave = :acessoChave
        AND data_envio = :dataEnvio AND status = 'nao_enviado'`,
    { cobrancaId, clienteId, acessoChave, dataEnvio },
  );
  if (retry.affectedRows === 0) return 0;
  const row = await buscar(
    `SELECT id FROM cobrancas_envios
      WHERE cobranca_id = :cobrancaId AND cliente_id = :clienteId AND acesso_chave = :acessoChave AND data_envio = :dataEnvio LIMIT 1`,
    { cobrancaId, clienteId, acessoChave, dataEnvio },
  );
  return row?.id ?? 0;
}
async function finalizarGrupoCobranca(ids, enviado, erro, incerto = false) {
  if (ids.length === 1)
    return finalizarEnvioCobranca(ids[0], enviado, erro, incerto);
  const params = {
    status: enviado ? 'enviado' : incerto ? 'incerto' : 'nao_enviado',
    erro: enviado
      ? null
      : String(erro || 'Falha ao enviar mensagem').slice(0, 2000),
  };
  const placeholders = ids.map((id, i) => {
    params['id' + i] = id;
    return ':id' + i;
  });
  await execute(
    'UPDATE cobrancas_envios SET status = :status, erro = :erro WHERE id IN (' +
      placeholders.join(',') +
      ')',
    params,
  );
}
export async function finalizarEnvioCobranca(
  reservaId,
  enviado,
  erro,
  incerto = false,
) {
  await execute(
    `UPDATE cobrancas_envios
        SET status = :status, erro = :erro
      WHERE id = :reservaId`,
    {
      reservaId,
      status: enviado ? 'enviado' : incerto ? 'incerto' : 'nao_enviado',
      erro: enviado
        ? null
        : String(erro || 'Falha ao enviar mensagem').slice(0, 2000),
    },
  );
}
function valoresDiasSemana(dias) {
  return String(dias ?? '')
    .split(',')
    .filter((item) => item.trim() !== '')
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isInteger(item));
}
function deveExecutarNoDia(dias, weekdayZeroBase) {
  const valores = valoresDiasSemana(dias);
  if (!valores.length) return true;
  // Formulário novo salva 0..6 (Dom..Sáb). Dados antigos/importados podem vir 1..7 (Seg..Dom).
  const pareceOneBase = valores.every((dia) => dia >= 1 && dia <= 7);
  const weekdayOneBase = weekdayZeroBase === 0 ? 7 : weekdayZeroBase;
  return pareceOneBase
    ? valores.includes(weekdayOneBase)
    : valores.includes(weekdayZeroBase);
}
