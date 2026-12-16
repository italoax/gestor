// Como o gestor interpreta os códigos HTTP da API do WhatsApp (sendwpp): só os
// códigos que a API devolve ANTES de entregar a mensagem podem ser repetidos.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

const url = (path: string) => new URL(path, import.meta.url).href;
mock.module(url('../apps/api/src/core/config/env.ts'), {
  namedExports: {
    env: {
      appUrl: 'https://gestor.example',
      whatsapp: {
        sessionApiUrl: 'https://wa.example',
        sessionApiToken: 'token',
        sessionNameDefault: 'default',
        sessionSendTextPath: '/api/messages/send',
        defaultCountry: '55',
      },
    },
  },
});
mock.module(url('../apps/api/src/core/db/mysql.ts'), {
  namedExports: { queryRows: async () => [], queryOne: async () => null, execute: async () => ({}) },
});
mock.module(url('../apps/api/src/modules/whatsapp/messageDeliveryStatus.ts'), {
  namedExports: { registerWhatsappMessageDelivery: async () => {} },
});

const { enviarTexto } = await import('../apps/api/src/modules/whatsapp/whatsapp.ts');

function answer(status: number, body: string, contentType = 'application/json') {
  mock.method(globalThis, 'fetch', async () =>
    new Response(body, { status, headers: { 'Content-Type': contentType } }),
  );
}
const json = (error: string) => JSON.stringify({ ok: false, error });

test('codes the API returns before sending are safe to retry', async () => {
  for (const [status, error] of [
    [400, 'Número inválido: 123'],
    [409, 'Os contatos do WhatsApp ainda não foram sincronizados.'],
    [413, 'Mídia excede o limite.'],
    [422, 'Número sem WhatsApp: 11999998888'],
    [429, 'Fila de envio cheia.'],
    [502, 'Falha ao baixar mídia: HTTP 404'],
    [503, 'WhatsApp não conectado. Gere o QR Code, leia no celular e tente novamente.'],
  ] as const) {
    answer(status, json(error));
    const result = await enviarTexto('default', '11999998888', 'oi', 'token');
    assert.equal(result.ok, false, String(status));
    assert.equal(result.retrySafe, true, String(status));
    assert.equal(result.pending, false, String(status));
  }
});

test('proxy errors and unexpected 500s are never treated as safe to retry', async () => {
  answer(503, '<html>Service Unavailable</html>', 'text/html');
  assert.equal((await enviarTexto('default', '11999998888', 'oi', 'token')).retrySafe, false);
  answer(502, '<html>Bad Gateway</html>', 'text/html');
  assert.equal((await enviarTexto('default', '11999998888', 'oi', 'token')).retrySafe, false);
  answer(500, json('socket exploded'));
  assert.equal((await enviarTexto('default', '11999998888', 'oi', 'token')).retrySafe, false);
});

test('older API versions answering 500 for a disconnected session still retry', async () => {
  answer(500, json('WhatsApp não conectado. Gere o QR Code, leia no celular e tente novamente.'));
  assert.equal((await enviarTexto('default', '11999998888', 'oi', 'token')).retrySafe, true);
});
