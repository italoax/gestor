// Registro de cada envio de cobrança: reserva em cobrancas_envios antes de
// enviar (evita mensagens repetidas), resultado depois e o monitor de entregas.
import type { RowDataPacket } from 'mysql2/promise';
import type {
  DeliveryTracker,
  DeliveryOrigin,
} from '../../../../../shared/deliveryMonitoring.ts';
import {
  execute,
  queryOne,
  withTransaction,
} from '../../core/db/mysql.ts';
import { appTodayIso } from '../../../../../shared/dates.ts';
import { createLogger } from '../../core/lib/logger.ts';
import { ensureCobrancasEnviosSchema } from './cobrancasEnviosSchema.ts';
import {
  consultaDestinatariosCobranca,
  consultaReservaTesteAnterior,
  regraPorVencimento,
} from './cobrancaDestinatarios.ts';
import { lerCampanha, dataReservaCampanha } from './campanhas.ts';
const logger = createLogger('agendador-cobrancas');
export async function enviarComRegistro(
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
export async function reservarGrupoCobranca(cobranca, clientes, now) {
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
export async function finalizarGrupoCobranca(ids, enviado, erro, incerto = false) {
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
