// Renovação de clientes: "Renovar planos" (vários acessos) e "Registrar pagamento".
import type {
  ClientActionContext,
  ClientMutationDeps,
  ClientMutationHelpers,
} from './clientMutationContext.ts';
import {
  nomesContas,
  servidoresContas,
} from '../../../../../shared/clients/renewal.ts';

export function createPlanRenewalAction(
  { renovarPlanosDoCliente, lerPlanoAdicional, verificarCreditosServidor }: ClientMutationDeps,
  { mensagemDaRenovacao, confirmarMensagemRenovacao }: ClientMutationHelpers,
) {
  return async function renovarPlanos({ userId, body, id, sendMessage, flash, redirect }: ClientActionContext) {
    const mensagemId = mensagemDaRenovacao(body);
    const resultado = await renovarPlanosDoCliente(userId, id, {
      selecao: String(body.selecao),
      periodos: Number(body.periodos),
      chave: String(body.chave),
      formaPagamento: String(body.forma_pagamento),
      vencimentoPrincipal: body.vencimento_principal,
      vencimentoAdicional: body.vencimento_adicional,
      antesDeConfirmar: mensagemId
        ? async ({ cliente, itens, total }, connection) => {
            const adicional = lerPlanoAdicional(cliente.plano_adicional);
            const nomes = nomesContas(
              itens,
              (item) => item.chave === 'principal',
            );
            const resumo = itens
              .map((item, i) => {
                const [ano, mes, dia] = item.vencimento.split('-');
                return `${nomes[i]} — renovado até ${dia}/${mes}/${ano}`;
              })
              .join('\n');
            await confirmarMensagemRenovacao(
              userId,
              {
                ...cliente,
                valor: total,
                resumo_acessos: resumo,
                acessosCobranca: itens,
                servidor: servidoresContas(itens),
                plano: [...new Set(itens.map((item) => item.plano))].join(
                  ' + ',
                ),
                vencimento: itens[0].vencimento,
                // Uma conta: o usuário dela. As duas juntas: sem usuário.
                user:
                  itens.length !== 1
                    ? ''
                    : itens[0].chave === 'principal'
                      ? cliente.user
                      : (adicional?.user ?? ''),
                senha:
                  itens.length !== 1
                    ? null
                    : itens[0].chave === 'principal'
                      ? cliente.senha
                      : (adicional?.senha ?? null),
              },
              mensagemId,
              connection,
              sendMessage,
            );
          }
        : undefined,
    });
    if (!resultado.duplicado) {
      await verificarCreditosServidor(userId, '', 0, 0);
    }
    flash(
      'modal-success',
      resultado.duplicado
        ? 'Renovação já registrada.'
        : `Renovação registrada. Total: R$ ${resultado.total.toFixed(2).replace('.', ',')}.`,
    );
    if (mensagemId && !resultado.duplicado)
      flash(
        'modal-success',
        'Mensagem de renovação enviada pelo WhatsApp.',
      );
    return redirect('/clientes');
  };
}

export function createPaymentAction(
  {
    queryOne,
    withTransaction,
    appNowSql,
    appTodayIso,
    normalizeDateInput,
    toNullableString,
    toNumber,
    CreditosError,
    consumoRenovacao,
    debitarCreditos,
    verificarCreditosServidor,
  }: ClientMutationDeps,
  {
    mensagemDaRenovacao,
    resolverServidorDoCliente,
    registrarTransacaoCliente,
    confirmarMensagemRenovacao,
  }: ClientMutationHelpers,
) {
  return async function registrarPagamento({ userId, body, id, sendMessage, flash, redirect }: ClientActionContext) {
    // Dedup server-side: se ja existe uma "Renovacao" pra esse cliente nos
    // ultimos 30 segundos, considera duplicata (double-click, retry de rede,
    // botao fora do form que escapou do anti-double-click do front).
    // Idempotente: devolve sucesso sem reprocessar — nao consome credito
    // extra, nao cria transacao duplicada, nao re-envia WhatsApp.
    const dup = await queryOne(
      `SELECT id FROM transacoes
      WHERE user_id = :userId AND cliente_id = :id AND descricao = 'Renovação'
        AND created_at >= DATE_SUB(NOW(), INTERVAL 30 SECOND)
      ORDER BY id DESC LIMIT 1`,
      { userId, id },
    );
    if (dup) {
      flash('modal-success', 'Pagamento ja registrado.');
      return redirect('/clientes');
    }
    const mensagemPagamentoId = mensagemDaRenovacao(body);
    const vencimento = normalizeDateInput(body.vencimento);
    const pagoEm = normalizeDateInput(body.pago_em);
    if (!vencimento || (String(body.pago_em ?? '').trim() && !pagoEm)) {
      flash('modal-error', 'Data inválida. Use dd/mm/aaaa.');
      return redirect('/clientes');
    }
    const plano = String(body.plano ?? '').trim();
    const servidor = String(body.servidor ?? '').trim();
    if (!plano || !servidor) {
      flash(
        'modal-error',
        'Este cliente está sem plano e/ou servidor. Edite o cliente para preencher esses campos antes de renovar.',
      );
      return redirect('/clientes');
    }
    const valor = toNumber(body.valor);
    // Se o usuário não preencheu "valor pago", assume = valor da venda.
    const valorPago =
      body.valor_pago !== undefined && String(body.valor_pago).trim()
        ? toNumber(body.valor_pago)
        : valor;
    const telas = Number(body.telas);
    const creditosGastos = Number(body.creditos_gastos);
    // Consumo = telas × períodos renovados × créditos do plano.
    const planoRenovacao = await queryOne(
      'SELECT credito_gastos AS creditoGastos FROM planos WHERE user_id = :userId AND nome = :nome LIMIT 1',
      { userId, nome: plano },
    );
    if (!planoRenovacao)
      throw new CreditosError(
        'Plano não encontrado. Selecione um plano cadastrado para renovar.',
      );
    const consumo = consumoRenovacao(
      telas,
      creditosGastos,
      Number(planoRenovacao?.creditoGastos) || 1,
    );
    const telasN = telas;
    // Custo automático = valor_cred do servidor × créditos consumidos.
    // `servidorResolvido` cobre o caso onde o cliente ficou com nome antigo (ex.
    // "UNITV") depois que o catálogo virou "UNITV 30 DIAS" — busca prefix match
    // e, se único, adota como o nome canônico daqui pra frente.
    let custoPagamento = toNumber(body.custo_pagamento);
    let servidorResolvido = servidor;
    if (servidor) {
      const srv = await resolverServidorDoCliente(userId, servidor);
      if (srv) {
        servidorResolvido = srv.nome;
        const consumoCalc = consumo > 0 ? consumo : telasN; // fallback antigo: telas
        if (!custoPagamento && srv.valorCred)
          custoPagamento = Number(
            (Number(srv.valorCred) * consumoCalc).toFixed(2),
          );
      }
    }
    const saldo = await withTransaction(async (conn) => {
      const [clientes] = await conn.query(
        'SELECT id FROM clientes WHERE id = :id AND user_id = :userId FOR UPDATE',
        { id, userId },
      );
      if (!clientes.length)
        throw new CreditosError('Cliente não encontrado.');
      const [duplicados] = await conn.query(
        `SELECT id FROM transacoes WHERE user_id = :userId AND cliente_id = :id
         AND descricao = 'Renovação' AND created_at >= DATE_SUB(NOW(), INTERVAL 30 SECOND)`,
        { id, userId },
      );
      if (duplicados.length) return null;
      const saldo = await debitarCreditos(
        conn,
        userId,
        servidorResolvido,
        consumo,
      );
      // Empty-string check feito no JS (não no SQL com NULLIF). Antes, comparar
      // o valor mascarado pelo placeholder com a string literal '' disparava
      // "Illegal mix of collations" no MySQL quando a sessão usava utf8mb4_general_ci
      // mas a coluna está em utf8mb4_unicode_ci.
      await conn.execute(
        `UPDATE clientes SET pago_em = COALESCE(:pagoEm, :now), valor_pago = :valorPago,
           forma_pagamento = :formaPagamento, vencimento = :vencimento, plano = :plano,
           servidor = COALESCE(:servidorOrNull, servidor),
           valor = :valor, telas = :telas, creditos_gastos = :creditosGastos,
           custo_pagamento = :custoPagamento, observacao_pagamento = :observacaoPagamento,
           hora_vencimento = COALESCE(:horaVencimentoOrNull, hora_vencimento),
           status = 'Ativo'
        WHERE id = :id AND user_id = :userId`,
        {
          id,
          userId,
          pagoEm: toNullableString(pagoEm),
          now: appNowSql(),
          valorPago,
          formaPagamento: toNullableString(body.forma_pagamento),
          vencimento,
          plano,
          // Salva o nome resolvido (após prefix match) — limpa a inconsistência herdada.
          servidorOrNull: servidorResolvido || null,
          valor: Number((valor / creditosGastos).toFixed(2)),
          telas,
          creditosGastos,
          custoPagamento,
          observacaoPagamento: toNullableString(body.observacao_pagamento),
          horaVencimentoOrNull: toNullableString(body.hora_vencimento),
        },
      );
      // Registra a renovação na aba Transações.
      const [cliRows] = await conn.query(
        'SELECT *, valor_pago AS valorPago, custo_pagamento AS custoPagamento, forma_pagamento AS formaPagamento FROM clientes WHERE id = :id AND user_id = :userId LIMIT 1',
        { id, userId },
      );
      const cliTx = cliRows[0];
      if (cliTx) {
        await registrarTransacaoCliente(
          {
            userId,
            clienteId: id,
            clienteNome: cliTx.nome,
            descricao: 'Renovação',
            data: pagoEm || appTodayIso(),
            formaPagamento: cliTx.formaPagamento,
            plano: cliTx.plano,
            servidor: cliTx.servidor,
            // Créditos na transação = consumo real dos períodos no servidor.
            telas: Number(cliTx.telas) || 1,
            creditos: consumo > 0 ? consumo : creditosGastos,
            custo: Number(cliTx.custoPagamento) || 0,
            valorVenda: Number(cliTx.valorPago) || 0,
          },
          conn,
        );
      }
      if (mensagemPagamentoId) {
        if (!cliTx) throw new CreditosError('Cliente não encontrado.');
        await confirmarMensagemRenovacao(
          userId,
          cliTx,
          mensagemPagamentoId,
          conn,
          sendMessage,
        );
      }
      return saldo;
    });
    if (!saldo) {
      flash('modal-success', 'Pagamento já registrado.');
      return redirect('/clientes');
    }
    await verificarCreditosServidor(
      userId,
      servidorResolvido,
      saldo.antes,
      saldo.depois,
    );
    flash('modal-success', 'Pagamento registrado com sucesso.');
    if (mensagemPagamentoId)
      flash('modal-success', 'Mensagem enviada ao cliente pelo WhatsApp.');
    return redirect('/clientes');
  };
}
