// Cálculos dos relatórios sobre linhas já lidas do banco. Sem acesso ao banco,
// para os testes cobrirem as contas sem MySQL.

const centavos = (value: unknown) => Math.round(Number(value || 0) * 100);
const reais = (value: number) => value / 100;

// "2026-12-16" → ["2026-01", …, "2026-12"] (do mais antigo ao atual).
export function ultimosMeses(hoje: string, quantidade: number) {
  const [ano, mes] = hoje.split('-').map(Number);
  return Array.from({ length: quantidade }, (_, index) => {
    const total = ano * 12 + (mes - 1) - (quantidade - 1 - index);
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
  });
}

export function primeiroDiaDoMes(mes: string) {
  return `${mes}-01`;
}

export function ultimoDiaDoMes(mes: string) {
  const [ano, numero] = mes.split('-').map(Number);
  const dia = new Date(Date.UTC(ano, numero, 0)).getUTCDate();
  return `${mes}-${String(dia).padStart(2, '0')}`;
}

export function mesValido(value: unknown, hoje: string) {
  const mes = String(value ?? '');
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) && mes <= hoje.slice(0, 7)
    ? mes
    : hoje.slice(0, 7);
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export function rotuloMes(mes: string) {
  const [ano, numero] = mes.split('-').map(Number);
  return `${MESES[numero - 1]}/${String(ano).slice(2)}`;
}

function diasEntre(de: string, ate: string) {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
}

// Resumo mês a mês dos últimos 12 meses, com zeros nos meses sem venda.
export function resumoMensal(
  hoje: string,
  vendas: any[],
  novos: any[],
  perdidos: any[],
) {
  const porMes = (rows: any[]) => new Map(rows.map((row) => [String(row.mes), row]));
  const vendasMes = porMes(vendas);
  const novosMes = porMes(novos);
  const perdidosMes = porMes(perdidos);
  return ultimosMeses(hoje, 12).map((mes) => {
    const venda = vendasMes.get(mes);
    const receita = centavos(venda?.receita);
    const lucro = centavos(venda?.lucro);
    const quantidade = Number(venda?.vendas || 0);
    return {
      mes,
      rotulo: rotuloMes(mes),
      vendas: quantidade,
      receita: reais(receita),
      custo: reais(centavos(venda?.custo)),
      lucro: reais(lucro),
      ticketMedio: quantidade ? reais(Math.round(receita / quantidade)) : 0,
      margem: receita > 0 ? Math.round((lucro / receita) * 100) : 0,
      clientesNovos: Number(novosMes.get(mes)?.total || 0),
      clientesPerdidos: Number(perdidosMes.get(mes)?.total || 0),
    };
  });
}

// Quanto deve entrar: atrasados dos últimos 30 dias e vencimentos dos
// próximos 30, em quatro faixas. Cada linha é uma conta (principal ou adicional).
export function previsaoDeCaixa(hoje: string, contas: any[]) {
  const faixas = [
    { rotulo: 'Próximos 7 dias', de: 0, ate: 6 },
    { rotulo: '8 a 14 dias', de: 7, ate: 13 },
    { rotulo: '15 a 21 dias', de: 14, ate: 20 },
    { rotulo: '22 a 30 dias', de: 21, ate: 30 },
  ].map((faixa) => ({ ...faixa, contas: 0, centavos: 0 }));
  const atraso = { contas: 0, centavos: 0 };
  const proximos = [];
  for (const conta of contas) {
    const vencimento = String(conta.vencimento || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(vencimento)) continue;
    const dias = diasEntre(hoje, vencimento);
    const valor = centavos(conta.valor);
    if (dias < 0 && dias >= -30) {
      atraso.contas++;
      atraso.centavos += valor;
      continue;
    }
    const faixa = faixas.find((item) => dias >= item.de && dias <= item.ate);
    if (!faixa) continue;
    faixa.contas++;
    faixa.centavos += valor;
    if (dias <= 6)
      proximos.push({
        clienteId: Number(conta.id),
        nome: String(conta.nome || ''),
        servidor: String(conta.servidor || ''),
        vencimento,
        valor: reais(valor),
        dias,
      });
  }
  const total = faixas.reduce((soma, faixa) => soma + faixa.centavos, 0);
  return {
    total: reais(total),
    contas: faixas.reduce((soma, faixa) => soma + faixa.contas, 0),
    faixas: faixas.map(({ rotulo, contas: quantidade, centavos: valor }) => ({
      rotulo,
      contas: quantidade,
      valor: reais(valor),
    })),
    atraso: { contas: atraso.contas, valor: reais(atraso.centavos) },
    proximos: proximos
      .sort((a, b) => a.dias - b.dias || a.nome.localeCompare(b.nome, 'pt-BR'))
      .slice(0, 30),
  };
}

// Clientes vencidos agrupados pelo tempo sem renovar.
export function vencidosPorFaixa(hoje: string, clientes: any[]) {
  const faixas = [
    { rotulo: '1 a 7 dias', de: 1, ate: 7 },
    { rotulo: '8 a 15 dias', de: 8, ate: 15 },
    { rotulo: '16 a 30 dias', de: 16, ate: 30 },
    { rotulo: '31 a 60 dias', de: 31, ate: 60 },
  ].map((faixa) => ({ ...faixa, clientes: 0, centavos: 0 }));
  for (const cliente of clientes) {
    const dias = diasEntre(String(cliente.vencimento).slice(0, 10), hoje);
    const faixa = faixas.find((item) => dias >= item.de && dias <= item.ate);
    if (!faixa) continue;
    faixa.clientes++;
    faixa.centavos += centavos(cliente.valor);
  }
  return faixas.map(({ rotulo, clientes: quantidade, centavos: valor }) => ({
    rotulo,
    clientes: quantidade,
    valor: reais(valor),
  }));
}

// Testes por mês de criação e quantos viraram clientes pagantes.
export function conversaoDeTestes(hoje: string, testes: any[]) {
  const meses = ultimosMeses(hoje, 6);
  const porMes = new Map(meses.map((mes) => [mes, { testes: 0, convertidos: 0 }]));
  for (const teste of testes) {
    const item = porMes.get(String(teste.criadoEm || '').slice(0, 7));
    if (!item) continue;
    item.testes++;
    if (Number(teste.convertido)) item.convertidos++;
  }
  const linhas = meses.map((mes) => {
    const { testes: total, convertidos } = porMes.get(mes)!;
    return {
      mes,
      rotulo: rotuloMes(mes),
      testes: total,
      convertidos,
      taxa: total ? Math.round((convertidos / total) * 100) : 0,
    };
  });
  const total = linhas.reduce((soma, linha) => soma + linha.testes, 0);
  const convertidos = linhas.reduce((soma, linha) => soma + linha.convertidos, 0);
  return {
    meses: linhas,
    total,
    convertidos,
    taxa: total ? Math.round((convertidos / total) * 100) : 0,
  };
}

// CSV para Excel em português: separador ";", vírgula decimal e BOM. Textos
// que começam com =, +, - ou @ ganham um apóstrofo para não virarem fórmula.
export function transacoesCsv(rows: any[]) {
  const texto = (value: unknown) => {
    let valor = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(valor)) valor = `'${valor}`;
    return /[";\n\r]/.test(valor) ? `"${valor.replace(/"/g, '""')}"` : valor;
  };
  const numero = (value: unknown) => (Number(value || 0)).toFixed(2).replace('.', ',');
  const data = (value: unknown) => {
    const match = String(value ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
  };
  const linhas = [
    ['Data', 'Cliente', 'Descrição', 'Plano', 'Servidor', 'Telas', 'Créditos', 'Forma de pagamento', 'Valor', 'Custo', 'Lucro'].join(';'),
    ...rows.map((row) =>
      [
        data(row.data),
        texto(row.clienteNome),
        texto(row.descricao),
        texto(row.plano),
        texto(row.servidor),
        String(Number(row.telas || 0)),
        numero(row.creditos),
        texto(row.formaPagamento),
        numero(row.valorVenda),
        numero(row.custo),
        numero(row.lucro),
      ].join(';'),
    ),
  ];
  return '﻿' + linhas.join('\r\n') + '\r\n';
}
