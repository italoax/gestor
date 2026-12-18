// Envio automático de uma regra de cobrança num ciclo do agendador:
// confere horário e dia, escolhe os clientes e envia com pausas e lotes.
import type { DeliveryTracker } from '../../../../../shared/deliveryMonitoring.ts';
import { queryRows, queryOne, execute } from '../../core/db/mysql.ts';
import { appNowSql, appTodayIso } from '../../../../../shared/dates.ts';
import {
  aguardarSessaoConectada,
  enviarMensagemModeloComRetry,
} from '../whatsapp/whatsapp.ts';
import {
  consultaDestinatariosCobranca,
  agruparAvisosCobranca,
  contextoAvisoCobranca,
  regraPorVencimento,
  regraEmMinutos,
  mensagemCobrancaPorAcesso,
} from './cobrancaDestinatarios.ts';
import { getPixConfig } from '../payments/pixConfig.ts';
import { createLogger } from '../../core/lib/logger.ts';
import {
  lerCampanha,
  campanhaExpirada,
  campanhaPodeExecutar,
} from './campanhas.ts';
import { delayEntreEnvios, deveExecutarNoDia } from './cobrancaRitmo.ts';
import {
  enviarComRegistro,
  finalizarGrupoCobranca,
  reservarGrupoCobranca,
} from './cobrancaEnvioRegistro.ts';
import {
  campaignMediaPath,
  campaignMediaType,
} from '../../../../../shared/campaignMedia.ts';
const logger = createLogger('agendador-cobrancas');

// O que o ciclo do agendador passa para cada regra.
export interface ContextoCobranca {
  now: Date;
  hhmm: string;
  weekday: number;
  today: string;
  errors: unknown[];
  shutdownSignal: AbortController;
  // Lido a cada envio: uma execução avulsa pode trocar o rastreador.
  getTracker: () => DeliveryTracker | undefined;
  esperarEnvio: (ms: number) => Promise<void>;
}

export async function processarCobrancaAutomatica(
  cobranca,
  { now, hhmm, weekday, today, errors, shutdownSignal, getTracker, esperarEnvio }: ContextoCobranca,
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
          getTracker(),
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
                mediaTipo: campanha
                  ? campaignMediaType(campanha.midia?.arquivo)
                  : cobranca.mediaTipo,
                mediaPath: campanha
                  ? campanha.midia
                    ? campaignMediaPath(cobranca.userId, campanha.midia.arquivo)
                    : null
                  : cobranca.mediaPath,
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
