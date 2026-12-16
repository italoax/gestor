// Cupons de desconto: o cliente digita o código na página de pagamento (link
// de renovação ou área do cliente) e o PIX sai com o desconto. O uso conta
// pelos pagamentos aprovados; não há contador separado para dessincronizar.
import { execute, queryOne, queryRows } from '../../core/db/mysql.ts';
import { requireAuth } from '../../core/middleware/auth.ts';
import { sendPage } from '../../core/web/pageResponse.ts';
import { appTodayIso } from '../../../../../shared/dates.ts';
import { normalizeDateInput } from '../../../../../shared/format.ts';
import { ensureGrowthSchema } from './growthSchema.ts';
import {
  CupomError,
  codigoCupomValido,
  createCouponApplier,
  descreverCupom,
  normalizarCodigoCupom,
} from './cupomRules.ts';

export * from './cupomRules.ts';

// Aplicador com o banco real, usado pela página de pagamento.
export const aplicarCupom = createCouponApplier({ queryOne, today: appTodayIso });

// Campos do formulário do painel. Lança CupomError com o que está errado.
export function lerFormularioCupom(body: Record<string, unknown>) {
  const codigo = normalizarCodigoCupom(body.codigo);
  if (!codigoCupomValido(codigo))
    throw new CupomError(
      'Use de 3 a 30 letras, números, hífen ou sublinhado no código do cupom.',
    );
  const tipo = body.tipo === 'valor' ? 'valor' : 'percentual';
  const valorTexto = String(body.valor ?? '').trim().replace(',', '.');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(valorTexto))
    throw new CupomError('Informe o desconto com até duas casas decimais.');
  const valor = Number(valorTexto);
  if (valor <= 0)
    throw new CupomError('Informe o desconto: um número maior que zero.');
  if (tipo === 'percentual' && valor > 90)
    throw new CupomError('O desconto percentual vai até 90%.');
  const validadeTexto = String(body.validade ?? '').trim();
  const validade = validadeTexto ? normalizeDateInput(validadeTexto) : null;
  if (validadeTexto && !validade)
    throw new CupomError('Data de validade inválida. Use dd/mm/aaaa.');
  const limiteTexto = String(body.limite_usos ?? '').trim();
  const limiteUsos = limiteTexto ? Number(limiteTexto) : null;
  if (limiteUsos !== null && (!Number.isSafeInteger(limiteUsos) || limiteUsos < 1 || limiteUsos > 100000))
    throw new CupomError('O limite de usos deve ser um número inteiro maior que zero.');
  return {
    codigo,
    tipo,
    valor: Math.round(valor * 100) / 100,
    validade,
    limiteUsos,
    usoUnicoCliente: body.uso_unico_cliente === '0' ? 0 : 1,
  };
}

export async function listarCupons(userId: number, rows = queryRows) {
  const cupons = await rows(
    `SELECT c.id, c.codigo, c.tipo, c.valor, c.validade, c.limite_usos AS limiteUsos,
            c.uso_unico_cliente AS usoUnicoCliente, c.ativo, c.created_at AS criadoEm,
            COUNT(p.id) AS usos, COALESCE(SUM(p.valor_original - p.valor), 0) AS descontoTotal,
            COALESCE(SUM(p.valor), 0) AS receita
       FROM cupons c
       LEFT JOIN pagamentos p ON p.cupom_id = c.id AND p.user_id = c.user_id AND p.status = 'approved'
      WHERE c.user_id = :userId
      GROUP BY c.id ORDER BY c.ativo DESC, c.created_at DESC, c.id DESC`,
    { userId },
  );
  const hoje = appTodayIso();
  return cupons.map((cupom) => {
    const validade = cupom.validade ? String(cupom.validade).slice(0, 10) : '';
    const usos = Number(cupom.usos || 0);
    const limite = cupom.limiteUsos === null ? null : Number(cupom.limiteUsos);
    return {
      id: Number(cupom.id),
      codigo: String(cupom.codigo),
      tipo: cupom.tipo === 'valor' ? 'valor' : 'percentual',
      valor: Number(cupom.valor),
      descricao: descreverCupom({ tipo: String(cupom.tipo), valor: cupom.valor }),
      validade,
      limiteUsos: limite,
      usoUnicoCliente: Boolean(Number(cupom.usoUnicoCliente)),
      ativo: Boolean(Number(cupom.ativo)),
      situacao: !Number(cupom.ativo)
        ? 'Pausado'
        : validade && validade < hoje
          ? 'Expirado'
          : limite !== null && usos >= limite
            ? 'Esgotado'
            : 'Ativo',
      usos,
      descontoTotal: Number(cupom.descontoTotal || 0),
      receita: Number(cupom.receita || 0),
    };
  });
}

// GET /cupons e as ações do painel. Cada rota exige login: elas são
// instaladas antes do bloqueio geral de páginas internas.
export function installCouponRoutes(app) {
  const back = (res) => res.redirect(303, '/cupons');
  app.get('/cupons', requireAuth, async (req, res, next) => {
    try {
      await ensureGrowthSchema();
      sendPage(res, 'pages/cupons', {
        title: 'Cupons',
        subtitle: 'Descontos que o cliente usa no link de renovação',
        cupons: await listarCupons(Number(req.session.user.id)),
      });
    } catch (error) {
      next(error);
    }
  });
  app.post('/cupons', requireAuth, async (req, res, next) => {
    const userId = Number(req.session.user.id);
    const action = String(req.body?.action || '');
    const id = Number(req.body?.id);
    try {
      await ensureGrowthSchema();
      if (action === 'salvar') {
        const cupom = lerFormularioCupom(req.body || {});
        const params = { ...cupom, userId, id };
        if (Number.isSafeInteger(id) && id > 0) {
          const result = await execute(
            `UPDATE cupons SET codigo = :codigo, tipo = :tipo, valor = :valor, validade = :validade,
                    limite_usos = :limiteUsos, uso_unico_cliente = :usoUnicoCliente
              WHERE id = :id AND user_id = :userId`,
            params,
          );
          req.flash(
            result.affectedRows ? 'success' : 'error',
            result.affectedRows ? `Cupom ${cupom.codigo} atualizado.` : 'Cupom não encontrado.',
          );
        } else {
          await execute(
            `INSERT INTO cupons (user_id, codigo, tipo, valor, validade, limite_usos, uso_unico_cliente)
             VALUES (:userId, :codigo, :tipo, :valor, :validade, :limiteUsos, :usoUnicoCliente)`,
            params,
          );
          req.flash('success', `Cupom ${cupom.codigo} criado. Divulgue o código para os clientes usarem no link de renovação.`);
        }
        return back(res);
      }
      if (!Number.isSafeInteger(id) || id <= 0) {
        req.flash('error', 'Cupom não encontrado.');
        return back(res);
      }
      if (action === 'alternar') {
        await execute(
          'UPDATE cupons SET ativo = 1 - ativo WHERE id = :id AND user_id = :userId',
          { id, userId },
        );
        req.flash('success', 'Situação do cupom atualizada.');
        return back(res);
      }
      if (action === 'apagar') {
        // Cupom já usado fica para o histórico dos relatórios: só é pausado.
        const usado = await queryOne(
          'SELECT id FROM pagamentos WHERE user_id = :userId AND cupom_id = :id LIMIT 1',
          { id, userId },
        );
        if (usado) {
          await execute('UPDATE cupons SET ativo = 0 WHERE id = :id AND user_id = :userId', { id, userId });
          req.flash('success', 'O cupom já foi usado, então foi pausado em vez de apagado.');
        } else {
          await execute('DELETE FROM cupons WHERE id = :id AND user_id = :userId', { id, userId });
          req.flash('success', 'Cupom apagado.');
        }
        return back(res);
      }
      req.flash('error', 'Ação inválida.');
      back(res);
    } catch (error) {
      if (error instanceof CupomError) {
        req.flash('error', error.message);
        return back(res);
      }
      if ((error as any)?.code === 'ER_DUP_ENTRY') {
        req.flash('error', 'Já existe um cupom com este código.');
        return back(res);
      }
      next(error);
    }
  });
}
