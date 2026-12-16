import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanErrorPath,
  isSameOriginReport,
  normalizeErrorReport,
  redactErrorText,
} from '../apps/api/src/modules/monitoring/errorReportFormat.ts';
import { reportError, setErrorSink } from '../apps/api/src/core/lib/errorSink.ts';
import { createLogger } from '../apps/api/src/core/lib/logger.ts';

test('links de pagamento, tokens, e-mails e telefones não são gravados', () => {
  const texto = redactErrorText(
    'Falhou em https://site/p/AbCdEf12_-xy e /pagar/0123456789abcdef0123456789abcdef/criar ' +
      'para ana@email.com, +55 (11) 98888-7777, sessão 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
  );
  assert.equal(
    texto,
    'Falhou em https://site/p/… e /pagar/…/criar para [e-mail], [telefone], sessão …',
  );
});

test('do endereço fica só o caminho, sem filtros nem códigos', () => {
  assert.equal(cleanErrorPath('/clientes?busca=Ana&telefone=11999990000#x'), '/clientes');
  assert.equal(cleanErrorPath('https://ixstreaming.com.br/p/AbC123?pix=1'), '/p/…');
  assert.equal(cleanErrorPath(''), '');
});

test('o mesmo erro em builds diferentes cai na mesma linha', () => {
  const a = normalizeErrorReport({
    source: 'navegador',
    message: 'TypeError: x is undefined',
    stack: 'TypeError: x is undefined\n    at render (https://site/_next/static/chunks/app.js?v=1:10:20)',
  });
  const b = normalizeErrorReport({
    source: 'navegador',
    message: 'TypeError: x is undefined',
    stack: 'TypeError: x is undefined\n    at render (https://site/_next/static/chunks/app.js?v=2:11:5)',
  });
  const outro = normalizeErrorReport({ source: 'servidor', message: 'TypeError: x is undefined' });
  assert.equal(a.fingerprint, b.fingerprint);
  assert.notEqual(a.fingerprint, outro.fingerprint);
  assert.match(a.fingerprint, /^[a-f0-9]{40}$/);
});

test('corta textos longos, remove caracteres de controle e ignora relato vazio', () => {
  const r = normalizeErrorReport({
    source: 'qualquer' as any,
    message: 'a\u0000b ' + 'palavra '.repeat(120),
    userId: 'abc',
    userAgent: 'Mozilla/5.0',
  });
  assert.equal(r.source, 'navegador');
  assert.equal(r.message.length, 500);
  assert.ok(r.message.startsWith('a b'));
  assert.equal(r.userId, null);
  assert.equal(r.stack, null);
  assert.equal(normalizeErrorReport({ source: 'navegador', message: '   ' }), null);
  assert.equal(normalizeErrorReport({ source: 'servidor', message: 'x', userId: 7 }).userId, 7);
});

test('só aceita relatos vindos do próprio site', () => {
  const app = 'https://ixstreaming.com.br';
  assert.equal(isSameOriginReport({ secFetchSite: 'same-origin' }, app), true);
  assert.equal(isSameOriginReport({ secFetchSite: 'cross-site', origin: app }, app), false);
  assert.equal(isSameOriginReport({ origin: 'https://ixstreaming.com.br' }, app), true);
  assert.equal(isSameOriginReport({ origin: 'https://evil.com' }, app), false);
  assert.equal(isSameOriginReport({}, app), false);
});

test('erros do logger vão para o registro, sem dados de objetos comuns', async () => {
  const recebidos = [];
  setErrorSink(async (report) => {
    recebidos.push(report);
  });
  const original = console.error;
  console.error = () => {};
  try {
    const logger = createLogger('teste');
    logger.error('falhou ao enviar', Object.assign(new Error('senha=123'), { code: 'ECONNRESET' }));
    logger.error('cliente estranho', { nome: 'Ana', telefone: '11999990000' });
    logger.warn('só um aviso');
    await new Promise((resolve) => setImmediate(resolve));
  } finally {
    console.error = original;
    setErrorSink(undefined);
  }
  assert.deepEqual(recebidos, [
    { source: 'servidor', message: '[teste] falhou ao enviar', stack: '{"name":"Error","code":"ECONNRESET"}' },
    { source: 'servidor', message: '[teste] cliente estranho', stack: undefined },
  ]);
});

test('falha ao registrar não derruba quem relatou', async () => {
  const original = console.error;
  const linhas = [];
  console.error = (linha) => linhas.push(linha);
  try {
    setErrorSink(async () => {
      throw Object.assign(new Error('banco fora'), { code: 'ECONNREFUSED' });
    });
    assert.doesNotThrow(() => reportError({ source: 'servidor', message: 'x' }));
    await new Promise((resolve) => setImmediate(resolve));
  } finally {
    console.error = original;
    setErrorSink(undefined);
  }
  assert.deepEqual(linhas, ['{"event":"error_report.failed","name":"Error","code":"ECONNREFUSED"}']);
});

test('robôs de busca e ferramentas automáticas são reconhecidos', async () => {
  const { isBotUserAgent } = await import('../apps/api/src/modules/monitoring/errorReportFormat.ts');
  for (const ua of [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0; 360Spider',
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 (compatible; bingbot/2.0)',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/120.0 Safari/537.36',
    'curl/8.4.0',
  ]) assert.equal(isBotUserAgent(ua), true, ua);
  for (const ua of [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36',
    undefined,
  ]) assert.equal(isBotUserAgent(ua), false, String(ua));
});
