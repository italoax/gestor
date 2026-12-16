import { Inject, Injectable } from '@nestjs/common';
import crypto from 'node:crypto';
import { clientListing } from './clientListing.ts';
import { clientListPageUrl } from '../../../../../shared/clientListQuery.ts';
import { readClientHistory } from './clientHistory.ts';
import { revealIptvPassword } from '../../core/security/storedSecrets.ts';
import { BACKEND_RUNTIME, type BackendRuntime } from '../../bootstrap/runtime.ts';
import {
  escolhasRenovacao,
  lerPlanoAdicional,
} from '../../../../../shared/clients/renewal.ts';
@Injectable()
export class ClientsService {
  constructor(
    @Inject(BACKEND_RUNTIME) private readonly runtime: BackendRuntime,
  ) {}
  private get db() {
    if (!this.runtime.clients)
      throw new Error('Clients dependencies unavailable.');
    return this.runtime.clients;
  }
  async list(userId: number, archived: unknown, query = {}) {
    const verArquivados = String(archived ?? '') === '1';
    const listing = clientListing(userId, verArquivados, query);
    const verTestes = new URLSearchParams(listing.query).get('testes') === '1';
    const counts = await this.db.queryRows(
      `SELECT COUNT(*) AS total FROM clientes c WHERE ${listing.where}`,
      listing.params,
    );
    const total = Number(counts[0]?.total || 0);
    const pages = Math.max(1, Math.ceil(total / listing.size));
    const page = Math.min(pages, listing.page);
    const [
      clientes,
      planos,
      servidores,
      mensagens,
      dispositivosRows,
      aplicativosRows,
      whatsappDevicesRows,
      renovacoesPendentes,
      indicadores,
    ] = await Promise.all([
      this.db.queryRows(
        `SELECT id, nome, user, telefone, vencimento, plano, valor, status, servidor, telas,
                creditos_gastos AS creditosGastos, pago_em AS pagoEm, valor_pago AS valorPago,
                forma_pagamento AS formaPagamento, custo_pagamento AS custoPagamento,
                observacao_pagamento AS observacaoPagamento,
                email, captacao, indicado_por AS indicadoPor, aniversario, link_m3u AS linkM3u,
                time_cliente AS timeCliente, telefone_secundario AS telefoneSecundario, observacoes,
                data_inicio AS dataInicio, hora_vencimento AS horaVencimento,
                pontos_fidelidade AS pontosFidelidade,
                enviar_boas_vindas AS enviarBoasVindas, dispositivo, aplicativo, arquivado,
                plano_adicional, (senha IS NOT NULL AND senha <> '') AS temSenha
           FROM clientes c WHERE ${listing.where} ORDER BY ${listing.order} LIMIT ${listing.size} OFFSET ${(page - 1) * listing.size}`,
        listing.params,
      ),
      this.db.queryRows(
        'SELECT id, nome, credito_gastos AS creditoGastos, periodo, tipo, ativo FROM planos WHERE user_id = :userId ORDER BY nome ASC',
        { userId },
      ),
      this.db.queryRows(
        'SELECT id, nome, valor_cred AS valorCred, sessao, url_renovacao AS urlRenovacao FROM servidores WHERE user_id = :userId ORDER BY nome ASC',
        { userId },
      ),
      this.db.queryRows(
        'SELECT id, titulo, mensagem, media_tipo AS mediaTipo, media_path AS mediaPath FROM mensagens WHERE user_id = :userId ORDER BY titulo ASC',
        { userId },
      ),
      this.db.queryRows(
        "SELECT nome FROM dispositivos WHERE user_id = :userId AND status = 'Ativo' ORDER BY nome ASC",
        { userId },
      ),
      this.db.queryRows(
        "SELECT nome FROM aplicativos WHERE user_id = :userId AND status = 'Ativo' ORDER BY nome ASC",
        { userId },
      ),
      this.db.queryRows(
        'SELECT nome, sessao FROM whatsapp_devices WHERE user_id = :userId ORDER BY principal DESC, id ASC',
        { userId },
      ),
      this.db.listPendingRenewals(userId),
      this.db.queryRows(
        "SELECT id, nome FROM clientes WHERE user_id = :userId AND status <> 'Teste' ORDER BY nome ASC, id ASC LIMIT 5000",
        { userId },
      ),
    ]);
    const dispositivos = dispositivosRows.map((d) => d.nome);
    const aplicativos = aplicativosRows.map((a) => a.nome);
    const whatsappDevices = whatsappDevicesRows.map((d) => ({
      nome: d.nome,
      sessao: d.sessao,
    }));
    const pageData = {
      title: verTestes ? 'Teste' : verArquivados ? 'Clientes arquivados' : 'Clientes',
      renovacoesPendentes,
      indicadores,
      subtitle: verArquivados
        ? 'Clientes que você arquivou'
        : 'Gerencie todos os seus clientes',
      // Só diz se há senha salva; a senha em si nunca vai para a página.
      clientes: clientes.map((c) => {
        const adicional = lerPlanoAdicional(c.plano_adicional);
        return {
          ...c,
          temSenha: Boolean(Number(c.temSenha)),
          adicional: adicional
            ? { ...adicional, temSenha: Boolean(adicional.senha) }
            : null,
        };
      }),
      planos,
      servidores,
      mensagens,
      dispositivos,
      aplicativos,
      whatsappDevices,
      verArquivados,
      verTestes,
      filterQuery: listing.query,
      paginacao: {
        pagina: page,
        porPagina: listing.size,
        total,
        paginas: pages,
        ordenar: listing.column,
        direcao: listing.direction,
        anterior: page > 1 ? clientListPageUrl(listing.query, page - 1) : null,
        proxima:
          page < pages ? clientListPageUrl(listing.query, page + 1) : null,
      },
    };

    return pageData;
  }
  history(userId: number, id: unknown) {
    return readClientHistory(this.db, userId, id);
  }
  // conta 2 = a segunda conta do cliente (guardada em plano_adicional).
  async password(userId: number, rawId: unknown, conta: 1 | 2 = 1) {
    const id = Number(rawId);
    if (!Number.isSafeInteger(id) || id < 1) return null;
    const client = await this.db.queryOne(
      'SELECT senha, plano_adicional FROM clientes WHERE id = :id AND user_id = :userId LIMIT 1',
      { id, userId },
    );
    if (!client) return null;
    const senha =
      conta === 2
        ? (lerPlanoAdicional(client.plano_adicional)?.senha ?? null)
        : client.senha;
    return { ok: true, senha: revealIptvPassword(senha, userId) };
  }
  async renewalOptions(userId: number, id: unknown) {
    const client = await this.db.queryOne(
      'SELECT * FROM clientes WHERE id = :id AND user_id = :userId AND arquivado = 0',
      { id: Number(id), userId },
    );
    if (!client) return null;
    const escolhas = await escolhasRenovacao(client, (nome: string) =>
      this.db.queryOne(
        'SELECT periodo, tipo, credito_gastos AS creditoGastos FROM planos WHERE user_id = :userId AND nome = :nome',
        { userId, nome },
      ),
    );
    return { escolhas, chave: crypto.randomUUID() };
  }
  async paymentPreference(userId: number) {
    const row = await this.db.queryOne(
      `SELECT m.id AS mensagemId FROM users u
 LEFT JOIN mensagens m ON m.id = u.mensagem_pagamento_padrao_id AND m.user_id = u.id
 WHERE u.id = :userId`,
      { userId },
    );
    return { mensagemId: row?.mensagemId ?? null };
  }
  async savePaymentPreference(userId: number, value: unknown) {
    const mensagemId = value === '' || value === null ? null : Number(value);
    if (mensagemId !== null) {
      if (!Number.isSafeInteger(mensagemId) || mensagemId <= 0)
        return { status: 400, data: { message: 'Mensagem inv\u00e1lida.' } };
      const message = await this.db.queryOne(
        'SELECT id FROM mensagens WHERE id = :mensagemId AND user_id = :userId',
        { mensagemId, userId },
      );
      if (!message)
        return {
          status: 400,
          data: { message: 'Mensagem n\u00e3o encontrada.' },
        };
    }
    await this.db.execute(
      'UPDATE users SET mensagem_pagamento_padrao_id = :mensagemId WHERE id = :userId',
      { mensagemId, userId },
    );
    return { status: 200, data: { mensagemId } };
  }
  async paymentLink(userId: number, value: unknown) {
    const id = Number(value);
    const owner = await this.db.queryOne(
      'SELECT id FROM clientes WHERE id = :id AND user_id = :userId LIMIT 1',
      { id, userId },
    );
    if (!owner)
      return {
        status: 404,
        data: { ok: false, error: 'Cliente n\u00e3o encontrado.' },
      };
    const url = await this.db.paymentUrl(id);
    return url
      ? { status: 200, data: { ok: true, url } }
      : { status: 500, data: { ok: false, error: 'Falha ao gerar link.' } };
  }
}
