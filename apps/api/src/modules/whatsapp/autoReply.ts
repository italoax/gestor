// Resposta automática: o cliente manda "pix", "renovar" ou "vencimento" no
// WhatsApp e o gestor responde sozinho. O sendwpp repassa as mensagens de
// texto recebidas para /webhook/whatsapp/incoming. Desligada por padrão; liga
// na tela WhatsApp. Cada mensagem é respondida uma vez só (chave única) e o
// mesmo pedido do mesmo cliente não é respondido de novo por 10 minutos.
import {
  execute as defaultExecute,
  queryOne as defaultQueryOne,
  queryRows as defaultQueryRows,
} from '../../core/db/mysql.ts';
import { normalizeBrazilPhone } from '../../../../../shared/phone.ts';
import { appTodayIso } from '../../../../../shared/dates.ts';
import { getPixConfig } from '../payments/pixConfig.ts';
import { escolherProvedor } from '../payments/paymentProvider.ts';
import { enviarMensagemModelo } from './whatsapp.ts';

export type Intencao = 'pix' | 'vencimento';

export const INTERVALO_REPETICAO_MIN = 10;

const normalizar = (texto: string) =>
  String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Só pedidos curtos: frases longas são conversa e ficam para o responsável.
// "já paguei", "comprovante" e afins nunca geram cobrança nova.
export function detectarIntencao(texto: string): Intencao | null {
  const t = normalizar(texto);
  if (!t || t.split(' ').length > 6) return null;
  if (/\b(paguei|pago|pagou|comprovante|enviei|mandei|transferi|fiz o pix)\b/.test(t)) return null;
  if (/\b(vencimento|vence|venceu|vencido|vencida|validade|expira|expirou)\b/.test(t)) return 'vencimento';
  if (/\b(pix|pagar|pagamento|renovar|renovacao|renova|chave|cobranca|mensalidade|boleto)\b/.test(t)) return 'pix';
  return null;
}

// Mesmo telefone, aceitando o nono dígito ausente que o WhatsApp às vezes usa.
export function mesmoTelefone(a: unknown, b: unknown) {
  const x = normalizeBrazilPhone(a);
  const y = normalizeBrazilPhone(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const br = (n: string) => n.startsWith('55') && (n.length === 12 || n.length === 13);
  return br(x) && br(y) && x.slice(2, 4) === y.slice(2, 4) && x.slice(-8) === y.slice(-8);
}

const dataBr = (iso: string) => String(iso ?? '').slice(0, 10).split('-').reverse().join('/');

// Texto da resposta sobre o vencimento, com todas as contas do telefone.
export function textoVencimento(clientes: any[], hoje: string, podeCobrar: boolean) {
  const linha = (c: any) => {
    const venc = String(c.vencimento ?? '').slice(0, 10);
    const quando = !venc ? 'sem vencimento cadastrado' : venc < hoje ? `venceu em *${dataBr(venc)}*` : venc === hoje ? '*vence hoje*' : `vence em *${dataBr(venc)}*`;
    return { venc, quando, plano: String(c.plano || 'seu plano') };
  };
  const contas = clientes.map(linha);
  const corpo =
    contas.length === 1
      ? `Seu plano *${contas[0].plano}* ${contas[0].quando}.`
      : `Seus acessos:\n${clientes.map((c, i) => `• ${c.user || contas[i].plano}: ${contas[i].quando}`).join('\n')}`;
  return `{saudacao} {primeiro_nome}! ${corpo}${podeCobrar ? '\n\nPara renovar, é só mandar *pix*.' : ''}`;
}

export function textoPix(forma: 'pix' | 'link') {
  return forma === 'pix'
    ? '{saudacao} {primeiro_nome}! Segue o Pix para renovar o plano *{plano}* ({valor}). Assim que o pagamento cair, eu confirmo a renovação.\n\n{cobranca_pix}'
    : '{saudacao} {primeiro_nome}! Para renovar o plano *{plano}* ({valor}), é só pagar pelo link abaixo:\n🔗 {link_cliente}';
}

let schemaReady: Promise<void> | undefined;
export function ensureAutoReplySchema(execute = defaultExecute, queryOne = defaultQueryOne) {
  return (schemaReady ??= (async () => {
    await execute(`CREATE TABLE IF NOT EXISTS whatsapp_auto_replies (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      sessao VARCHAR(128) NOT NULL,
      message_id VARCHAR(255) NOT NULL,
      cliente_id INT NULL,
      intencao VARCHAR(20) NOT NULL,
      resultado VARCHAR(20) NOT NULL DEFAULT 'pendente',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY whatsapp_auto_reply_message (sessao, message_id),
      INDEX whatsapp_auto_reply_recent (user_id, cliente_id, intencao, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    const coluna = await queryOne(
      `SELECT 1 AS ok FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'whatsapp_devices' AND COLUMN_NAME = 'resposta_automatica' LIMIT 1`,
    );
    if (!coluna)
      await execute('ALTER TABLE whatsapp_devices ADD COLUMN resposta_automatica TINYINT(1) NOT NULL DEFAULT 0');
  })().catch((error) => {
    schemaReady = undefined;
    throw error;
  }));
}

export function createAutoReply({
  execute = defaultExecute,
  queryOne = defaultQueryOne,
  queryRows = defaultQueryRows,
  ensureSchema = () => ensureAutoReplySchema(),
  pixConfig = getPixConfig,
  provedor = escolherProvedor,
  enviar = enviarMensagemModelo,
  today = appTodayIso,
  onError = (error: unknown) => console.error('[Resposta automática]', error),
}: Record<string, any> = {}) {
  async function clientesDoTelefone(userId: number, telefone: string) {
    const fim = String(telefone).replace(/\D/g, '').slice(-8);
    if (fim.length < 8) return [];
    const candidatos = await queryRows(
      `SELECT * FROM clientes
        WHERE user_id = :userId AND arquivado = 0
          AND (REGEXP_REPLACE(telefone, '[^0-9]', '') LIKE :fim
               OR REGEXP_REPLACE(COALESCE(telefone_secundario, ''), '[^0-9]', '') LIKE :fim)
        ORDER BY vencimento ASC, id ASC LIMIT 20`,
      { userId, fim: `%${fim}` },
    );
    return candidatos.filter(
      (c) => mesmoTelefone(c.telefone, telefone) || mesmoTelefone(c.telefone_secundario, telefone),
    );
  }

  async function responder(tarefa) {
    const { userId, sessao, intencao, clientes, telefone, registroId } = tarefa;
    const [pix, gateway] = await Promise.all([pixConfig(userId), provedor(userId)]);
    const temPix = Boolean(pix?.pixChave && pix?.pixNome && pix?.pixTipo);
    const forma = temPix ? 'pix' : gateway ? 'link' : null;
    const cliente = clientes[0];
    let texto: string;
    if (intencao === 'vencimento') texto = textoVencimento(clientes, today(), Boolean(forma));
    else if (forma) texto = textoPix(forma);
    else {
      // Sem Pix nem banco configurado não há o que mandar: avisa o responsável.
      await execute(
        `INSERT INTO notificacoes (user_id, titulo, mensagem, tipo, url)
         VALUES (:userId, :titulo, :mensagem, 'sistema', '/minha-conta')`,
        {
          userId,
          titulo: `${cliente.nome} pediu o Pix`.slice(0, 190),
          mensagem: 'A resposta automática não enviou nada: cadastre sua chave Pix em Minha Conta ou um banco em Integração de pagamento.',
        },
      );
      await execute("UPDATE whatsapp_auto_replies SET resultado = 'sem_pix' WHERE id = :id", { id: registroId });
      return;
    }
    // Responde no mesmo número que mandou a mensagem.
    const result = await enviar(sessao, { ...cliente, telefone }, { mensagem: texto }, undefined, pix);
    await execute('UPDATE whatsapp_auto_replies SET resultado = :resultado WHERE id = :id', {
      id: registroId,
      resultado: result?.ok ? 'enviada' : 'falhou',
    });
    await execute(
      `INSERT INTO client_activity (user_id, cliente_id, tipo, titulo, detalhe)
       VALUES (:userId, :clienteId, 'mensagem', 'Resposta automática', :detalhe)`,
      {
        userId,
        clienteId: cliente.id,
        detalhe: (result?.ok
          ? intencao === 'pix'
            ? `O cliente pediu o Pix e recebeu a cobrança${forma === 'link' ? ' pelo link' : ''}.`
            : 'O cliente perguntou o vencimento e recebeu a data.'
          : `O cliente ${intencao === 'pix' ? 'pediu o Pix' : 'perguntou o vencimento'}, mas o envio falhou: ${result?.error || 'erro desconhecido'}`
        ).slice(0, 1000),
      },
    ).catch(() => {});
  }

  // Valida e registra cada mensagem, devolve quantas foram aceitas e envia as
  // respostas depois, para o sendwpp não esperar (nem repetir) o envio.
  return async function receber(body: Record<string, any>) {
    const sessao = String(body?.session ?? '').trim().slice(0, 128);
    const eventos = (Array.isArray(body?.events) ? body.events : []).slice(0, 100);
    if (!sessao || !eventos.length) return { processed: eventos.length, tarefas: Promise.resolve() };
    await ensureSchema();
    const device = await queryOne(
      'SELECT user_id AS userId, resposta_automatica AS ativa FROM whatsapp_devices WHERE sessao = :sessao LIMIT 1',
      { sessao },
    );
    const tarefas = [];
    if (device && Number(device.ativa)) {
      const userId = Number(device.userId);
      for (const evento of eventos) {
        const intencao = detectarIntencao(String(evento?.text ?? ''));
        const telefone = String(evento?.phone ?? '').replace(/\D/g, '');
        const messageId = String(evento?.id ?? '').trim().slice(0, 255);
        if (!intencao || !messageId || telefone.length < 8) continue;
        const clientes = await clientesDoTelefone(userId, telefone);
        if (!clientes.length) continue;
        const recente = await queryOne(
          `SELECT id FROM whatsapp_auto_replies
            WHERE user_id = :userId AND cliente_id = :clienteId AND intencao = :intencao
              AND created_at > DATE_SUB(NOW(), INTERVAL ${INTERVALO_REPETICAO_MIN} MINUTE) LIMIT 1`,
          { userId, clienteId: clientes[0].id, intencao },
        );
        if (recente) continue;
        let registro;
        try {
          registro = await execute(
            `INSERT INTO whatsapp_auto_replies (user_id, sessao, message_id, cliente_id, intencao)
             VALUES (:userId, :sessao, :messageId, :clienteId, :intencao)`,
            { userId, sessao, messageId, clienteId: clientes[0].id, intencao },
          );
        } catch (error) {
          // Mesma mensagem repassada de novo: já foi atendida.
          if ((error as any)?.code === 'ER_DUP_ENTRY') continue;
          throw error;
        }
        tarefas.push({ userId, sessao, intencao, clientes, telefone, registroId: registro.insertId });
      }
    }
    const envio = (async () => {
      for (const tarefa of tarefas) await responder(tarefa).catch(onError);
    })();
    return { processed: eventos.length, tarefas: envio };
  };
}
