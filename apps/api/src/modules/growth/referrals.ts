// Recompensa por indicação: quando um cliente indicado faz o primeiro
// pagamento, quem indicou ganha dias no vencimento. Roda no agendador de
// automações; a chave única (user_id, indicado_id) impede bônus em dobro.
import {
  queryRows as defaultQueryRows,
  withTransaction as defaultWithTransaction,
} from '../../core/db/mysql.ts';
import { appTodayIso } from '../../../../../shared/dates.ts';
import { ensureGrowthSchema } from './growthSchema.ts';

export const MAX_DIAS_INDICACAO = 365;

export function somarDias(dataIso: string, dias: number) {
  const data = new Date(`${dataIso}T00:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

// O bônus conta a partir do vencimento atual; se já venceu, a partir de hoje.
export function vencimentoComBonus(vencimento: string, hoje: string, dias: number) {
  const base = vencimento && vencimento > hoje ? vencimento : hoje;
  return somarDias(base, dias);
}

const dataBr = (iso: string) => iso.split('-').reverse().join('/');

// Indicados que já pagaram e ainda não deram bônus a ninguém.
export const PENDENTES_SQL = `SELECT c.id AS indicadoId, c.user_id AS userId, c.nome AS indicadoNome,
       c.indicado_por AS indicadorId, u.indicacao_dias AS dias
  FROM clientes c
  JOIN users u ON u.id = c.user_id AND u.indicacao_dias > 0
  JOIN clientes i ON i.id = c.indicado_por AND i.user_id = c.user_id AND i.id <> c.id
  LEFT JOIN indicacao_recompensas r ON r.user_id = c.user_id AND r.indicado_id = c.id
 WHERE c.indicado_por IS NOT NULL AND r.id IS NULL
   AND EXISTS (SELECT 1 FROM transacoes t
                WHERE t.user_id = c.user_id AND t.cliente_id = c.id AND t.valor_venda > 0)
   AND (:userId IS NULL OR c.user_id = :userId)
 ORDER BY c.id LIMIT 50`;

export function createReferralRewards({
  queryRows = defaultQueryRows,
  withTransaction = defaultWithTransaction,
  ensureSchema = ensureGrowthSchema,
  today = appTodayIso,
}: Record<string, any> = {}) {
  // Devolve quantos bônus foram dados. userId limita a uma conta.
  return async function processar(userId: number | null = null) {
    await ensureSchema();
    const pendentes = await queryRows(PENDENTES_SQL, { userId });
    let concedidos = 0;
    for (const pendente of pendentes) {
      const dias = Math.min(MAX_DIAS_INDICACAO, Math.max(0, Number(pendente.dias) || 0));
      if (!dias) continue;
      const concedido = await withTransaction(async (conn) => {
        const [[indicador]] = await conn.query(
          `SELECT id, nome, vencimento, status, arquivado FROM clientes
            WHERE id = :id AND user_id = :userId LIMIT 1 FOR UPDATE`,
          { id: pendente.indicadorId, userId: pendente.userId },
        );
        // Só cliente ativo recebe bônus; arquivado ou em teste fica sem.
        const elegivel =
          indicador && indicador.status === 'Ativo' && !Number(indicador.arquivado);
        const hoje = today();
        const anterior = indicador ? String(indicador.vencimento).slice(0, 10) : null;
        const novo = elegivel ? vencimentoComBonus(anterior, hoje, dias) : null;
        try {
          await conn.execute(
            `INSERT INTO indicacao_recompensas
               (user_id, indicador_id, indicado_id, dias, vencimento_anterior, vencimento_novo)
             VALUES (:userId, :indicadorId, :indicadoId, :dias, :anterior, :novo)`,
            {
              userId: pendente.userId,
              indicadorId: pendente.indicadorId,
              indicadoId: pendente.indicadoId,
              dias: elegivel ? dias : 0,
              anterior,
              novo,
            },
          );
        } catch (error) {
          // Outro processo já registrou este indicado.
          if ((error as any)?.code === 'ER_DUP_ENTRY') return false;
          throw error;
        }
        if (!elegivel) return false;
        await conn.execute(
          'UPDATE clientes SET vencimento = :novo WHERE id = :id AND user_id = :userId',
          { novo, id: indicador.id, userId: pendente.userId },
        );
        await conn.execute(
          `INSERT INTO client_activity (user_id, cliente_id, tipo, titulo, detalhe)
           VALUES (:userId, :clienteId, 'cadastro', 'Bônus de indicação', :detalhe)`,
          {
            userId: pendente.userId,
            clienteId: indicador.id,
            detalhe: `+${dias} dias por indicar ${pendente.indicadoNome}. Vencimento: ${dataBr(anterior)} → ${dataBr(novo)}.`.slice(0, 1000),
          },
        );
        // O painel do servidor IPTV não é alterado por aqui: o aviso lembra disso.
        await conn.execute(
          `INSERT INTO notificacoes (user_id, titulo, mensagem, tipo, url)
           VALUES (:userId, :titulo, :mensagem, 'sistema', '/clientes')`,
          {
            userId: pendente.userId,
            titulo: `${indicador.nome} ganhou ${dias} dias`.slice(0, 190),
            mensagem: `Bônus por indicar ${pendente.indicadoNome}. Novo vencimento no gestor: ${dataBr(novo)}. Estenda também o acesso no painel do servidor.`,
          },
        );
        return true;
      });
      if (concedido) concedidos++;
    }
    return concedidos;
  };
}

// Verifica a cada 10 minutos, como a conciliação de pagamentos.
export function createReferralRewardJob({
  processar = createReferralRewards(),
  onError = (_error: unknown) => {},
  intervalMs = 10 * 60_000,
} = {}) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: Promise<void> | undefined;
  let stopped = true;
  const tick = () => {
    if (stopped) return;
    pending = processar()
      .then(() => {})
      .catch(onError)
      .finally(() => {
        pending = undefined;
        if (!stopped) {
          timer = setTimeout(tick, intervalMs);
          timer.unref?.();
        }
      });
  };
  return {
    start() {
      if (!stopped) return;
      stopped = false;
      tick();
    },
    async stop() {
      stopped = true;
      clearTimeout(timer);
      await pending;
    },
  };
}
