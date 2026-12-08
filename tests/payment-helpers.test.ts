import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cents } from '../apps/api/src/modules/payments/providers/pixSupport.ts';
import {
  caminhoPagamento,
  tokenPagamentoOriginal,
} from '../apps/api/src/modules/payments/linkPagamentoUrl.ts';
import { safeCheckoutUrl } from '../shared/paymentCheckout.ts';

test('cents converte reais em centavos sem erro de arredondamento', () => {
  assert.equal(cents(35), 3500);
  assert.equal(cents('19.90'), 1990);
  // 0.1 + 0.2 em ponto flutuante vale 0.30000000000000004.
  assert.equal(cents(0.1 + 0.2), 30);
  // Soma de mensalidades: 3 × 19,90 dá 59.699999… em ponto flutuante.
  assert.equal(cents(19.9 * 3), 5970);
});

test('cents recusa valores inválidos ou abaixo do mínimo', () => {
  for (const valor of [0, -5, 'abc', NaN, Infinity, null])
    assert.throws(() => cents(valor), /Valor inválido/);
  assert.throws(() => cents(4.99, 500), /Valor inválido/);
  assert.equal(cents(5, 500), 500);
});

test('o link de pagamento encurta o token e volta ao original', () => {
  const token = '0123456789abcdef0123456789abcdef';
  const caminho = caminhoPagamento(token);
  assert.match(caminho, /^\/p\/[A-Za-z0-9_-]{22}$/);
  assert.equal(tokenPagamentoOriginal(caminho.slice(3)), token);
});

test('tokens fora do formato curto passam sem mudança', () => {
  assert.equal(caminhoPagamento('abc'), '/p/abc');
  assert.equal(tokenPagamentoOriginal('abc'), 'abc');
});

test('safeCheckoutUrl só aceita o checkout da Stripe em https', () => {
  const ok = 'https://checkout.stripe.com/c/pay/cs_test_123';
  assert.equal(safeCheckoutUrl(ok), ok);
  for (const url of [
    'http://checkout.stripe.com/c/pay',
    'https://checkout.stripe.com.evil.com/c/pay',
    'https://evil.com/?checkout.stripe.com',
    'https://user:pass@checkout.stripe.com/c/pay',
    'https://checkout.stripe.com:8443/c/pay',
    'javascript:alert(1)',
    123,
    null,
  ])
    assert.equal(safeCheckoutUrl(url), null, String(url));
});
