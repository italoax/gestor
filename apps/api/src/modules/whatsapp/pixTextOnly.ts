// "Pix em texto" (Sistema, só admin): clientes que a API do WhatsApp passou a
// cobrar só em texto porque a mensagem com o botão "Copiar código Pix" não
// chegava ao aparelho deles. A lista fica na API; aqui ela ganha nome de cliente
// e de conta, e o admin pode devolver alguém ao envio com botão.
import { queryRows } from '../../core/db/mysql.ts';
import { sendPage } from '../../core/web/pageResponse.ts';
import { normalizeBrazilPhone } from '../../../../../shared/phone.ts';
import { listarPixTexto, removerPixTexto } from './whatsapp.ts';

const JID = /^(\d+)(?::\d+)?@(s\.whatsapp\.net|lid)$/;

// Celular brasileiro aparece no WhatsApp com ou sem o nono dígito.
function phoneVariants(digits: string) {
  const match = /^55(\d{2})(\d{8,9})$/.exec(digits);
  if (!match) return [digits];
  const [, ddd, local] = match;
  if (local.length === 9 && local.startsWith('9')) return [digits, `55${ddd}${local.slice(1)}`];
  if (local.length === 8) return [digits, `55${ddd}9${local}`];
  return [digits];
}

export function displayPhone(digits: string) {
  const match = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(digits);
  return match ? `(${match[1]}) ${match[2]}-${match[3]}` : `+${digits}`;
}

export async function listPixTextOnlyEntries(
  list = listarPixTexto,
  query = queryRows,
) {
  const devices = await query(
    `SELECT d.user_id AS userId, d.nome AS aparelho, d.sessao, u.name AS conta
       FROM whatsapp_devices d JOIN users u ON u.id = d.user_id
      ORDER BY u.name ASC, d.principal DESC, d.id ASC`,
  );
  const entries = [];
  const failures = [];
  const seen = new Set<string>();
  for (const device of devices) {
    const sessao = String(device.sessao || '');
    if (!sessao || seen.has(sessao)) continue;
    seen.add(sessao);
    let numbers: string[];
    try {
      numbers = await list(sessao);
    } catch (error) {
      failures.push(`${device.conta} · ${device.aparelho}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    if (!numbers.length) continue;
    const clients = await query(
      `SELECT id, nome, telefone, arquivado FROM clientes
        WHERE user_id = :userId AND telefone IS NOT NULL AND telefone <> ''`,
      { userId: device.userId },
    );
    const byPhone = new Map<string, any>();
    for (const client of clients)
      for (const variant of phoneVariants(normalizeBrazilPhone(client.telefone)))
        if (!byPhone.has(variant)) byPhone.set(variant, client);
    for (const jid of numbers) {
      const digits = JID.exec(jid)?.[1] || '';
      const client = phoneVariants(digits).map((v) => byPhone.get(v)).find(Boolean);
      entries.push({
        jid,
        sessao,
        userId: Number(device.userId),
        conta: String(device.conta || `Conta #${device.userId}`),
        aparelho: String(device.aparelho || 'Principal'),
        telefone: digits ? displayPhone(digits) : jid,
        clienteId: client ? Number(client.id) : null,
        cliente: client ? String(client.nome) : null,
        arquivado: client ? Boolean(Number(client.arquivado)) : false,
      });
    }
  }
  return { entries, failures };
}

// GET /admin/pix-texto e POST /admin/pix-texto/remover (a trava de admin em
// /admin já foi aplicada antes).
export function installPixTextOnlyRoutes(app) {
  app.get('/admin/pix-texto', async (_req, res, next) => {
    try {
      const { entries, failures } = await listPixTextOnlyEntries();
      sendPage(res, 'pages/pix-texto', {
        title: 'Pix em texto',
        subtitle: 'Clientes que recebem a cobrança Pix sem o botão de copiar',
        entries,
        failures,
      });
    } catch (error) {
      next(error);
    }
  });
  app.post('/admin/pix-texto/remover', async (req, res, next) => {
    try {
      const sessao = String(req.body?.sessao || '');
      const jid = String(req.body?.jid || '');
      // Só sessões que existem no gestor: o formulário não escolhe sessões arbitrárias.
      const [device] = await queryRows(
        'SELECT sessao FROM whatsapp_devices WHERE sessao = :sessao LIMIT 1',
        { sessao },
      );
      if (!device || !JID.test(jid)) {
        req.flash('error', 'Cliente não encontrado na lista.');
        return res.redirect(303, '/admin/pix-texto');
      }
      const result = await removerPixTexto(sessao, jid);
      req.flash(
        result.ok ? 'success' : 'error',
        result.ok
          ? 'Pronto: a próxima cobrança Pix deste cliente vai com o botão de copiar.'
          : `Não foi possível atualizar a lista: ${result.error || 'erro na API do WhatsApp'}.`,
      );
      res.redirect(303, '/admin/pix-texto');
    } catch (error) {
      next(error);
    }
  });
}
