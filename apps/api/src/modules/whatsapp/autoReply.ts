// Resposta automática: o sendwpp repassa as mensagens de texto recebidas para
// /webhook/whatsapp/incoming e o gestor responde conforme as regras que o
// responsável cria em "Respostas automáticas". Desligada por padrão. Cada
// mensagem é respondida uma vez só (chave única) e cada regra tem um tempo
// mínimo antes de responder de novo o mesmo número.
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

export type AcaoRegra = 'pix' | 'vencimento' | 'mensagem';
export type ModoRegra = 'contem' | 'exata';
export interface RegraResposta {
  id: number;
  nome: string;
  palavras: string;
  ignorar: string;
  modo: ModoRegra;
  acao: AcaoRegra;
  texto: string;
  intervaloMin: number;
  soClientes: boolean;
  ativo: boolean;
}

export class RegraRespostaError extends Error {}

// No modo "contém", frases maiores que isto são conversa e ficam para o responsável.
export const MAX_PALAVRAS_CONTEM = 8;
export const MAX_REGRAS = 30;

export const normalizarTexto = (texto: unknown) =>
  String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// "pix, Renovação ,  chave" → ["pix", "renovacao", "chave"]
export function listaDePalavras(valor: unknown) {
  return [
    ...new Set(
      String(valor ?? '')
        .split(/[,;\n]/)
        .map(normalizarTexto)
        .filter(Boolean),
    ),
  ];
}

const contemTermo = (texto: string, termo: string) => ` ${texto} `.includes(` ${termo} `);

// Primeira regra ativa, na ordem da lista, que combina com o texto.
export function escolherRegra(regras: RegraResposta[], texto: string) {
  const t = normalizarTexto(texto);
  if (!t) return null;
  const palavras = t.split(' ').length;
  for (const regra of regras) {
    if (!regra.ativo) continue;
    if (listaDePalavras(regra.ignorar).some((termo) => contemTermo(t, termo))) continue;
    const termos = listaDePalavras(regra.palavras);
    const combina =
      regra.modo === 'exata'
        ? termos.includes(t)
        : palavras <= MAX_PALAVRAS_CONTEM && termos.some((termo) => contemTermo(t, termo));
    if (combina) return regra;
  }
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

// Textos das regras criadas na primeira visita; depois são do responsável.
export const TEXTOS_INICIAIS = {
  pix: '{saudacao} {primeiro_nome}! Segue o Pix para renovar o plano *{plano}* ({valor}). Assim que o pagamento cair, eu confirmo a renovação.',
  vencimento: '{saudacao} {primeiro_nome}! {lista_vencimentos}\n\nPara renovar, é só mandar *pix*.',
};

// Vencimento de cada acesso do telefone, para a variável {lista_vencimentos}.
export function listaVencimentos(clientes: any[], hoje: string) {
  const quando = (c: any) => {
    const venc = String(c.vencimento ?? '').slice(0, 10);
    if (!venc) return 'sem vencimento cadastrado';
    if (venc < hoje) return `venceu em *${dataBr(venc)}*`;
    if (venc === hoje) return '*vence hoje*';
    return `vence em *${dataBr(venc)}*`;
  };
  if (clientes.length === 1)
    return `Seu plano *${String(clientes[0].plano || '').replace(/[{}]/g, '') || 'atual'}* ${quando(clientes[0])}.`;
  return `Seus acessos:\n${clientes
    .map((c) => `• ${String(c.user || c.plano || 'acesso').replace(/[{}]/g, '')}: ${quando(c)}`)
    .join('\n')}`;
}

// Texto final da regra. Na cobrança, o Pix (ou o link, sem chave Pix) vai
// sempre no fim, mesmo que o texto personalizado não tenha a variável.
export function textoDaRegra(
  regra: Pick<RegraResposta, 'acao' | 'texto'>,
  { clientes = [] as any[], hoje = '', forma = null as 'pix' | 'link' | null } = {},
) {
  const base = String(regra.texto || '').trim();
  if (regra.acao === 'pix') {
    const corpo = base.replace(/\{\s*(cobranca_pix|link_cliente)\s*\}/gi, '').trim();
    return forma === 'pix' ? `${corpo}\n\n{cobranca_pix}` : `${corpo}\n🔗 {link_cliente}`;
  }
  if (regra.acao === 'vencimento') {
    const lista = listaVencimentos(clientes, hoje);
    if (base.includes('{lista_vencimentos}')) return base.replace(/\{lista_vencimentos\}/g, lista);
    return base ? `${base}\n\n${lista}` : lista;
  }
  return base;
}

// Formulário da tela → regra validada.
export function lerFormularioRegra(body: Record<string, unknown>) {
  const nome = String(body.nome ?? '').trim().slice(0, 60);
  const acao = String(body.acao ?? '') as AcaoRegra;
  const modo: ModoRegra = body.modo === 'exata' ? 'exata' : 'contem';
  const palavras = listaDePalavras(body.palavras);
  const ignorar = listaDePalavras(body.ignorar);
  const texto = String(body.texto ?? '').replace(/\r\n/g, '\n').trim();
  const intervalo = Number(String(body.intervalo_min ?? '10').trim() || 0);
  if (!nome) throw new RegraRespostaError('Dê um nome para a regra.');
  if (!['pix', 'vencimento', 'mensagem'].includes(acao))
    throw new RegraRespostaError('Escolha o que a regra responde.');
  if (!palavras.length) throw new RegraRespostaError('Informe ao menos uma palavra que dispara a resposta.');
  if (palavras.join(', ').length > 500 || ignorar.join(', ').length > 500)
    throw new RegraRespostaError('Lista de palavras muito longa (até 500 caracteres).');
  if (!texto) throw new RegraRespostaError('Escreva a mensagem da resposta.');
  if (texto.length > 2000) throw new RegraRespostaError('A mensagem pode ter até 2000 caracteres.');
  if (!Number.isInteger(intervalo) || intervalo < 0 || intervalo > 1440)
    throw new RegraRespostaError('O tempo para repetir vai de 0 a 1440 minutos (24 horas).');
  // Cobrança e vencimento dependem do cadastro: só clientes.
  const soClientes = acao !== 'mensagem' || body.so_clientes !== '0';
  return {
    nome,
    acao,
    modo,
    palavras: palavras.join(', '),
    ignorar: ignorar.join(', '),
    texto,
    intervaloMin: intervalo,
    soClientes: soClientes ? 1 : 0,
  };
}

// Regras criadas para quem abre a tela pela primeira vez. A ordem importa:
// "meu plano venceu, manda o pix" deve responder o vencimento.
export const REGRAS_INICIAIS = [
  {
    nome: 'Vencimento',
    acao: 'vencimento',
    modo: 'contem',
    palavras: 'vencimento, vence, venceu, vencido, vencida, validade, expira, expirou',
    ignorar: '',
    texto: TEXTOS_INICIAIS.vencimento,
    intervaloMin: 10,
    soClientes: 1,
  },
  {
    nome: 'Pedido de Pix',
    acao: 'pix',
    modo: 'contem',
    palavras: 'pix, pagar, pagamento, renovar, renovacao, renova, chave, cobranca, mensalidade, boleto',
    ignorar: 'paguei, pago, pagou, comprovante, enviei, mandei, transferi, fiz o pix',
    texto: TEXTOS_INICIAIS.pix,
    intervaloMin: 10,
    soClientes: 1,
  },
];

let schemaReady: Promise<void> | undefined;
export function ensureAutoReplySchema(execute = defaultExecute, queryOne = defaultQueryOne) {
  const coluna = async (tabela: string, nome: string, definicao: string) => {
    const existe = await queryOne(
      `SELECT 1 AS ok FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :tabela AND COLUMN_NAME = :nome LIMIT 1`,
      { tabela, nome },
    );
    if (!existe) await execute(`ALTER TABLE ${tabela} ADD COLUMN ${nome} ${definicao}`);
  };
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
    await execute(`CREATE TABLE IF NOT EXISTS whatsapp_auto_reply_rules (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      nome VARCHAR(60) NOT NULL,
      palavras VARCHAR(500) NOT NULL,
      ignorar VARCHAR(500) NOT NULL DEFAULT '',
      modo VARCHAR(10) NOT NULL DEFAULT 'contem',
      acao VARCHAR(20) NOT NULL,
      texto TEXT NULL,
      intervalo_min INT NOT NULL DEFAULT 10,
      so_clientes TINYINT(1) NOT NULL DEFAULT 1,
      ativo TINYINT(1) NOT NULL DEFAULT 1,
      ordem INT NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX whatsapp_auto_reply_rules_user (user_id, ordem, id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    await coluna('whatsapp_auto_replies', 'regra_id', 'INT NULL');
    await coluna('whatsapp_auto_replies', 'telefone', 'VARCHAR(20) NULL');
    await coluna('whatsapp_devices', 'resposta_automatica', 'TINYINT(1) NOT NULL DEFAULT 0');
    await coluna('whatsapp_devices', 'resposta_regras_iniciais', 'TINYINT(1) NOT NULL DEFAULT 0');
  })().catch((error) => {
    schemaReady = undefined;
    throw error;
  }));
}

export const REGRAS_SQL = `SELECT id, nome, palavras, ignorar, modo, acao, COALESCE(texto, '') AS texto,
       intervalo_min AS intervaloMin, so_clientes AS soClientes, ativo
  FROM whatsapp_auto_reply_rules WHERE user_id = :userId ORDER BY ordem ASC, id ASC`;

export const regraDaLinha = (row: any): RegraResposta => ({
  id: Number(row.id),
  nome: String(row.nome),
  palavras: String(row.palavras || ''),
  ignorar: String(row.ignorar || ''),
  modo: row.modo === 'exata' ? 'exata' : 'contem',
  acao: row.acao,
  texto: String(row.texto || ''),
  intervaloMin: Number(row.intervaloMin) || 0,
  soClientes: Boolean(Number(row.soClientes)),
  ativo: Boolean(Number(row.ativo)),
});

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

  async function marcar(id: number, resultado: string) {
    await execute('UPDATE whatsapp_auto_replies SET resultado = :resultado WHERE id = :id', { id, resultado });
  }

  async function responder(tarefa) {
    const { userId, sessao, regra, clientes, telefone, nome, registroId } = tarefa;
    const cliente = clientes[0] || null;
    const [pix, gateway] = await Promise.all([pixConfig(userId), provedor(userId)]);
    const temPix = Boolean(pix?.pixChave && pix?.pixNome && pix?.pixTipo);
    const forma = temPix ? 'pix' : gateway ? 'link' : null;
    if (regra.acao === 'pix' && !forma) {
      // Sem Pix nem banco configurado não há o que mandar: avisa o responsável.
      await execute(
        `INSERT INTO notificacoes (user_id, titulo, mensagem, tipo, url)
         VALUES (:userId, :titulo, :mensagem, 'sistema', '/minha-conta')`,
        {
          userId,
          titulo: `${cliente.nome} pediu o Pix`.slice(0, 190),
          mensagem: 'A resposta automática não enviou nada: cadastre sua chave Pix em Configurações ou um banco em Integração de pagamento.',
        },
      );
      return marcar(registroId, 'sem_pix');
    }
    const texto = textoDaRegra(regra, { clientes, hoje: today(), forma });
    // Responde no mesmo número que mandou a mensagem.
    const destinatario = cliente ? { ...cliente, telefone } : { id: null, nome, telefone, valor: 0 };
    const result = await enviar(sessao, destinatario, { mensagem: texto }, undefined, pix);
    await marcar(registroId, result?.ok ? 'enviada' : 'falhou');
    if (!cliente) return;
    await execute(
      `INSERT INTO client_activity (user_id, cliente_id, tipo, titulo, detalhe)
       VALUES (:userId, :clienteId, 'mensagem', 'Resposta automática', :detalhe)`,
      {
        userId,
        clienteId: cliente.id,
        detalhe: (result?.ok
          ? `Regra "${regra.nome}" respondida${regra.acao === 'pix' && forma === 'link' ? ' com o link de pagamento' : ''}.`
          : `Regra "${regra.nome}": o envio falhou (${result?.error || 'erro desconhecido'}).`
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
      const regras = (await queryRows(REGRAS_SQL, { userId })).map(regraDaLinha);
      for (const evento of eventos) {
        const regra = escolherRegra(regras, String(evento?.text ?? ''));
        const telefone = String(evento?.phone ?? '').replace(/\D/g, '').slice(0, 20);
        const messageId = String(evento?.id ?? '').trim().slice(0, 255);
        if (!regra || !messageId || telefone.length < 8) continue;
        const clientes = await clientesDoTelefone(userId, telefone);
        if (!clientes.length && regra.soClientes) continue;
        if (regra.intervaloMin > 0) {
          const recente = await queryOne(
            `SELECT id FROM whatsapp_auto_replies
              WHERE user_id = :userId AND regra_id = :regraId AND telefone = :telefone
                AND created_at > DATE_SUB(NOW(), INTERVAL :minutos MINUTE) LIMIT 1`,
            { userId, regraId: regra.id, telefone, minutos: regra.intervaloMin },
          );
          if (recente) continue;
        }
        let registro;
        try {
          registro = await execute(
            `INSERT INTO whatsapp_auto_replies (user_id, sessao, message_id, cliente_id, intencao, regra_id, telefone)
             VALUES (:userId, :sessao, :messageId, :clienteId, :intencao, :regraId, :telefone)`,
            {
              userId,
              sessao,
              messageId,
              clienteId: clientes[0]?.id ?? null,
              intencao: regra.acao,
              regraId: regra.id,
              telefone,
            },
          );
        } catch (error) {
          // Mesma mensagem repassada de novo: já foi atendida.
          if ((error as any)?.code === 'ER_DUP_ENTRY') continue;
          throw error;
        }
        tarefas.push({
          userId,
          sessao,
          regra,
          clientes,
          telefone,
          nome: String(evento?.pushName ?? '').trim().slice(0, 60),
          registroId: registro.insertId,
        });
      }
    }
    const envio = (async () => {
      for (const tarefa of tarefas) await responder(tarefa).catch(onError);
    })();
    return { processed: eventos.length, tarefas: envio };
  };
}
