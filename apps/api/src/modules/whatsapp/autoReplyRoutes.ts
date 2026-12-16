// Tela "Respostas automáticas": liga/desliga e regras (palavras → resposta).
// As rotas exigem login: são instaladas antes do bloqueio geral de páginas.
import { execute, queryOne, queryRows } from '../../core/db/mysql.ts';
import { requireAuth } from '../../core/middleware/auth.ts';
import { sendPage } from '../../core/web/pageResponse.ts';
import { appNowSql } from '../../../../../shared/dates.ts';
import {
  MAX_REGRAS,
  REGRAS_INICIAIS,
  REGRAS_SQL,
  RegraRespostaError,
  TEXTOS_INICIAIS,
  ensureAutoReplySchema,
  lerFormularioRegra,
  regraDaLinha,
} from './autoReply.ts';

async function criarRegrasIniciais(userId: number) {
  const device = await queryOne(
    'SELECT id, resposta_regras_iniciais AS criadas FROM whatsapp_devices WHERE user_id = :userId ORDER BY principal DESC, id ASC LIMIT 1',
    { userId },
  );
  if (!device || Number(device.criadas)) return;
  // Marca antes de inserir: dois acessos ao mesmo tempo não duplicam as regras.
  const marcado = await execute(
    'UPDATE whatsapp_devices SET resposta_regras_iniciais = 1 WHERE id = :id AND resposta_regras_iniciais = 0',
    { id: device.id },
  );
  if (!marcado.affectedRows) return;
  const existentes = await queryOne(
    'SELECT COUNT(*) AS total FROM whatsapp_auto_reply_rules WHERE user_id = :userId',
    { userId },
  );
  if (Number(existentes?.total)) return;
  let ordem = 0;
  for (const regra of REGRAS_INICIAIS)
    await execute(
      `INSERT INTO whatsapp_auto_reply_rules (user_id, nome, palavras, ignorar, modo, acao, texto, intervalo_min, so_clientes, ordem)
       VALUES (:userId, :nome, :palavras, :ignorar, :modo, :acao, :texto, :intervaloMin, :soClientes, :ordem)`,
      { ...regra, userId, ordem: ++ordem },
    );
}

// Regras criadas quando o texto vazio ainda usava um padrão: grava o texto
// para ele aparecer (e poder ser editado) na tela.
async function preencherTextosVazios(userId: number) {
  for (const acao of ['pix', 'vencimento'] as const)
    await execute(
      `UPDATE whatsapp_auto_reply_rules SET texto = :texto
        WHERE user_id = :userId AND acao = :acao AND (texto IS NULL OR texto = '')`,
      { userId, acao, texto: TEXTOS_INICIAIS[acao] },
    );
}

// O banco grava em UTC (a conexão usa +00:00); a tela mostra no horário de Brasília.
export function horaLocal(valor: unknown) {
  const texto = String(valor ?? '').trim();
  const data = new Date(`${texto.replace(' ', 'T')}Z`);
  return /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(texto) && !Number.isNaN(data.getTime())
    ? appNowSql(data)
    : texto;
}

async function dadosDaTela(userId: number) {
  const [device, regras, ultimas] = await Promise.all([
    queryOne(
      'SELECT resposta_automatica AS ativa FROM whatsapp_devices WHERE user_id = :userId ORDER BY principal DESC, id ASC LIMIT 1',
      { userId },
    ),
    queryRows(REGRAS_SQL, { userId }),
    queryRows(
      `SELECT r.created_at AS quando, r.resultado, r.telefone, r.regra_id AS regraId, r.intencao,
              c.nome AS cliente, g.nome AS regra
         FROM whatsapp_auto_replies r
         LEFT JOIN clientes c ON c.id = r.cliente_id AND c.user_id = r.user_id
         LEFT JOIN whatsapp_auto_reply_rules g ON g.id = r.regra_id AND g.user_id = r.user_id
        WHERE r.user_id = :userId
        ORDER BY r.id DESC LIMIT 20`,
      { userId },
    ),
  ]);
  return {
    respostas: {
      dispositivo: Boolean(device),
      ligada: Boolean(Number(device?.ativa)),
      regras: regras.map(regraDaLinha),
      ultimas: ultimas.map((row) => ({
        quando: horaLocal(row.quando),
        resultado: String(row.resultado ?? ''),
        telefone: String(row.telefone ?? ''),
        cliente: row.cliente ? String(row.cliente) : '',
        regra: row.regra
          ? String(row.regra)
          : row.regraId
            ? 'Regra apagada'
            : row.intencao === 'vencimento'
              ? 'Vencimento'
              : 'Pedido de Pix',
      })),
    },
  };
}

export function installAutoReplyRoutes(app) {
  const path = '/respostas-automaticas';
  const back = (res) => res.redirect(303, path);
  app.get(path, requireAuth, async (req, res, next) => {
    try {
      const userId = Number(req.session.user.id);
      await ensureAutoReplySchema();
      await criarRegrasIniciais(userId);
      await preencherTextosVazios(userId);
      sendPage(res, 'pages/respostas-automaticas', {
        title: 'Respostas automáticas',
        subtitle: 'O WhatsApp responde sozinho quando o cliente manda certas palavras',
        ...(await dadosDaTela(userId)),
      });
    } catch (error) {
      next(error);
    }
  });
  app.post(path, requireAuth, async (req, res, next) => {
    const userId = Number(req.session.user.id);
    const action = String(req.body?.action || '');
    const id = Number(req.body?.id);
    try {
      await ensureAutoReplySchema();
      if (action === 'ligar') {
        // Estado desejado, não inversão: repetir o POST não muda o resultado.
        const ligar = req.body?.ligada === '1';
        const result = await execute(
          'UPDATE whatsapp_devices SET resposta_automatica = :ligar WHERE user_id = :userId',
          { ligar: ligar ? 1 : 0, userId },
        );
        req.flash(
          result.affectedRows ? 'success' : 'error',
          !result.affectedRows
            ? 'Conecte um WhatsApp na tela WhatsApp antes de ligar as respostas.'
            : ligar
              ? 'Respostas automáticas ligadas.'
              : 'Respostas automáticas desligadas.',
        );
        return back(res);
      }
      if (action === 'salvar') {
        const regra = lerFormularioRegra(req.body || {});
        const params = { ...regra, userId, id };
        if (Number.isSafeInteger(id) && id > 0) {
          const result = await execute(
            `UPDATE whatsapp_auto_reply_rules
                SET nome = :nome, palavras = :palavras, ignorar = :ignorar, modo = :modo, acao = :acao,
                    texto = :texto, intervalo_min = :intervaloMin, so_clientes = :soClientes
              WHERE id = :id AND user_id = :userId`,
            params,
          );
          req.flash(
            result.affectedRows ? 'success' : 'error',
            result.affectedRows ? `Regra "${regra.nome}" salva.` : 'Regra não encontrada.',
          );
        } else {
          const total = await queryOne(
            'SELECT COUNT(*) AS total, COALESCE(MAX(ordem), 0) AS ultima FROM whatsapp_auto_reply_rules WHERE user_id = :userId',
            { userId },
          );
          if (Number(total?.total) >= MAX_REGRAS)
            throw new RegraRespostaError(`Limite de ${MAX_REGRAS} regras atingido. Apague uma para criar outra.`);
          await execute(
            `INSERT INTO whatsapp_auto_reply_rules (user_id, nome, palavras, ignorar, modo, acao, texto, intervalo_min, so_clientes, ordem)
             VALUES (:userId, :nome, :palavras, :ignorar, :modo, :acao, :texto, :intervaloMin, :soClientes, :ordem)`,
            { ...params, ordem: Number(total?.ultima || 0) + 1 },
          );
          req.flash('success', `Regra "${regra.nome}" criada.`);
        }
        return back(res);
      }
      if (!Number.isSafeInteger(id) || id <= 0) {
        req.flash('error', 'Regra não encontrada.');
        return back(res);
      }
      if (action === 'alternar') {
        await execute(
          'UPDATE whatsapp_auto_reply_rules SET ativo = 1 - ativo WHERE id = :id AND user_id = :userId',
          { id, userId },
        );
        req.flash('success', 'Situação da regra atualizada.');
        return back(res);
      }
      if (action === 'apagar') {
        await execute('DELETE FROM whatsapp_auto_reply_rules WHERE id = :id AND user_id = :userId', { id, userId });
        req.flash('success', 'Regra apagada.');
        return back(res);
      }
      if (action === 'subir' || action === 'descer') {
        // Regrava a ordem inteira trocando a regra de lugar com a vizinha.
        const ids = (await queryRows(REGRAS_SQL, { userId })).map((row) => Number(row.id));
        const at = ids.indexOf(id);
        const to = action === 'subir' ? at - 1 : at + 1;
        if (at >= 0 && to >= 0 && to < ids.length) {
          [ids[at], ids[to]] = [ids[to], ids[at]];
          for (const [index, regraId] of ids.entries())
            await execute('UPDATE whatsapp_auto_reply_rules SET ordem = :ordem WHERE id = :id AND user_id = :userId', {
              ordem: index + 1,
              id: regraId,
              userId,
            });
        }
        return back(res);
      }
      req.flash('error', 'Ação inválida.');
      back(res);
    } catch (error) {
      if (error instanceof RegraRespostaError) {
        req.flash('error', error.message);
        return back(res);
      }
      next(error);
    }
  });
}
