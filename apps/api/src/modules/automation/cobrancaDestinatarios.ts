export function regraPorVencimento(regra) {
  return !['todos', 'apos cadastro'].includes(
    String(regra.tipo).toLowerCase().trim(),
  );
}

// Dias entre o envio e o vencimento da conta (0 = vence no dia, -2 = venceu
// há 2 dias). null quando a regra não depende do vencimento.
export function diasDoVencimentoDaRegra(regra): number | null {
  const tipo = String(regra.tipo).toLowerCase().trim();
  if (tipo === 'fim do teste') return 0;
  if (!regraPorVencimento(regra)) return null;
  if (regraEmMinutos(regra)) return 0;
  const dias = Math.abs(Number(regra.periodo) || 0);
  return tipo === 'vence hoje'
    ? 0
    : tipo === 'vencidos'
      ? -dias
      : tipo === 'vencimento'
        ? dias
        : Number(regra.periodo) || 0;
}

export function consultaReservaTesteAnterior(regra, cliente) {
  return {
    sql: `SELECT id FROM cobrancas_envios WHERE cobranca_id = :ruleId
      AND cliente_id = :clientId AND acesso_chave = 'principal'
      AND status IN ('enviado', 'pendente', 'incerto')
      AND data_envio BETWEEN DATE(DATE_SUB(TIMESTAMP(:endDate, :endHour), INTERVAL :minutes MINUTE))
        AND :endDate LIMIT 1`,
    params: {
      ruleId: regra.id,
      clientId: cliente.id,
      endDate: cliente.vencimento,
      endHour: cliente.horaVencimento,
      minutes: Math.abs(Number(regra.periodo) || 0),
    },
  };
}
// Cada linha representa um acesso; id e telefone continuam sendo os do cadastro.
// A consulta compartilhada mantém a prévia, a contagem e o agendador com os mesmos filtros.
export function regraEmMinutos(regra) {
  return (
    String(regra.tipo).toLowerCase().trim() === 'fim do teste' ||
    (String(regra.tipoPeriodo ?? regra.tipo_periodo ?? '').toLowerCase() ===
      'minutos' &&
      ['apos cadastro', 'vencimento', 'vencidos'].includes(
        String(regra.tipo).toLowerCase().trim(),
      ))
  );
}
export function consultaDestinatariosCobranca(
  userId,
  regra,
  today,
  reference = new Date(),
) {
  const json = (campo) =>
    `JSON_UNQUOTE(JSON_EXTRACT(plano_adicional, '$.${campo}')) COLLATE utf8mb4_unicode_ci`;
  const fonte = `(SELECT id, user_id, nome, telefone, vencimento, valor, plano, servidor, user, senha,
      pagamento_token AS pagamentoToken, pagamento_curto AS pagamentoCurto, status, arquivado, created_at, hora_vencimento AS horaVencimento,
      'principal' AS acessoChave, plano_adicional IS NOT NULL AS temMultiplosAcessos
    FROM clientes WHERE user_id = :userId
    UNION ALL
    SELECT id, user_id, nome, telefone, CAST(${json('vencimento')} AS DATE),
      CAST(${json('valor')} AS DECIMAL(12,2)), ${json('plano')}, ${json('servidor')}, ${json('user')}, ${json('senha')},
      pagamento_token, pagamento_curto, status, arquivado, created_at, hora_vencimento, ${json('id')}, 1
    FROM clientes WHERE user_id = :userId AND plano_adicional IS NOT NULL) acessos`;
  const tipo = String(regra.tipo).toLowerCase().trim();
  const trial = tipo === 'fim do teste';
  const params: Record<string, unknown> = { userId, today };
  const conditions: { sql: string; reason: string; dateBased?: boolean }[] = [
    { sql: trial ? "status = 'Teste'" : "status = 'Ativo'", reason: trial ? 'Cliente fora do período de teste' : 'Cliente fora da base ativa' },
  ];
  if (trial) conditions.push({ sql: "acessoChave = 'principal'", reason: 'Acesso adicional fora do teste' });
  const campanha = lerCampanha(regra.campanhaConfig);
  if (campanha) {
    const ids = campanha.clientesIds.map((id, index) => {
      params['campanhaCliente' + index] = id;
      return ':campanhaCliente' + index;
    });
    conditions.push({
      sql: `id IN (${ids.join(',')})`,
      reason: 'Fora da seleção deste envio',
    });
  }
  const arquivados = String(regra.filtroArquivados || '')
    .toLowerCase()
    .trim();
  if (arquivados === 'arquivado')
    conditions.push({ sql: 'arquivado = 1', reason: 'Cliente não arquivado' });
  else if (arquivados !== 'todos')
    conditions.push({ sql: 'arquivado = 0', reason: 'Cliente arquivado' });
  if (regraEmMinutos(regra)) {
    const expiration =
      "TIMESTAMP(vencimento, COALESCE(NULLIF(horaVencimento, ''), '23:59:00'))";
    const scheduled =
      tipo === 'apos cadastro'
        ? "DATE_ADD(CONVERT_TZ(created_at, '+00:00', '-03:00'), INTERVAL :periodoMinutos MINUTE)"
        : `${tipo === 'vencidos' ? 'DATE_ADD' : 'DATE_SUB'}(${expiration}, INTERVAL :periodoMinutos MINUTE)`;
    params.periodoMinutos = Math.abs(Number(regra.periodo) || 0);
    params.agora =
      appTodayIso(reference) === today
        ? appNowSql(reference)
        : `${today} 23:59:59`;
    // Testes permanecem elegíveis até o término, inclusive ao virar o dia.
    // As demais regras recuperam os ticks atrasados do mesmo dia.
    conditions.push({
      sql: trial
        ? `${scheduled} <= :agora AND ${expiration} > :agora`
        : `DATE(${scheduled}) = :today AND ${scheduled} <= :agora`,
      reason: 'Fora do horário da regra',
      dateBased: true,
    });
  } else if (tipo === 'apos cadastro') {
    conditions.push({
      sql: "DATEDIFF(:today, DATE(CONVERT_TZ(created_at, '+00:00', '-03:00'))) = :periodoCadastro",
      reason: 'Cadastro fora do período da regra',
      dateBased: true,
    });
    params.periodoCadastro = Math.abs(Number(regra.periodo) || 0);
  } else if (regraPorVencimento(regra)) {
    conditions.push({
      sql: 'DATEDIFF(vencimento, :today) = :periodoAlvo',
      reason: 'Vencimento fora do período da regra',
      dateBased: true,
    });
    params.periodoAlvo = diasDoVencimentoDaRegra(regra) ?? 0;
  }
  if (regra.filtroServidor) {
    conditions.push({
      sql: 'servidor = :filtroServidor',
      reason: 'Servidor diferente do filtro',
    });
    params.filtroServidor = regra.filtroServidor;
  }
  if (regra.filtroPlano) {
    conditions.push({
      sql: 'plano = :filtroPlano',
      reason: 'Plano diferente do filtro',
    });
    params.filtroPlano = regra.filtroPlano;
  }
  const where = ['user_id = :userId', ...conditions.map(({ sql }) => sql)].join(
    ' AND ',
  );
  return {
    from: `FROM ${fonte} WHERE ${where}`,
    params,
    source: fonte,
    conditions,
  };
}
// Campanhas gerais e de boas-vindas continuam enviando uma mensagem por cadastro.
export function selecionarDestinatarios(rows, regra) {
  if (regraPorVencimento(regra)) return rows;
  const ids = new Set();
  return rows.filter((row) =>
    ids.has(row.id) ? false : (ids.add(row.id), true),
  );
}
export function agruparAvisosCobranca(rows, regra) {
  const grupos = new Map();
  for (const row of selecionarDestinatarios(rows, regra)) {
    const data =
      row.vencimento instanceof Date
        ? row.vencimento.toISOString().slice(0, 10)
        : String(row.vencimento || '').slice(0, 10);
    const chave = `${row.id}/${regraPorVencimento(regra) ? data : ''}`;
    const grupo = grupos.get(chave) || [];
    grupo.push(row);
    grupos.set(chave, grupo);
  }
  return [...grupos.values()].map((acessos) => ({
    ...contextoAvisoCobranca(acessos),
    acessosCobranca: acessos,
  }));
}
export function contextoAvisoCobranca(acessos) {
  if (acessos.length === 1) return { ...acessos[0] };
  return {
    ...acessos[0],
    servidor: servidoresContas(acessos),
    plano: [...new Set(acessos.map((a) => a.plano).filter(Boolean))].join(
      ' + ',
    ),
    valor:
      acessos.reduce(
        (total, a) => total + Math.round(Number(a.valor || 0) * 100),
        0,
      ) / 100,
    // Mensagem com as duas contas: sem usuário nem senha de nenhuma delas.
    user: '',
    senha: null,
  };
}
export function mensagemCobrancaPorAcesso(template, cliente) {
  if ((cliente.acessosCobranca?.length || 0) > 0) {
    const money = (valor) => formatMoney(valor);
    const acessos = cliente.acessosCobranca;
    const mesmoServidor =
      acessos.length === 2 && acessos[0].servidor === acessos[1].servidor;
    const nomes = nomesContas(acessos, (a) => a.acessoChave === 'principal');
    const resumo =
      (acessos.length < 2
        ? 'O servidor abaixo vence em {vencimento}:\n'
        : mesmoServidor
          ? 'As duas contas abaixo vencem em {vencimento}:\n'
          : 'Os dois servidores abaixo vencem em {vencimento}:\n') +
      acessos
        .map((a, i) => `${nomes[i]} — ${money(Number(a.valor || 0))}`)
        .join('\n') +
      `\nTotal: ${money(Number(contextoAvisoCobranca(cliente.acessosCobranca).valor))}`;
    if (/\{\s*resumo_acessos\s*\}/i.test(template))
      return template.replace(/\{\s*resumo_acessos\s*\}/gi, resumo);
    return template;
  }
  return template;
}
import { lerCampanha } from './campanhas.ts';
import { appNowSql, appTodayIso } from '../../../../../shared/dates.ts';
import { formatMoney } from '../../../../../shared/format.ts';
import {
  nomesContas,
  servidoresContas,
} from '../../../../../shared/clients/renewal.ts';
