import { mkdir, rename, unlink, lstat } from 'node:fs/promises';
import path from 'node:path';
import { randomInt, randomUUID } from 'node:crypto';
import multer from 'multer';
import type { Request, Response } from 'express';
import { APK_MIME_TYPE, MAX_APK_BYTES, apkDownloadPath, type ApkDownload } from '../../../../../shared/apkDownloads.ts';
import { ApkError, apkFileName, validateApk } from './apkValidation.ts';

export function createApkLibrary({ execute, queryRows, queryOne, directory }: {
  execute: (sql: string, params?: any) => Promise<any>;
  queryRows: (sql: string, params?: any) => Promise<any[]>;
  queryOne: (sql: string, params?: any) => Promise<any>;
  directory: () => string;
}) {
  let schema: Promise<unknown> | undefined;
  const ensureSchema = () => schema ??= execute(`CREATE TABLE IF NOT EXISTS apk_downloads (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    token CHAR(48) NOT NULL UNIQUE,
    storage_key CHAR(36) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL, version VARCHAR(60) NOT NULL DEFAULT '',
    original_name VARCHAR(190) NOT NULL, size_bytes BIGINT UNSIGNED NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX apk_owner (user_id, created_at)
  )`).catch((error) => { schema = undefined; throw error; });
  const columns = 'id, name, version, original_name AS fileName, size_bytes AS size, created_at AS createdAt, token';
  const model = (row): ApkDownload => ({
    id: Number(row.id), name: row.name, version: row.version,
    fileName: row.fileName, size: Number(row.size), createdAt: String(row.createdAt),
    downloadPath: apkDownloadPath(row.token),
  });
  async function withShortToken(write: (token: string) => Promise<any>) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const token = String(randomInt(100000, 1000000));
      try { return { token, result: await write(token) }; }
      catch (error) { if (error.code !== 'ER_DUP_ENTRY') throw error; }
    }
    throw new Error('Não foi possível gerar um link de download.');
  }
  async function folder() {
    const root = directory();
    await mkdir(root, { recursive: true, mode: 0o700 });
    const stat = await lstat(root);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Diretório de APKs inválido.');
    return root;
  }
  function storedPath(key: string) {
    if (!/^[a-f0-9-]{36}$/.test(key)) throw new Error('Identificador de arquivo inválido.');
    return path.join(directory(), key + '.apk');
  }
  const upload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, done) => { void folder().then((root) => done(null, root), (error) => done(error, '')); },
      filename: (_req, _file, done) => done(null, randomUUID() + '.upload'),
    }),
    limits: { fileSize: MAX_APK_BYTES, files: 1, fields: 2, parts: 3, fieldSize: 2048 },
    fileFilter: (_req, file, done) => {
      try { apkFileName(file.originalname); done(null, true); }
      catch (error) { done(error as Error); }
    },
  }).single('apk_file');

  // Recebe e valida o APK enviado; save grava no banco o arquivo já publicado.
  async function receive<T>(request: Request, response: Response, save: (file: {
    key: string; name: string; version: string; fileName: string; size: number;
  }) => Promise<T>) {
    let published: string | undefined;
    let saved = false;
    try {
      await new Promise<void>((resolve, reject) => upload(request, response, (error) => error ? reject(error) : resolve()));
      const file = request.file;
      if (!file) throw new ApkError('Selecione o APK que deseja hospedar.');
      const fileName = apkFileName(file.originalname);
      await validateApk(file.path);
      const name = String(request.body.name || '').trim() || fileName.replace(/\.apk$/i, '');
      const version = String(request.body.version || '').trim();
      if (name.length > 120 || version.length > 60) throw new ApkError('Use até 120 caracteres no nome e 60 na versão.');
      await ensureSchema();
      const key = randomUUID();
      published = storedPath(key);
      await rename(file.path, published);
      const result = await save({ key, name, version, fileName, size: file.size });
      saved = true;
      return result;
    } catch (error) {
      if (error instanceof multer.MulterError)
        throw new ApkError(error.code === 'LIMIT_FILE_SIZE' ? 'O APK deve ter até 100 MB.' : 'Envie um APK por vez, com nome e versão.');
      throw error;
    } finally {
      if (request.file?.path) await unlink(request.file.path).catch((error) => { if (error.code !== 'ENOENT') throw error; });
      if (published && !saved) await unlink(published).catch((error) => { if (error.code !== 'ENOENT') throw error; });
    }
  }

  return {
    async list(userId: number) {
      await ensureSchema();
      const rows = await queryRows(`SELECT ${columns} FROM apk_downloads WHERE user_id = :userId ORDER BY created_at DESC, id DESC`, { userId });
      const files = [];
      for (const row of rows) {
        if (/^\d{6}$/.test(row.token)) { files.push(model(row)); continue; }
        // Substitui os códigos antigos somente dos arquivos desta conta.
        // A condição no token mantém o resultado estável entre processos.
        const shortened = await withShortToken((token) => execute(
          'UPDATE apk_downloads SET token = :token WHERE id = :id AND user_id = :userId AND token = :previousToken',
          { token, id: row.id, userId, previousToken: row.token },
        ));
        if (shortened.result.affectedRows) files.push(model({ ...row, token: shortened.token }));
        else {
          const current = await queryOne('SELECT token FROM apk_downloads WHERE id = :id AND user_id = :userId', { id: row.id, userId });
          if (current) files.push(model({ ...row, token: current.token }));
        }
      }
      return files;
    },
    async upload(userId: number, request: Request, response: Response) {
      return receive(request, response, async (file) => {
        const { token, result } = await withShortToken((token) => execute(`INSERT INTO apk_downloads
          (user_id, token, storage_key, name, version, original_name, size_bytes)
          VALUES (:userId, :token, :key, :name, :version, :fileName, :size)`,
          { userId, token, ...file }));
        return model({ id: result.insertId, ...file, createdAt: new Date().toISOString(), token });
      });
    },
    // Troca o arquivo e mantém o mesmo link: quem já recebeu o link baixa a versão nova.
    async replace(userId: number, rawId: unknown, request: Request, response: Response) {
      const id = Number(rawId);
      if (!Number.isSafeInteger(id) || id < 1) throw new ApkError('APK não encontrado.', 404);
      await ensureSchema();
      const current = await queryOne(`SELECT ${columns}, storage_key AS storageKey FROM apk_downloads WHERE id = :id AND user_id = :userId`, { id, userId });
      if (!current) throw new ApkError('APK não encontrado.', 404);
      let replaced = false;
      const file = await receive(request, response, async (file) => {
        const name = String(request.body.name || '').trim() ? file.name : current.name;
        const version = String(request.body.version || '').trim() ? file.version : current.version;
        const result = await execute(`UPDATE apk_downloads SET storage_key = :key, name = :name, version = :version,
          original_name = :fileName, size_bytes = :size WHERE id = :id AND user_id = :userId AND storage_key = :previousKey`,
          { ...file, name, version, id, userId, previousKey: current.storageKey });
        if (!result.affectedRows) throw new ApkError('Este APK foi alterado ou removido. Atualize a página e tente novamente.', 409);
        replaced = true;
        return model({ ...current, ...file, name, version });
      });
      if (replaced) await unlink(storedPath(current.storageKey)).catch((error) => { if (error.code !== 'ENOENT') throw error; });
      return file;
    },
    async remove(userId: number, rawId: unknown) {
      const id = Number(rawId);
      if (!Number.isSafeInteger(id) || id < 1) throw new ApkError('APK não encontrado.', 404);
      await ensureSchema();
      const row = await queryOne('SELECT storage_key AS storageKey FROM apk_downloads WHERE id = :id AND user_id = :userId', { id, userId });
      if (!row) throw new ApkError('APK não encontrado.', 404);
      const filePath = storedPath(row.storageKey);
      await execute('DELETE FROM apk_downloads WHERE id = :id AND user_id = :userId', { id, userId });
      await unlink(filePath).catch((error) => { if (error.code !== 'ENOENT') throw error; });
    },
    async download(token: string) {
      if (!/^(?:\d{6}|[a-z0-9]{8}|[a-f0-9]{48})$/.test(token)) throw new ApkError('Download não encontrado.', 404);
      await ensureSchema();
      const row = await queryOne('SELECT storage_key AS storageKey, original_name AS fileName FROM apk_downloads WHERE token = :token LIMIT 1', { token });
      if (!row) throw new ApkError('Este download foi removido ou não está disponível.', 404);
      const filePath = storedPath(row.storageKey);
      const stat = await lstat(filePath).catch((error) => {
        if (error.code === 'ENOENT') throw new ApkError('Este arquivo não está disponível.', 404);
        throw error;
      });
      if (!stat.isFile() || stat.isSymbolicLink()) throw new ApkError('Este arquivo não está disponível.', 404);
      return { filePath, fileName: apkFileName(row.fileName), contentType: APK_MIME_TYPE };
    },
  };
}

export type ApkLibrary = ReturnType<typeof createApkLibrary>;
