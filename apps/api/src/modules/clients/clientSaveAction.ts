// Salvar cliente (criar ou editar): valida o formulário e grava a edição.
// O cadastro novo continua em clientCreateAction.ts.
import { protectIptvPassword } from '../../core/security/storedSecrets.ts';
import { createClientCreateAction } from './clientCreateAction.ts';
import type {
  ClientActionContext,
  ClientMutationDeps,
  ClientMutationHelpers,
} from './clientMutationContext.ts';

export function createClientSaveAction(deps: ClientMutationDeps, helpers: ClientMutationHelpers) {
  const {
    queryOne,
    withTransaction,
    boolField,
    normalizeDateInput,
    toNullableString,
    toNumber,
    CreditosError,
    lerPlanoAdicional,
    validarPlanoAdicional,
    recordClientActivity,
  } = deps;
  const { normalizePhoneInput } = helpers;
  const criarCliente = createClientCreateAction(deps, helpers);
  return async function salvarCliente(ctx: ClientActionContext) {
    const { userId, body, action, id, notices, flash, redirect } = ctx;
    const vencimento = normalizeDateInput(body.vencimento);
    if (String(body.senha ?? '').length > 190) {
      flash('modal-error', 'A senha IPTV deve ter no máximo 190 caracteres.');
      return redirect('/clientes');
    }
    const pagoEm = normalizeDateInput(body.pago_em);
    const data: Record<string, any> = {
      id,
      userId,
      nome: String(body.nome ?? '').trim(),
      user: String(body.user ?? '').trim(),
      telefone: normalizePhoneInput(body.telefone_prefixo, body.telefone),
      vencimento,
      plano: String(body.plano ?? '').trim(),
      valor: toNumber(body.valor),
      status: String(body.status ?? 'Ativo'),
      servidor: String(body.servidor ?? '').trim(),
      telas: toNumber(body.telas, 1),
      creditosGastos: toNumber(body.creditos_gastos),
      pagoEm: toNullableString(pagoEm),
      valorPago: toNumber(body.valor_pago),
      formaPagamento: toNullableString(body.forma_pagamento),
      custoPagamento: toNumber(body.custo_pagamento),
      observacaoPagamento: toNullableString(body.observacao_pagamento),
      // Campos novos (aba Dados/Plano do modelo)
      senha: protectIptvPassword(toNullableString(body.senha), userId),
      email: toNullableString(body.email),
      captacao: toNullableString(body.captacao),
      aniversario: toNullableString(body.aniversario),
      linkM3u: toNullableString(body.link_m3u),
      timeCliente: toNullableString(body.time_cliente),
      telefoneSecundario: toNullableString(body.telefone_secundario),
      observacoes: toNullableString(body.observacoes),
      dataInicio: toNullableString(body.data_inicio),
      horaVencimento: toNullableString(body.hora_vencimento),
      pontosFidelidade: toNumber(body.pontos_fidelidade),
      enviarBoasVindas: boolField(body.enviar_boas_vindas),
      dispositivo: toNullableString(body.dispositivo),
      aplicativo: toNullableString(body.aplicativo),
    };
    if (!['Ativo', 'Inativo', 'Teste'].includes(data.status))
      throw new CreditosError('Situação do cliente inválida.');
    // "Indicado por": outro cliente da mesma conta. Formulários que não enviam
    // o campo mantêm a indicação já salva.
    data.indicadoPorInformado = body.indicado_por === undefined ? 0 : 1;
    data.indicadoPor = null;
    if (String(body.indicado_por ?? '').trim()) {
      const indicador = Number(body.indicado_por);
      const valido =
        Number.isSafeInteger(indicador) &&
        indicador > 0 &&
        indicador !== Number(id) &&
        (await queryOne(
          'SELECT id FROM clientes WHERE id = :indicador AND user_id = :userId LIMIT 1',
          { indicador, userId },
        ));
      if (!valido)
        throw new CreditosError('Escolha em "Indicado por" um cliente da sua lista.');
      data.indicadoPor = indicador;
    }
    const trial = data.status === 'Teste';
    if (trial) {
      const hour = String(data.horaVencimento || '');
      const end = new Date(`${vencimento}T${hour.length === 5 ? hour + ':00' : hour}-03:00`);
      if (!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(hour) || !Number.isFinite(end.getTime()))
        throw new CreditosError('Informe a data e o horário de término do teste.');
      if (action !== 'update_cliente' && end.getTime() <= Date.now())
        throw new CreditosError('O término do teste deve ser no futuro.');
    }
    if (
      !data.nome ||
      !data.telefone ||
      !data.vencimento ||
      !data.plano ||
      !data.servidor
    ) {
      flash(
        'error',
        'Preencha nome, WhatsApp, vencimento, plano e servidor.',
      );
      return redirect('/clientes');
    }
    if (String(body.pago_em ?? '').trim() && !pagoEm) {
      flash('error', 'Data de pagamento inválida. Use dd/mm/aaaa.');
      return redirect('/clientes');
    }
    if (
      body.planos_form === '1' &&
      (!String(body.valor ?? '').trim() ||
        !Number.isFinite(data.valor) ||
        (trial ? data.valor < 0 : data.valor <= 0) ||
        !String(body.telas ?? '').trim() ||
        !Number.isSafeInteger(data.telas) ||
        data.telas < 1)
    )
      throw new CreditosError(
        'Informe um valor positivo e pelo menos uma tela para o primeiro servidor.',
      );
    if (body.planos_form === '1' && !data.aplicativo)
      throw new CreditosError(
        'Selecione o aplicativo do primeiro servidor na aba Apps.',
      );
    if (body.planos_form === '1' && !data.dispositivo)
      throw new CreditosError(
        'Selecione o dispositivo do primeiro servidor na aba Apps.',
      );
    const anterior =
      action === 'update_cliente'
        ? await queryOne(
            'SELECT plano_adicional FROM clientes WHERE id = :id AND user_id = :userId',
            { id, userId },
          )
        : null;
    if (action === 'update_cliente' && !anterior)
      throw new CreditosError('Cliente não encontrado.');
    const adicional =
      body.planos_form === '1'
        ? await validarPlanoAdicional(body, userId, anterior?.plano_adicional)
        : lerPlanoAdicional(anterior?.plano_adicional);
    const planoAdicional = adicional ? JSON.stringify(adicional) : null;
    if (action === 'update_cliente') {
      // Os campos de pagamento (pago_em, valor_pago, custo_pagamento, observacao_pagamento)
      // NÃO estão no formulário de edição — então só atualizamos se vierem no body, senão
      // ficaríamos zerando o histórico do cadastro/renovação anterior.
      // Pelo mesmo motivo `enviar_boas_vindas` ficou FORA deste UPDATE: é um flag de
      // cadastro (só lido ao criar, pra disparar o template) e sumiu do form de edição —
      // mantê-lo aqui zeraria a coluna do cliente a cada vez que ele fosse editado.
      await withTransaction(async (connection) => {
        await connection.execute(
          `UPDATE clientes SET nome = :nome, user = :user, telefone = :telefone, vencimento = :vencimento,
           plano = :plano, valor = :valor, status = :status, servidor = :servidor, telas = :telas,
           creditos_gastos = :creditosGastos,
           pago_em = COALESCE(:pagoEm, pago_em),
           valor_pago = COALESCE(:valorPagoOrNull, valor_pago),
           forma_pagamento = COALESCE(:formaPagamento, forma_pagamento),
           custo_pagamento = COALESCE(:custoPagamentoOrNull, custo_pagamento),
           observacao_pagamento = COALESCE(:observacaoPagamento, observacao_pagamento),
           senha = IF(:limparSenha = 1, NULL, COALESCE(:senha, senha)), email = COALESCE(:email, email), captacao = :captacao,
           telefone_secundario = :telefoneSecundario, observacoes = :observacoes, data_inicio = :dataInicio,
           hora_vencimento = :horaVencimento,
           pontos_fidelidade = COALESCE(:pontosFidelidadeOrNull, pontos_fidelidade),
           dispositivo = :dispositivo, aplicativo = :aplicativo,
           plano_adicional = :planoAdicional,
           indicado_por = IF(:indicadoPorInformado = 1, :indicadoPor, indicado_por)
        WHERE id = :id AND user_id = :userId`,
          {
            ...data,
            limparSenha: body.limpar_senha === '1' ? 1 : 0,
            planoAdicional,
            pontosFidelidadeOrNull:
              body.pontos_fidelidade === undefined
                ? null
                : data.pontosFidelidade,
            // toNumber() devolve 0 quando o campo não veio — converto para null aqui pra
            // que COALESCE preserve o valor antigo (em vez de sobrescrever com 0).
            valorPagoOrNull:
              body.valor_pago !== undefined && String(body.valor_pago).trim()
                ? data.valorPago
                : null,
            custoPagamentoOrNull:
              body.custo_pagamento !== undefined &&
              String(body.custo_pagamento).trim()
                ? data.custoPagamento
                : null,
          },
        );
        await recordClientActivity(
          {
            userId,
            clientId: id,
            type: 'cadastro',
            title: 'Cadastro atualizado',
            detail: 'Dados do cadastro revisados pelo responsável.',
          },
          connection,
        );
      });
      flash('success', 'Cliente atualizado.');
    } else {
      const encerrado = await criarCliente(ctx, { data, trial, adicional, planoAdicional });
      if (encerrado) return encerrado;
    }
    return { redirect: trial ? '/clientes-em-teste' : '/clientes', notices };
  };
}
