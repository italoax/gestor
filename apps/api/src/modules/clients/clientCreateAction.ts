// Cadastro de cliente novo: grava o cliente, o primeiro pagamento (se marcado)
// e envia a mensagem de boas-vindas. A validação fica em clientSaveAction.ts.
import type {
  ClientActionContext,
  ClientMutationDeps,
  ClientMutationHelpers,
} from './clientMutationContext.ts';

export function createClientCreateAction(
  {
    crypto,
    queryOne,
    withTransaction,
    appNowSql,
    appTodayIso,
    boolField,
    toNumber,
    getPixConfig,
    consumoRenovacao,
    debitarCreditos,
    recordClientActivity,
  }: ClientMutationDeps,
  {
    resolverServidorDoCliente,
    registrarTransacaoCliente,
    sessaoWhatsappPrincipal,
  }: ClientMutationHelpers,
) {
  // Devolve um resultado só quando o cadastro termina antes (envio repetido).
  return async function criarCliente(
    { userId, body, sendMessage, flash, redirect }: ClientActionContext,
    { data, trial, adicional, planoAdicional }: {
      data: Record<string, any>;
      trial: boolean;
      adicional: any;
      planoAdicional: string | null;
    },
  ) {
    // Dedup anti-duplo-submit (defesa em profundidade, além da trava de front):
    // se um cliente com o MESMO telefone foi criado por este usuário nos últimos
    // 15s, trata como reenvio duplicado — não cria de novo, não consome crédito,
    // não dispara a mensagem de boas-vindas 2×. Mesma ideia da dedup da renovação.
    const dupCliente = await queryOne(
      `SELECT id FROM clientes
      WHERE user_id = :userId AND telefone = :telefone
        AND created_at >= DATE_SUB(NOW(), INTERVAL 15 SECOND)
      ORDER BY id DESC LIMIT 1`,
      { userId, telefone: data.telefone },
    );
    if (dupCliente) {
      flash('success', 'Cliente criado.');
      return redirect('/clientes');
    }
    // Novo cliente conta como primeiro pagamento (a menos que o usuário desmarque a opção).
    // Checkbox desmarcado não aparece no body (undefined). boolField trata isso como false — comportamento correto.
    const registrarPagamento = !trial && boolField(body.registrar_pagamento);
    if (registrarPagamento) {
      if (!data.pagoEm) data.pagoEm = appNowSql();
      if (!data.valorPago) data.valorPago = data.valor;
      // Custo automático = valor do crédito (do servidor) × créditos consumidos.
      // Só calcula se o usuário não informou um custo manual (que veio 0 do form atual).
      if (!data.custoPagamento && data.servidor) {
        const srv = await resolverServidorDoCliente(userId, data.servidor);
        if (srv) data.servidor = srv.nome;
        const consumoCalc =
          data.creditosGastos > 0
            ? data.creditosGastos
            : toNumber(data.telas, 1);
        if (srv?.valorCred)
          data.custoPagamento = Number(
            (Number(srv.valorCred) * consumoCalc).toFixed(2),
          );
      }
    } else {
      // Sem registro de pagamento: salva NULL (não 0) nos campos financeiros para não
      // inflar relatórios com "valor_pago = R$ 0,00" para clientes que nunca pagaram.
      data.pagoEm = null;
      data.valorPago = null;
      data.formaPagamento = null;
      data.custoPagamento = null;
    }
    // Transação: INSERT cliente + UPDATE saldo + INSERT transação são atômicos.
    // Antes, se caísse entre INSERT cliente e INSERT transação, o cliente
    // ficava sem registro de pagamento (relatório financeiro desatualizado).
    const consumo =
      data.creditosGastos > 0
        ? data.creditosGastos
        : toNumber(data.telas, 1);
    // Gera token único pro link público de pagamento já no cadastro — assim o
    // placeholder {link_pagamento} dos templates funciona desde a 1ª mensagem.
    data.pagamentoToken = crypto.randomBytes(16).toString('hex');
    await withTransaction(async (conn) => {
      const [novo] = await conn.execute(
        `INSERT INTO clientes (user_id, nome, user, telefone, vencimento, plano, valor, status, servidor, telas,
           creditos_gastos, pago_em, valor_pago, forma_pagamento, custo_pagamento, observacao_pagamento,
           senha, email, captacao, aniversario, link_m3u, time_cliente, telefone_secundario,
           observacoes, data_inicio, hora_vencimento, pontos_fidelidade,
           enviar_boas_vindas, dispositivo, aplicativo, pagamento_token, plano_adicional, indicado_por)
       VALUES (:userId, :nome, :user, :telefone, :vencimento, :plano, :valor, :status, :servidor, :telas,
           :creditosGastos, :pagoEm, :valorPago, :formaPagamento, :custoPagamento, :observacaoPagamento,
           :senha, :email, :captacao, :aniversario, :linkM3u, :timeCliente, :telefoneSecundario,
           :observacoes, :dataInicio, :horaVencimento, :pontosFidelidade,
           :enviarBoasVindas, :dispositivo, :aplicativo, :pagamentoToken, :planoAdicional, :indicadoPor)`,
        { ...data, indicadoPor: data.indicadoPor ?? null, planoAdicional },
      );
      // Os relatórios contam a conversão de testes por este registro.
      if (trial)
        await recordClientActivity(
          {
            userId,
            clientId: Number(novo.insertId),
            type: 'cadastro',
            title: 'Teste criado',
            detail: 'Cadastrado como cliente em teste.',
          },
          conn,
        );
      if (registrarPagamento && adicional) {
        const [planosAdicionais] = await conn.query(
          'SELECT credito_gastos AS creditoGastos FROM planos WHERE user_id = :userId AND nome = :nome',
          { userId, nome: adicional.plano },
        );
        const consumoAdicional = consumoRenovacao(
          adicional.telas,
          1,
          Number(planosAdicionais[0]?.creditoGastos) || 1,
        );
        await debitarCreditos(
          conn,
          userId,
          adicional.servidor,
          consumoAdicional,
        );
        const [srvs] = await conn.query(
          'SELECT valor_cred FROM servidores WHERE user_id = :userId AND nome = :nome',
          { userId, nome: adicional.servidor },
        );
        const custoAdicional = Number(
          (Number(srvs[0]?.valor_cred || 0) * consumoAdicional).toFixed(2),
        );
        await registrarTransacaoCliente(
          {
            userId,
            clienteId: Number(novo.insertId),
            clienteNome: data.nome,
            descricao: 'Cadastro',
            data: appTodayIso(),
            formaPagamento: data.formaPagamento,
            plano: adicional.plano,
            servidor: adicional.servidor,
            telas: adicional.telas,
            creditos: consumoAdicional,
            custo: custoAdicional,
            valorVenda: adicional.valor,
          },
          conn,
        );
        await conn.execute(
          'UPDATE clientes SET valor_pago = :valor, custo_pagamento = :custo WHERE id = :id AND user_id = :userId',
          {
            id: novo.insertId,
            userId,
            valor: Number(data.valorPago || 0) + adicional.valor,
            custo: Number(data.custoPagamento || 0) + custoAdicional,
          },
        );
      }
      // Consome os créditos (nº de telas) do saldo do servidor escolhido.
      if (registrarPagamento && consumo > 0 && data.servidor) {
        if (adicional)
          await debitarCreditos(conn, userId, data.servidor, consumo);
        else
          await conn.execute(
            'UPDATE servidores SET creditos = creditos - :consumido WHERE user_id = :userId AND nome = :servidor',
            { consumido: consumo, userId, servidor: data.servidor },
          );
      }
      // Registra o cadastro com pagamento na aba Transações.
      if (registrarPagamento) {
        await registrarTransacaoCliente(
          {
            userId,
            clienteId: Number(novo.insertId),
            clienteNome: data.nome,
            descricao: 'Cadastro',
            data: data.pagoEm
              ? String(data.pagoEm).slice(0, 10)
              : appTodayIso(),
            formaPagamento: data.formaPagamento,
            plano: data.plano,
            servidor: data.servidor,
            telas: data.telas,
            creditos: consumo,
            custo: data.custoPagamento || 0,
            valorVenda: data.valorPago || 0,
          },
          conn,
        );
      }
    });
    // Dispara o template escolhido pelo WhatsApp (se o switch "Enviar mensagem" estiver ligado).
    if (data.enviarBoasVindas) {
      const templateId = Number(body.template_boas_vindas);
      const sessao = await sessaoWhatsappPrincipal(userId);
      if (templateId && !sessao) {
        flash(
          'error',
          'Cliente criado, mas não enviei a mensagem de boas-vindas: cadastre um dispositivo em WhatsApp antes.',
        );
      } else if (templateId) {
        const tpl = await queryOne(
          'SELECT id, titulo, mensagem, media_tipo AS mediaTipo, media_path AS mediaPath FROM mensagens WHERE id = :mensagemId AND user_id = :userId LIMIT 1',
          { mensagemId: templateId, userId },
        );
        if (tpl) {
          const clienteCriado = {
            ...data,
            telefone: data.telefone,
            nome: data.nome,
          };
          // Não bloqueia o cadastro se o envio falhar, mas mostra o erro no flash
          // pra usuário não ficar achando que mandou quando não mandou.
          const send = await sendMessage(
            sessao,
            clienteCriado,
            tpl,
            undefined,
            await getPixConfig(userId),
          ).catch((error) => ({
            ok: false,
            error: error instanceof Error ? error.message : String(error),
          }));
          if (!send.ok)
            flash(
              'error',
              `Cliente criado, mas não enviei a mensagem de boas-vindas: ${send.error || 'erro desconhecido'}.`,
            );
        } else {
          flash(
            'error',
            'Cliente criado, mas o template de boas-vindas selecionado não foi encontrado.',
          );
        }
      }
    }
    flash('success', 'Cliente criado.');
    return null;
  };
}
