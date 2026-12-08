// Disparo manual de uma regra pelo botão da tela de Automação.
import type { DeliveryTracker } from '../../../../../shared/deliveryMonitoring.ts';
import { setTimeout as sleep } from 'node:timers/promises';
import { queryRows, queryOne, execute } from '../../core/db/mysql.ts';
import { appNowSql, appTodayIso } from '../../../../../shared/dates.ts';
import {
  enviarMensagemModeloComRetry,
  verificarConexaoSessao,
} from '../whatsapp/whatsapp.ts';
import {
  consultaDestinatariosCobranca,
  agruparAvisosCobranca,
  contextoAvisoCobranca,
  regraPorVencimento,
  mensagemCobrancaPorAcesso,
} from './cobrancaDestinatarios.ts';
import { getPixConfig } from '../payments/pixConfig.ts';
import { delayEntreEnvios } from './cobrancaRitmo.ts';
import {
  enviarComRegistro,
  ensureCobrancasEnviosTable,
  finalizarGrupoCobranca,
  reservarGrupoCobranca,
} from './cobrancaEnvioRegistro.ts';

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
