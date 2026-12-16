// Regras do cupom sem acesso ao banco: o fluxo de pagamento usa estas funções
// e recebe a consulta por injeção, para continuar testável sem MySQL.
import { formatMoney } from '../../../../../shared/format.ts';

export class CupomError extends Error {}

// Menor valor que um PIX com cupom pode ter.
export const VALOR_MINIMO_CENTAVOS = 100;

export function normalizarCodigoCupom(value: unknown) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function codigoCupomValido(codigo: string) {
  return /^[A-Z0-9_-]{3,30}$/.test(codigo);
}

// Desconto em centavos para um valor em centavos. Percentual arredonda para o
// centavo mais próximo; valor fixo nunca passa do total.
export function descontoEmCentavos(
  cupom: { tipo: string; valor: unknown },
  totalCentavos: number,
) {
  const valor = Number(cupom.valor);
  if (!Number.isFinite(valor) || valor <= 0 || totalCentavos <= 0) return 0;
  const desconto =
    cupom.tipo === 'percentual'
      ? Math.round((totalCentavos * Math.min(valor, 100)) / 100)
      : Math.round(valor * 100);
  return Math.min(desconto, totalCentavos);
}

export function descreverCupom(cupom: { tipo: string; valor: unknown }) {
  const valor = Number(cupom.valor);
  return cupom.tipo === 'percentual'
    ? `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% de desconto`
    : `${formatMoney(valor)} de desconto`;
}

// Confere o cupom para um cliente e devolve o valor com desconto. Lança
// CupomError com uma mensagem que pode ir direto para o cliente.
export function createCouponApplier({
  queryOne: one,
  today,
}: {
  queryOne: (sql: string, params?: Record<string, unknown>) => Promise<any>;
  today: () => string;
}) {
  return async function aplicarCupom({
    userId,
    clienteId,
    codigo: codigoInformado,
    valor,
  }: {
    userId: number;
    clienteId: number;
    codigo: unknown;
    valor: number;
  }) {
    const codigo = normalizarCodigoCupom(codigoInformado);
    if (!codigoCupomValido(codigo))
      throw new CupomError('Cupom inválido. Confira o código e tente de novo.');
    const cupom = await one(
      `SELECT id, codigo, tipo, valor, validade, limite_usos AS limiteUsos,
              uso_unico_cliente AS usoUnicoCliente, ativo
         FROM cupons WHERE user_id = :userId AND codigo = :codigo LIMIT 1`,
      { userId, codigo },
    );
    if (!cupom || !Number(cupom.ativo))
      throw new CupomError('Cupom inválido. Confira o código e tente de novo.');
    if (cupom.validade && String(cupom.validade).slice(0, 10) < today())
      throw new CupomError('Este cupom expirou.');
    if (cupom.limiteUsos !== null && cupom.limiteUsos !== undefined) {
      const usados = await one(
        "SELECT COUNT(*) AS total FROM pagamentos WHERE user_id = :userId AND cupom_id = :id AND status = 'approved'",
        { userId, id: cupom.id },
      );
      if (Number(usados?.total || 0) >= Number(cupom.limiteUsos))
        throw new CupomError('Este cupom já atingiu o limite de usos.');
    }
    if (Number(cupom.usoUnicoCliente)) {
      const jaUsou = await one(
        "SELECT id FROM pagamentos WHERE user_id = :userId AND cupom_id = :id AND cliente_id = :clienteId AND status = 'approved' LIMIT 1",
        { userId, id: cupom.id, clienteId },
      );
      if (jaUsou) throw new CupomError('Você já usou este cupom.');
    }
    const totalCentavos = Math.round(Number(valor) * 100);
    const desconto = descontoEmCentavos(cupom, totalCentavos);
    const finalCentavos = totalCentavos - desconto;
    if (desconto <= 0)
      throw new CupomError('Este cupom não dá desconto neste valor.');
    if (finalCentavos < VALOR_MINIMO_CENTAVOS)
      throw new CupomError(
        `Com este cupom o PIX ficaria abaixo de ${formatMoney(VALOR_MINIMO_CENTAVOS / 100)}. Fale com o responsável.`,
      );
    return {
      cupomId: Number(cupom.id),
      codigo: String(cupom.codigo),
      valorOriginal: totalCentavos / 100,
      desconto: desconto / 100,
      valorFinal: finalCentavos / 100,
    };
  };
}
