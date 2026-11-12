import assert from 'node:assert/strict';
import express from 'express';
import { mkdtemp, readdir, rm, writeFile, truncate } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createBackend } from '../../apps/api/src/create-backend.ts';
import { createApkLibrary } from '../../src/services/downloads/apkLibrary.ts';
import { validateApk, apkFileName } from '../../src/services/downloads/apkValidation.ts';
import { csrfMiddleware } from '../../src/middleware/csrf.ts';
import { installNativeRouteMiddleware } from '../../src/middleware/nativeRoutes.ts';
import { routeDestination } from '../../src/frontend/pageRoutes.ts';
import { MAX_APK_BYTES, isApkDownloadPath } from '../../src/shared/apkDownloads.ts';
import { proxyBackend } from '../../src/frontend/backendTransport.ts';
import { db } from '../../src/db/mysql.ts';

// Metadata fica em memória, arquivos em uma pasta temporária. Não grava no banco
// nem nas pastas de uploads reais do projeto.
const root = await mkdtemp(path.join(tmpdir(), 'gestor-apk-check-'));
const storage = path.join(root, '.apk-downloads');
const rows: any[] = [];
let nextId = 1;
let failInsert = false;
let collideNextToken = false;
const dependencies = {
  directory: () => storage,
  execute: async (sql, params?: any) => {
    if (sql.startsWith('CREATE TABLE')) return {};
    if (collideNextToken && /^(?:INSERT INTO|UPDATE) apk_downloads/.test(sql)) {
      collideNextToken = false;
      throw Object.assign(new Error('Simulated token collision'), { code: 'ER_DUP_ENTRY' });
    }
    if (sql.startsWith('INSERT INTO apk_downloads')) {
      if (failInsert) throw new Error('Simulated metadata failure');
      const id = nextId++;
      rows.push({ id, ...params, user_id: params.userId, storageKey: params.key, createdAt: new Date().toISOString() });
      return { insertId: id };
    }
    if (sql.startsWith('UPDATE apk_downloads SET token')) {
      const row = rows.find((row) => row.id === params.id && row.user_id === params.userId && row.token === params.previousToken);
      if (row) row.token = params.token;
      return { affectedRows: row ? 1 : 0 };
    }
    if (sql.startsWith('DELETE FROM apk_downloads')) {
      const index = rows.findIndex((row) => row.id === params.id && row.user_id === params.userId);
      if (index >= 0) rows.splice(index, 1);
      return { affectedRows: index >= 0 ? 1 : 0 };
    }
    throw new Error('Unexpected write in APK test');
  },
  queryRows: async (_sql, params) => rows.filter((row) => row.user_id === params.userId),
  queryOne: async (_sql, params) => rows.find((row) => params.token
    ? row.token === params.token : row.id === params.id && row.user_id === params.userId) || null,
};
const library = createApkLibrary(dependencies);
const csrf = 'a'.repeat(64);
const application = express();
application.use(express.json());
application.use((request: any, response, next) => {
  const user = Number(request.get('x-test-user'));
  request.session = { csrfToken: csrf, ...(user ? { user: { id: user, name: 'Test account' } } : {}) };
  request.flash = () => [];
  response.render = (() => response.json({ ok: false, error: 'CSRF rejected' })) as any;
  next();
});
application.use(csrfMiddleware);
installNativeRouteMiddleware(application);
const backend = await createBackend({
  application, apkLibrary: library,
  initialize: async () => {}, checkDatabase: async () => {}, startAutomations: () => {},
  stopAutomations: async () => {}, stopDevReload: () => {}, closeSessionStores: async () => {}, closeDatabase: async () => {},
}, false);
let frontend: Server | undefined;

// Pequeno ZIP estrutural, sem código executável, usado só como fixture de upload.
function apkFixture() {
  const name = Buffer.from('AndroidManifest.xml');
  const data = Buffer.from('<manifest package="test.fixture" />');
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  crc = (crc ^ 0xffffffff) >>> 0;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4);
  local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
  central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28);
  const ending = Buffer.alloc(22);
  ending.writeUInt32LE(0x06054b50); ending.writeUInt16LE(1, 8); ending.writeUInt16LE(1, 10);
  ending.writeUInt32LE(central.length + name.length, 12); ending.writeUInt32LE(local.length + name.length + data.length, 16);
  return Buffer.concat([local, name, data, central, name, ending]);
}

try {
  await backend.listen(0, '127.0.0.1');
  const backendOrigin = `http://127.0.0.1:${backend.getHttpServer().address().port}`;
  frontend = createServer((request, response) => proxyBackend(request, response, backendOrigin, undefined));
  await new Promise<void>((resolve, reject) => frontend.once('error', reject).listen(0, '127.0.0.1', () => resolve()));
  const origin = `http://127.0.0.1:${(frontend.address() as AddressInfo).port}`;
  const payload = apkFixture();
  const post = (bytes: Buffer, fileName = 'player.apk', user = 1, token = csrf) => {
    const body = new FormData();
    body.set('name', 'Player de teste'); body.set('version', '1.0');
    body.set('apk_file', new Blob([new Uint8Array(bytes)], { type: 'application/vnd.android.package-archive' }), fileName);
    return fetch(origin + '/api/avisos/apks', { method: 'POST', body,
      headers: { 'x-test-user': String(user), 'x-csrf-token': token, Accept: 'application/json' } });
  };

  assert.equal((await post(payload, 'player.apk', 0)).status, 401);
  assert.equal((await post(payload, 'player.apk', 1, 'invalid')).status, 403);
  assert.equal(rows.length, 0);
  console.log('OK: autenticação e CSRF exigidos antes do upload.');

  assert.equal((await post(Buffer.from('not an apk'))).status, 400);
  assert.equal((await post(payload, 'player.html')).status, 400);
  assert.deepEqual(await readdir(storage), []);
  failInsert = true;
  assert.equal((await post(payload)).status, 500);
  assert.deepEqual(await readdir(storage), []);
  failInsert = false;
  collideNextToken = true;
  const saved = await post(payload);
  assert.equal(saved.status, 201);
  const { file } = await saved.json() as any;
  assert.equal(file.name, 'Player de teste');
  assert.equal(file.size, payload.length);
  assert.match(file.downloadPath, /^\/a\/[1-9]\d{5}$/);
  assert(isApkDownloadPath(file.downloadPath));
  assert(isApkDownloadPath('/a/123456/'));
  for (const invalid of ['/a/1234567', '/a/abc123', '/a/12345x', '/a/123456/extra'])
    assert.equal(isApkDownloadPath(invalid), false);
  assert(!JSON.stringify(file).includes('storageKey'));
  assert.equal((await createApkLibrary(dependencies).list(1))[0].downloadPath, file.downloadPath);
  assert.equal((await library.list(2)).length, 0);
  console.log('OK: upload válido, rejeição de arquivos falsos, limpeza de temporários e link estável.');

  const download = await fetch(origin + file.downloadPath);
  assert.equal(download.status, 200);
  assert.match(download.headers.get('content-type') || '', /application\/vnd.android.package-archive/);
  assert.match(download.headers.get('content-disposition') || '', /attachment;.*player\.apk/);
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), payload);
  const partial = await fetch(origin + file.downloadPath, { headers: { Range: 'bytes=0-3' } });
  assert.equal(partial.status, 206);
  assert.deepEqual(Buffer.from(await partial.arrayBuffer()), payload.subarray(0, 4));
  const head = await fetch(origin + file.downloadPath, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(Number(head.headers.get('content-length')), payload.length);
  assert.equal(routeDestination(new URL(origin + file.downloadPath), 'GET', 'text/html'), 'backend');
  console.log('OK: proxy em streaming, download público sem login, conteúdo integral, nome APK, retomada por Range e HEAD.');

  const previousPath = file.downloadPath;
  const oldToken = 'f'.repeat(48);
  rows[0].token = oldToken;
  rows.push({ ...rows[0], id: 999, user_id: 2, token: 'e'.repeat(48) });
  const oldDownload = await fetch(origin + '/downloads/apk/' + oldToken);
  assert.equal(oldDownload.status, 200);
  await oldDownload.arrayBuffer();
  collideNextToken = true;
  const shortened = await library.list(1);
  file.downloadPath = shortened[0].downloadPath;
  assert.match(file.downloadPath, /^\/a\/[1-9]\d{5}$/);
  assert.equal(rows[1].token, 'e'.repeat(48));
  assert.equal((await fetch(origin + '/downloads/apk/' + oldToken)).status, 404);
  assert.equal((await fetch(origin + previousPath)).status, 404);
  const newDownload = await fetch(origin + file.downloadPath);
  assert.equal(newDownload.status, 200);
  assert.deepEqual(Buffer.from(await newDownload.arrayBuffer()), payload);
  assert.equal((await library.list(1))[0].downloadPath, file.downloadPath);
  rows.pop();
  const alphanumericToken = '4ze39w7w';
  rows[0].token = alphanumericToken;
  const alphanumericDownload = await fetch(origin + '/a/' + alphanumericToken);
  assert.equal(alphanumericDownload.status, 200);
  await alphanumericDownload.arrayBuffer();
  file.downloadPath = (await library.list(1))[0].downloadPath;
  assert.match(file.downloadPath, /^\/a\/[1-9]\d{5}$/);
  assert.equal((await fetch(origin + '/a/' + alphanumericToken)).status, 404);
  const numericDownload = await fetch(origin + file.downloadPath);
  assert.equal(numericDownload.status, 200);
  assert.deepEqual(Buffer.from(await numericDownload.arrayBuffer()), payload);
  assert.equal((await library.list(1))[0].downloadPath, file.downloadPath);
  console.log('OK: links de seis números, colisões recuperadas, códigos antigos revogados e migração restrita à conta.');

  const remove = (user: number) => fetch(`${origin}/api/avisos/apks/${file.id}/excluir`, {
    method: 'POST', headers: { 'x-test-user': String(user), 'x-csrf-token': csrf },
  });
  assert.equal((await remove(2)).status, 404);
  assert.equal((await library.list(1)).length, 1);
  assert.equal((await remove(1)).status, 200);
  assert.equal((await fetch(origin + file.downloadPath)).status, 404);
  assert.deepEqual(await readdir(storage), []);
  assert.equal(apkFileName('../../player.apk'), 'player.apk');
  await assert.rejects(library.download('../private'), /não encontrado/);
  const huge = path.join(root, 'oversize.apk');
  await writeFile(huge, ''); await truncate(huge, MAX_APK_BYTES + 1);
  await assert.rejects(validateApk(huge), /100 MB/);
  console.log('OK: exclusão restrita ao dono, revogação do link, nome sanitizado e limite de tamanho.');
} finally {
  if (frontend) await new Promise<void>((resolve) => frontend.close(() => resolve()));
  await backend.close();
  await db.end();
  const absoluteRoot = path.resolve(root);
  assert.equal(path.dirname(absoluteRoot).toLowerCase(), path.resolve(tmpdir()).toLowerCase());
  assert(path.basename(absoluteRoot).startsWith('gestor-apk-check-'));
  await rm(absoluteRoot, { recursive: true, force: true });
}
