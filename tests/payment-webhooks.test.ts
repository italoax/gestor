import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac, generateKeyPairSync, sign } from 'node:crypto';
import { authenticateWebhook } from '../apps/api/src/modules/payments/paymentWebhooks.ts';

const secret = 'segredo-de-teste';

function mercadoPago({ id = '123456', requestId = 'req-1', ts = '1767225600', key = secret } = {}) {
  const v1 = createHmac('sha256', key)
    .update(`id:${id};request-id:${requestId};ts:${ts};`)
    .digest('hex');
  return {
    body: { data: { id } },
    request: {
      headers: { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': requestId },
      query: { 'data.id': id },
    },
  };
}
const mpConfig = { mode: 'hmac-sha256' as const, secret };

test('Mercado Pago: aceita assinatura correta', () => {
  const { body, request } = mercadoPago();
  assert.equal(authenticateWebhook('mercadopago', body, request, mpConfig), true);
});

test('Mercado Pago: recusa segredo errado', () => {
  const { body, request } = mercadoPago({ key: 'outro-segredo' });
  assert.equal(authenticateWebhook('mercadopago', body, request, mpConfig), false);
});

test('Mercado Pago: recusa corpo com outro pagamento', () => {
  const { request } = mercadoPago();
  // Assinatura válida para 123456, mas o corpo fala de outro pagamento.
  assert.equal(authenticateWebhook('mercadopago', { data: { id: '999' } }, request, mpConfig), false);
});

test('Mercado Pago: aplica a janela de tempo quando configurada', () => {
  const { body, request } = mercadoPago({ ts: '1767225600' });
  const config = { ...mpConfig, timestampToleranceMs: 5 * 60 * 1000 };
  const enviado = 1767225600 * 1000;
  assert.equal(authenticateWebhook('mercadopago', body, request, config, enviado + 60_000), true);
  assert.equal(authenticateWebhook('mercadopago', body, request, config, enviado + 10 * 60_000), false);
});

test('Asaas: compara o token de acesso', () => {
  const config = { mode: 'token' as const, secret };
  assert.equal(authenticateWebhook('asaas', {}, { headers: { 'asaas-access-token': secret } }, config), true);
  assert.equal(authenticateWebhook('asaas', {}, { headers: { 'asaas-access-token': 'errado' } }, config), false);
  assert.equal(authenticateWebhook('asaas', {}, { headers: {} }, config), false);
});

test('PagBank legado: confere o hash do corpo bruto', () => {
  const raw = Buffer.from('{"charges":[]}');
  const digest = createHash('sha256').update(`${secret}-`).update(raw).digest('hex');
  const config = { mode: 'legacy-sha256' as const, secret };
  assert.equal(authenticateWebhook('pagbank', {}, { rawBody: raw, headers: { 'x-authenticity-token': digest } }, config), true);
  const alterado = Buffer.from('{"charges":[1]}');
  assert.equal(authenticateWebhook('pagbank', {}, { rawBody: alterado, headers: { 'x-authenticity-token': digest } }, config), false);
});

test('OpenPix: confere a assinatura RSA do corpo', () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const raw = Buffer.from('{"charge":{"status":"COMPLETED"}}');
  const assinatura = sign('sha256', raw, privateKey).toString('base64');
  const config = { mode: 'rsa-sha256' as const, publicKey: publicKey.export({ type: 'spki', format: 'pem' }).toString() };
  assert.equal(authenticateWebhook('openpix', {}, { rawBody: raw, headers: { 'x-webhook-signature': assinatura } }, config), true);
  assert.equal(authenticateWebhook('openpix', {}, { rawBody: Buffer.from('{}'), headers: { 'x-webhook-signature': assinatura } }, config), false);
});

test('recusa provedor sem configuração ou sem contrato conhecido', () => {
  const { body, request } = mercadoPago();
  assert.equal(authenticateWebhook('mercadopago', body, request, undefined), false);
  assert.equal(authenticateWebhook('pagarme', body, request, mpConfig), false);
  // Modo de outro provedor não serve de atalho.
  assert.equal(authenticateWebhook('mercadopago', body, request, { mode: 'token', secret }), false);
});
