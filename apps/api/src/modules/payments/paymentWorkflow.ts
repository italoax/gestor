import { randomUUID, createHash } from 'node:crypto';
import { Decimal } from 'decimal.js';
import {
  authenticateWebhook,
  webhookSecurityFor,
} from './paymentWebhooks.ts';
// Regras de pagamento independentes do transporte HTTP e de conexoes reais.
import { safeError } from '../../core/security/safeError.ts';
import { CupomError } from '../growth/cupomRules.ts';
export function createPaymentWorkflow({
  execute,
  queryOne,
  env,
  configDoProvider,
  escolherProvedor,
  getProvider,
  normalizeStatus,
  formatMoney,
  formatDateBr,
  registrarPagamentoPendente,
  enviarConfirmacaoPix,
  tokenPagamentoOriginal,
  escolhasRenovacao,
  queryRows = undefined,
  withTransaction = undefined,
  webhookSecurity = webhookSecurityFor,
  claimPaymentCheck = async (_id: number) => true,
  reconcileConfirmations = async (_signal?: AbortSignal) => {},
  retryConfirmation = async (_userId, _clienteId, _pagamentoId) => {},
  // Cupom digitado pelo cliente; sem aplicador, o PIX não aceita cupom.
  aplicarCupom = null as
    | null
    | ((pedido: {
        userId: number;
        clienteId: number;
        codigo: unknown;
        valor: number;
      }) => Promise<{
        cupomId: number;
        codigo: string;
        valorOriginal: number;
        desconto: number;
        valorFinal: number;
      }>),
}) {
  const json = (status, data) => ({ kind: 'json' as const, status, data });
  const view = (status, name, data) => ({
    kind: 'view' as const,
    status,
    view: name,
    data,
  });
  const redirect = (status, path) => ({
    kind: 'redirect' as const,
    status,
    path,
  });
  async function clienteByToken(token) {
    if (!token || token.length < 16) return null;
    return queryOne(
      `SELECT id, user_id AS userId, nome, user, telas, servidor, plano_adicional, hora_vencimento AS horaVencimento, telefone, plano, valor, vencimento,
            pagamento_token AS pagamentoToken
       FROM clientes
      WHERE pagamento_token = :token AND arquivado = 0
      LIMIT 1`,
      { token },
    );
  }
  async function planosDoCliente(cliente) {
    return escolhasRenovacao(cliente, (nome) =>
      queryOne(
        'SELECT periodo, tipo, credito_gastos AS creditoGastos FROM planos WHERE user_id = :userId AND nome = :nome LIMIT 1',
        { userId: cliente.userId, nome },
      ),
    );
  }
  async function processarPagamento(
    provider,
    providerPaymentId,
    body,
    request,
  ) {
    if (!queryRows || !withTransaction) return { status: 503 };
    const candidates = await queryRows(
      `SELECT id, user_id AS userId, cliente_id AS clienteId, valor, provider, status,
       external_reference AS externalReference, user_notificado AS userNotificado
       FROM pagamentos WHERE mp_payment_id = :mpId AND provider = :provider LIMIT 2`,
      { mpId: providerPaymentId, provider },
    );
    if (candidates.length === 0) return { status: 200 };
    if (candidates.length !== 1) return { status: 409 };
    const pagamento = candidates[0];
    if (provider === 'pagarme') return { status: 503 };
    const impl = getProvider(provider);
    if (!impl) return { status: 503 };
    if (impl.verifiedApi !== true) {
      const security = webhookSecurity(pagamento.userId, provider);
      if (!security) return { status: 503 };
      if (!authenticateWebhook(provider, body, request, security))
        return { status: 401 };
    }
    const cfg = await configDoProvider(pagamento.userId, provider);
    if (!cfg) return { status: 503 };
    if (impl.verifiedApi === true) {
      // A callback is only a wake-up signal: approval comes from the authenticated
      // provider API and must match the stored ID, amount, currency and reference.
      if (!(await claimPaymentCheck(Number(pagamento.id))))
        return { status: 200 };
    }
    const status = await impl.consultarPagamento(
      cfg.credenciais,
      providerPaymentId,
    );
    const norm = normalizeStatus(status.status);
    const expectedReference =
      pagamento.externalReference || `cliente=${pagamento.clienteId}`;
    if (
      String(status.id) !== providerPaymentId ||
      status.currency !== 'BRL' ||
      !new Decimal(status.amount).isFinite() ||
      !new Decimal(status.amount).equals(pagamento.valor) ||
      !(
        status.externalReference === expectedReference ||
        (impl.name === 'picpay' &&
          status.referenceDigest ===
            createHash('sha256')
              .update(expectedReference)
              .digest('hex')
              .slice(0, 32))
      )
    )
      return { status: 422 };
    let approved = false;
    await withTransaction(async (connection) => {
      const [rows] = await connection.query(
        'SELECT p.status FROM pagamentos p JOIN clientes c ON c.id=p.cliente_id AND c.user_id=p.user_id WHERE p.id=:id AND p.user_id=:userId AND p.cliente_id=:clienteId AND p.provider=:provider AND p.mp_payment_id=:mpId FOR UPDATE',
        {
          id: pagamento.id,
          userId: pagamento.userId,
          clienteId: pagamento.clienteId,
          provider,
          mpId: providerPaymentId,
        },
      );
      if (rows.length !== 1) throw new Error('Pagamento indisponível.');
      approved = rows[0].status === 'approved';
      // Entrega atrasada não reabre nem reaplica uma transição financeira.
      const refund =
        rows[0].status === 'approved' &&
        ['refunded', 'charged_back'].includes(
          String(status.status).toLowerCase(),
        );
      if ((rows[0].status !== 'pending' && !refund) || norm === 'pending')
        return;
      await connection.execute(
        `UPDATE pagamentos SET status=:status, pago_em=:pagoEm
        WHERE id=:id AND user_id=:userId AND cliente_id=:clienteId AND provider=:provider AND mp_payment_id=:mpId`,
        {
          status: norm,
          pagoEm:
            norm === 'approved' && status.pagoEm
              ? new Date(status.pagoEm)
                  .toISOString()
                  .slice(0, 19)
                  .replace('T', ' ')
              : null,
          id: pagamento.id,
          userId: pagamento.userId,
          clienteId: pagamento.clienteId,
          provider,
          mpId: providerPaymentId,
        },
      );
      approved = norm === 'approved';
    });
    // A implementação existente reivindica a notificação sob FOR UPDATE, com
    // unicidade persistida; novas entregas recuperam falhas sem dupla renovação.
    if (approved)
      await notificarPagamento(
        pagamento.id,
        pagamento.userId,
        pagamento.clienteId,
        Number(status.amount),
      );
    return { status: 200 };
  }
  async function notificarPagamento(pagamentoId, userId, clienteId, _valor) {
    const registrado = await registrarPagamentoPendente(pagamentoId, userId);
    const send = registrado ? enviarConfirmacaoPix : retryConfirmation;
    await send(userId, clienteId, pagamentoId).catch((error) =>
      console.warn('[confirmacaoPix] falhou:', safeError(error)),
    );
  }

  return {
    async reconcilePending(afterId = 0, signal?: AbortSignal) {
      if (!queryRows || signal?.aborted) return 0;
      await reconcileConfirmations(signal);
      const rows = await queryRows(
        `SELECT id, provider, mp_payment_id AS providerId FROM pagamentos
        WHERE id > :afterId AND provider IN ('abacatepay','pushinpay','efi','inter','stripe','picpay')
        AND (status = 'pending' OR (status = 'approved' AND user_notificado = 0))
        AND created_at > DATE_SUB(NOW(), INTERVAL 2 DAY) ORDER BY id LIMIT 40`,
        { afterId },
      );
      for (let index = 0; index < rows.length; index += 3) {
        if (signal?.aborted) return 0;
        await Promise.all(
          rows.slice(index, index + 3).map(async (row) => {
            try {
              await processarPagamento(
                row.provider,
                String(row.providerId),
                {},
                {},
              );
            } catch (error) {
              console.warn('[pagamento/conciliar]', safeError(error));
            }
          }),
        );
      }
      return rows.length === 40 ? Number(rows.at(-1).id) : 0;
    },
    async alias(aliasValue) {
      try {
        const alias = String(aliasValue);
        const row = /^[A-Za-z0-9_-]{16}$/.test(alias)
          ? await queryOne(
              'SELECT id FROM clientes WHERE pagamento_curto = :alias AND arquivado = 0 AND portal_bloqueado = 0 LIMIT 1',
              { alias },
            )
          : null;
        if (!row)
          return view(404, 'pages/pagar-erro', {
            layout: false,
            title: 'Link inválido',
            motivo: 'Link de pagamento inválido ou indisponível.',
          });
        return redirect(
          302,
          `/area-cliente/login?acesso=${encodeURIComponent(alias)}`,
        );
      } catch (error) {
        throw error;
      }
    },
    async page(tokenValue, short, query) {
      try {
        const token = String(tokenValue);
        const cliente = await clienteByToken(
          short ? tokenPagamentoOriginal(token) : token,
        );
        if (!cliente)
          return view(404, 'pages/pagar-erro', {
            layout: false,
            title: 'Link inválido',
            motivo: 'Link de pagamento inválido ou expirado.',
          });
        const provider = await escolherProvedor(cliente.userId);
        if (!provider) {
          return view(503, 'pages/pagar-erro', {
            layout: false,
            title: 'Indisponível',
            motivo:
              'Pagamento online ainda não foi configurado pelo seu provedor.',
          });
        }
        const escolhas = await planosDoCliente(cliente);
        const grupo =
          escolhas.find((g) => g.selecao === query.selecao) || escolhas[0];
        const renovacaoDados = JSON.stringify(grupo.dados);
        const opcoes = grupo.opcoes;
        const periodos = Number(query.periodos ?? 1);
        const selecionada =
          opcoes.find((opcao) => opcao.periodos === periodos) || opcoes[0];
        const pendente = await queryOne(
          `SELECT id, user_id AS userId, cliente_id AS clienteId, valor, provider,
              mp_payment_id AS mpPaymentId, mp_qr_text AS mpQrText,
              mp_qr_base64 AS mpQrBase64, status, user_notificado AS userNotificado
         FROM pagamentos
        WHERE cliente_id = :clienteId AND user_id = :userId AND status = 'pending' AND valor = :valor AND provider = :provider
          AND renovacao_periodos = :periodos
          AND renovacao_dados = :renovacaoDados
          AND created_at > DATE_SUB(NOW(), INTERVAL 30 MINUTE)
        ORDER BY id DESC LIMIT 1`,
          {
            clienteId: cliente.id,
            userId: cliente.userId,
            valor: selecionada.valor,
            provider: provider.provider,
            periodos: selecionada.periodos,
            renovacaoDados,
          },
        );
        return view(200, 'pages/pagar', {
          layout: false,
          title: 'Pagamento',
          cliente,
          escolhas,
          selecao: grupo.selecao,
          pagamento: pendente,
          paymentProvider: provider.provider,
          payerDetailsRequired:
            getProvider(provider.provider)?.payerDetails === true,
          valorFormatado: formatMoney(selecionada.valor),
          opcoesRenovacao: opcoes,
          periodosSelecionados: selecionada.periodos,
          vencimentoFormatado: formatDateBr(cliente.vencimento),
        });
      } catch (error) {
        throw error;
      }
    },
    async create(tokenValue, body) {
      try {
        const cliente = await clienteByToken(String(tokenValue));
        if (!cliente) return json(404, { ok: false, error: 'Link inválido.' });
        const providerCfg = await escolherProvedor(cliente.userId);
        if (!providerCfg)
          return json(503, { ok: false, error: 'Pagamento não configurado.' });
        const provider = getProvider(providerCfg.provider);
        if (!provider)
          return json(503, { ok: false, error: 'Provedor não suportado.' });
        const payerEmail = String(body?.payerEmail || '').trim();
        const payerName = String(body?.payerName || '')
          .replace(/[^\p{L}\d &]/gu, ' ')
          .trim();
        const payerDocument = String(body?.payerDocument || '')
          .replace(/[^a-zA-Z0-9]/g, '')
          .toUpperCase();
        if (
          provider.payerDetails &&
          (payerName.length < 3 ||
            payerName.length > 255 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail) ||
            payerEmail.length > 254 ||
            !/^(\d{11}|[A-Z0-9]{14})$/.test(payerDocument))
        )
          return json(400, {
            ok: false,
            error:
              'Informe o nome completo, e-mail e CPF ou CNPJ do pagador para gerar o PIX.',
          });
        if (!cliente.valor || cliente.valor <= 0) {
          return json(400, {
            ok: false,
            error: 'Valor do plano não definido.',
          });
        }
        const escolhas = await planosDoCliente(cliente);
        const grupo =
          body?.selecao === undefined
            ? escolhas[0]
            : escolhas.find((g) => g.selecao === body.selecao);
        if (!grupo)
          return json(400, {
            ok: false,
            error: 'Selecione os planos que deseja renovar.',
          });
        const periodos = Number(body?.periodos ?? 1);
        const opcao = grupo.opcoes.find((opcao) => opcao.periodos === periodos);
        if (!opcao)
          return json(400, {
            ok: false,
            error: 'Escolha uma duração de renovação válida.',
          });
        const codigoCupom = String(body?.cupom ?? '').trim();
        let cupom = null;
        if (codigoCupom) {
          if (!aplicarCupom)
            return json(400, { ok: false, error: 'Cupons indisponíveis.' });
          try {
            cupom = await aplicarCupom({
              userId: Number(cliente.userId),
              clienteId: Number(cliente.id),
              codigo: codigoCupom,
              valor: Number(opcao.valor),
            });
          } catch (error) {
            if (error instanceof CupomError)
              return json(400, { ok: false, error: error.message });
            throw error;
          }
        }
        const valor = cupom ? cupom.valorFinal : opcao.valor;
        const cupomResposta = cupom
          ? {
              cupom: cupom.codigo,
              valorOriginal: cupom.valorOriginal,
              desconto: cupom.desconto,
              valorFinal: cupom.valorFinal,
            }
          : {};
        const renovacaoDados = JSON.stringify(grupo.dados);
        // Reusa pagamento pendente da mesma sessão+provedor.
        const existente = await queryOne(
          `SELECT id, provider, mp_payment_id AS mpPaymentId, mp_qr_text AS mpQrText, mp_qr_base64 AS mpQrBase64, status
         FROM pagamentos
        WHERE cliente_id = :clienteId AND user_id = :userId AND status = 'pending'
          AND provider = :provider AND valor = :valor
          AND renovacao_periodos = :periodos AND renovacao_dados = :renovacaoDados
          AND cupom_id <=> :cupomId
          AND created_at > DATE_SUB(NOW(), INTERVAL 30 MINUTE)
        ORDER BY id DESC LIMIT 1`,
          {
            clienteId: cliente.id,
            userId: cliente.userId,
            provider: providerCfg.provider,
            valor,
            periodos,
            renovacaoDados,
            cupomId: cupom?.cupomId ?? null,
          },
        );
        if (existente?.mpQrText) {
          return json(200, {
            ok: true,
            pagamentoId: existente.id,
            mpPaymentId: existente.mpPaymentId,
            qrText: provider.checkout ? '' : existente.mpQrText,
            checkoutUrl: provider.checkout ? existente.mpQrText : undefined,
            qrBase64: existente.mpQrBase64,
            status: existente.status,
            provider: providerCfg.provider,
            ...cupomResposta,
          });
        }
        const notificationUrl = `${env.appUrl.replace(/\/$/, '')}/webhook/${providerCfg.provider}`;
        const externalReference = `g${cliente.userId}-${cliente.id}-${randomUUID()}`;
        const pix = await provider.criarPix(providerCfg.credenciais, {
          valor,
          descricao: `${grupo.label} — ${cliente.nome} — ${opcao.label}`.slice(
            0,
            250,
          ),
          payerNome: provider.payerDetails ? payerName : cliente.nome,
          payerEmail,
          payerDocument,
          returnUrl: `${env.appUrl.replace(/\/$/, '')}/pagar/${encodeURIComponent(String(tokenValue))}`,
          customerReference: `cliente=${cliente.id}`,
          notificationUrl,
          externalReference,
        });
        const insert = await execute(
          `INSERT INTO pagamentos
        (user_id, cliente_id, valor, descricao, provider, mp_payment_id, mp_qr_text, mp_qr_base64, status, expirado_em, renovacao_periodos, renovacao_dados, external_reference, cupom_id, valor_original)
       VALUES (:userId, :clienteId, :valor, :descricao, :provider, :mpId, :qrText, :qrBase64, :status, :expira, :periodos, :renovacaoDados, :externalReference, :cupomId, :valorOriginal)`,
          {
            userId: cliente.userId,
            cupomId: cupom?.cupomId ?? null,
            valorOriginal: cupom ? cupom.valorOriginal : null,
            externalReference,
            clienteId: cliente.id,
            valor,
            periodos,
            renovacaoDados,
            descricao: `Renovação — ${grupo.label} — ${opcao.label}${cupom ? ` — cupom ${cupom.codigo}` : ''}`.slice(
              0,
              250,
            ),
            provider: providerCfg.provider,
            mpId: pix.id,
            qrText: pix.checkoutUrl || pix.qrText,
            qrBase64: pix.qrBase64,
            status:
              normalizeStatus(pix.status) === 'approved'
                ? 'approved'
                : 'pending',
            expira: pix.expiresAt
              ? new Date(pix.expiresAt)
                  .toISOString()
                  .slice(0, 19)
                  .replace('T', ' ')
              : null,
          },
        );
        return json(200, {
          ok: true,
          pagamentoId: insert.insertId,
          mpPaymentId: pix.id,
          qrText: pix.qrText,
          checkoutUrl: pix.checkoutUrl,
          qrBase64: pix.qrBase64,
          status: pix.status,
          provider: providerCfg.provider,
          ...cupomResposta,
        });
      } catch (error) {
        console.error('[pagar/criar]', safeError(error));
        return json(500, {
          ok: false,
          error:
            'Não foi possível gerar o pagamento. Tente novamente mais tarde.',
        });
      }
    },
    async status(tokenValue, paymentId) {
      try {
        const cliente = await clienteByToken(String(tokenValue));
        if (!cliente) return json(404, { ok: false, error: 'Link inválido.' });
        const row = await queryOne(
          `SELECT id, status FROM pagamentos WHERE id = :id AND cliente_id = :clienteId AND user_id = :userId LIMIT 1`,
          {
            id: Number(paymentId),
            clienteId: cliente.id,
            userId: cliente.userId,
          },
        );
        if (!row)
          return json(404, { ok: false, error: 'Pagamento não encontrado.' });
        return json(200, { ok: true, status: row.status });
      } catch (error) {
        return json(500, {
          ok: false,
          error:
            'Não foi possível consultar o pagamento. Tente novamente mais tarde.',
        });
      }
    },
    async webhook(provider, body, request = {}) {
      try {
        let id = '';
        if (provider === 'mercadopago') {
          if (
            /^(order|payment)/i.test(String(body?.type ?? body?.action ?? ''))
          )
            id = String(body?.data?.id ?? '');
        } else if (provider === 'asaas') id = String(body?.payment?.id ?? '');
        else if (provider === 'openpix')
          id = String(
            body?.charge?.correlationID ??
              body?.pix?.charge?.correlationID ??
              '',
          );
        else if (provider === 'pagbank')
          id = String(body?.id ?? body?.charges?.[0]?.id ?? '');
        else if (provider === 'pagarme') id = String(body?.data?.id ?? '');
        else if (provider === 'pushinpay')
          id = String(body?.id ?? '').toLowerCase();
        else if (provider === 'abacatepay')
          id = String(
            body?.data?.payment?.id ??
              body?.data?.pixQrCode?.id ??
              body?.data?.id ??
              '',
          );
        else if (provider === 'stripe')
          id = String(body?.data?.object?.id ?? '');
        else if (provider === 'picpay')
          id = String(
            body?.merchantChargeId ?? body?.data?.merchantChargeId ?? '',
          );
        else if (provider === 'efi' || provider === 'inter') {
          const entries = Array.isArray(body) ? body : body?.pix || [body];
          if (!Array.isArray(entries) || entries.length > 100)
            return { status: 400 };
          for (const entry of entries) {
            const txid = String(entry?.txid || '');
            if (!/^[a-zA-Z0-9]{26,35}$/.test(txid)) continue;
            const result = await processarPagamento(
              provider,
              txid,
              body,
              request,
            );
            if (result.status >= 400) return result;
          }
          return { status: 200 };
        }
        // Eventos sem recurso suportado são reconhecidos sem processamento,
        // preservando probes de configuração e tipos não utilizados.
        if (!id) return { status: 200 };
        if (id.length > 200 || /[\x00-\x1f]/.test(id)) return { status: 400 };
        return await processarPagamento(provider, id, body, request);
      } catch (error) {
        console.error('[webhook]', safeError(error));
        return { status: 503 };
      }
    },
  };
}
