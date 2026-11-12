export class CreditosError extends Error {}
export function consumoRenovacao(telas, periodos, creditosPorPeriodo = 1) {
  if (
    !Number.isSafeInteger(telas) ||
    telas < 1 ||
    !Number.isSafeInteger(periodos) ||
    periodos < 1
  ) {
    throw new CreditosError(
      'Informe telas e períodos inteiros, maiores que zero.',
    );
  }
  if (!Number.isFinite(creditosPorPeriodo) || creditosPorPeriodo <= 0) {
    throw new CreditosError('Consumo de créditos do plano inválido.');
  }
  // Cada tela consome os créditos do plano em cada período renovado.
  const consumo = Number((telas * periodos * creditosPorPeriodo).toFixed(2));
  if (!Number.isFinite(consumo) || consumo <= 0)
    throw new CreditosError('Consumo de créditos inválido.');
  return consumo;
}
export function lerPlanoAdicional(value) {
  if (!value) return null;
  const parsed = typeof value === 'string' ? JSON.parse(value) : value;
  if (!parsed || typeof parsed !== 'object') return parsed;
  const { idPainel: _legacyPanelId, ...plano } = parsed;
  return plano;
}
// O catálogo e os preços vêm do cadastro, nunca do valor enviado pelo navegador.
export async function escolhasRenovacao(cliente, buscarPlano) {
  const principal = await buscarPlano(cliente.plano);
  const adicional = lerPlanoAdicional(cliente.plano_adicional);
  if (!adicional)
    return [
      {
        selecao: 'principal',
        label: cliente.plano || 'Plano',
        opcoes: opcoesRenovacao(principal, Number(cliente.valor)),
        dados: principal || { periodo: 30, tipo: 'Dias', creditoGastos: 1 },
      },
    ];
  const segundo = await buscarPlano(adicional.plano);
  if (!principal || !segundo)
    throw new Error(
      'Um dos planos não está mais no catálogo. Atualize o cadastro do cliente.',
    );
  const itens = [
    {
      ...principal,
      chave: 'principal',
      plano: cliente.plano,
      servidor: cliente.servidor,
      valor: Number(cliente.valor),
      vencimento: String(cliente.vencimento).slice(0, 10),
      telas: Number(cliente.telas),
      user: cliente.user || '',
    },
    { ...segundo, ...adicional, chave: adicional.id },
  ];
  const grupo = (selecao, label, selecionados) => {
    const opcoesPorItem = selecionados.map((item) =>
      opcoesRenovacao(item, item.valor),
    );
    const limite = Math.min(...opcoesPorItem.map((opcoes) => opcoes.length));
    return {
      selecao,
      label,
      dados: { versao: 1, itens: selecionados },
      opcoes: Array.from({ length: limite }, (_, i) => ({
        periodos: i + 1,
        label:
          selecionados.length === 1
            ? opcoesPorItem[0][i].label
            : selecionados
                .map(
                  (item, j) => `${item.servidor}: ${opcoesPorItem[j][i].label}`,
                )
                .join(' + '),
        valor:
          opcoesPorItem.reduce(
            (total, opcoes) => total + Math.round(opcoes[i].valor * 100),
            0,
          ) / 100,
      })),
    };
  };
  return [
    grupo('ambos', 'Renovar os dois servidores', itens),
    grupo('principal', `${itens[0].servidor} — ${itens[0].plano}`, [itens[0]]),
    grupo('adicional', `${itens[1].servidor} — ${itens[1].plano}`, [itens[1]]),
  ];
}
export function novoVencimentoPlano(vencimento, hoje, plano, periodos) {
  const [ano, mes, dia] = (vencimento > hoje ? vencimento : hoje)
    .slice(0, 10)
    .split('-')
    .map(Number);
  const base = new Date(Date.UTC(ano, mes - 1, dia));
  const quantidade = plano.periodo * periodos;
  if (
    /^mes/.test(
      String(plano.tipo)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase(),
    )
  ) {
    base.setUTCDate(1);
    base.setUTCMonth(base.getUTCMonth() + quantidade);
    const ultimo = new Date(
      Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0),
    ).getUTCDate();
    base.setUTCDate(Math.min(dia, ultimo));
  } else base.setUTCDate(base.getUTCDate() + quantidade);
  return base.toISOString().slice(0, 10);
}
export function opcoesRenovacao(plano, valor) {
  const periodo = Math.max(1, Number(plano?.periodo) || 30);
  const emMeses = /^mes/.test(
    String(plano?.tipo || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase(),
  );
  const meses = emMeses ? periodo : periodo % 30 === 0 ? periodo / 30 : 0;
  const limite = meses ? Math.max(1, Math.floor(12 / meses)) : 12;
  return Array.from({ length: limite }, (_, i) => {
    const periodos = i + 1;
    const quantidade = (meses || periodo) * periodos;
    return {
      periodos,
      label: `${quantidade} ${meses ? (quantidade === 1 ? 'mês' : 'meses') : quantidade === 1 ? 'dia' : 'dias'}`,
      valor: (Math.round(Number(valor) * 100) * periodos) / 100,
    };
  });
}
