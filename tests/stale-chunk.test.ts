import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isStaleChunkError } from '../apps/web/lib/browser/errorReporter.ts';

test('reconhece arquivo de versão antiga que não carregou', () => {
  const chunk = Object.assign(new Error('Loading chunk 8974 failed. (error: https://site/_next/static/chunks/app/page-9a7f.js)'), { name: 'ChunkLoadError' });
  assert.equal(isStaleChunkError(chunk), true);
  assert.equal(isStaleChunkError(new Error('Loading CSS chunk 12 failed.')), true);
  assert.equal(isStaleChunkError(new TypeError('Failed to fetch dynamically imported module: https://site/x.js')), true);
  assert.equal(isStaleChunkError(new TypeError('Importing a module script failed.')), true);
});

test('outros erros não fazem a página recarregar', () => {
  assert.equal(isStaleChunkError(new TypeError("Cannot read properties of undefined (reading 'id')")), false);
  assert.equal(isStaleChunkError(null), false);
  assert.equal(isStaleChunkError('Erro qualquer'), false);
});
