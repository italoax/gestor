// DB_SSL implícito quando DB_TRANSPORT=tls
// (apps/api/src/core/security/databaseTls.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { databaseConnection } from '../apps/api/src/core/security/databaseTls.ts';

test('DB_TRANSPORT=tls dispensa DB_SSL', () => {
  const connection = databaseConnection({
    NODE_ENV: 'production',
    DB_TRANSPORT: 'tls',
    DB_HOST: 'banco.exemplo.com',
  });
  assert.equal(connection.ssl?.verifyIdentity, true);
});

test('DB_SSL=false explícito continua barrado em produção', () => {
  assert.throws(() =>
    databaseConnection({
      NODE_ENV: 'production',
      DB_TRANSPORT: 'tls',
      DB_SSL: 'false',
      DB_HOST: 'banco.exemplo.com',
    }),
  );
});
