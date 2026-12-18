import { lstat, mkdir, open, readdir, rename, unlink, type FileHandle } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import multer from 'multer';
import type { Request, Response } from 'express';
import {
  MAX_CAMPAIGN_IMAGE_BYTES,
  MAX_CAMPAIGN_VIDEO_BYTES,
  campaignMediaKind,
  campaignMediaType,
  type CampaignMedia,
} from '../../../../../shared/campaignMedia.ts';
import { runtimeStorage } from '../../core/runtime/runtimeStorage.ts';
import { queryRows } from '../../core/db/mysql.ts';
import { lerCampanha } from './campanhas.ts';

export class CampaignMediaError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const INVALID_VIDEO = 'Vídeo inválido ou incompleto. Envie um arquivo MP4 ou MOV.';

async function readAt(file: FileHandle, position: number, length: number) {
  const buffer = Buffer.alloc(length);
  const { bytesRead } = await file.read(buffer, 0, length, position);
  return buffer.subarray(0, bytesRead);
}

// Percorre as caixas do MP4/MOV entre start e end até achar o tipo pedido.
async function findBox(file: FileHandle, type: string, start: number, end: number) {
  for (let position = start, count = 0; position + 8 <= end && count < 10000; count++) {
    const header = await readAt(file, position, 16);
    if (header.length < 8) return null;
    let size = header.readUInt32BE(0);
    let content = position + 8;
    if (size === 1) {
      if (header.length < 16) return null;
      size = Number(header.readBigUInt64BE(8));
      content = position + 16;
    } else if (size === 0) size = end - position;
    if (size < content - position || position + size > end) return null;
    if (header.toString('ascii', 4, 8) === type) return { start: content, end: position + size };
    position += size;
  }
  return null;
}

// Um vídeo cortado no meio do envio não tem as caixas completas.
async function isCompleteVideo(file: FileHandle, size: number) {
  for (const type of ['ftyp', 'moov', 'mdat'])
    if (!(await findBox(file, type, 0, size))) return false;
  return true;
}

// Confere o conteúdo, e não só o nome, e devolve a extensão em que será salvo.
async function inspect(filePath: string, size: number, kind: 'image' | 'video') {
  const file = await open(filePath, 'r');
  try {
    if (kind === 'video') {
      if (!(await isCompleteVideo(file, size))) throw new CampaignMediaError(INVALID_VIDEO);
      return 'mp4';
    }
    if (size > MAX_CAMPAIGN_IMAGE_BYTES)
      throw new CampaignMediaError('A imagem deve ter até 10 MB.');
    const header = await readAt(file, 0, 8);
    if (header.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
    if (header.equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
    throw new CampaignMediaError('Imagem inválida. Envie um arquivo JPG ou PNG.');
  } finally {
    await file.close();
  }
}

const ignoreMissing = (error): undefined => {
  if (error.code !== 'ENOENT') throw error;
};

export function createCampaignMediaStore({ directory, queryRows, now = Date.now }: {
  directory: () => string;
  queryRows: (sql: string, params?: any) => Promise<any[]>;
  now?: () => number;
}) {
  function userFolder(userId: number) {
    if (!Number.isSafeInteger(Number(userId)) || Number(userId) <= 0)
      throw new CampaignMediaError('Arquivo não encontrado.', 404);
    return path.join(directory(), String(Number(userId)));
  }
  function storedPath(userId: number, arquivo: string) {
    if (!campaignMediaType(arquivo)) throw new CampaignMediaError('Arquivo não encontrado.', 404);
    return path.join(userFolder(userId), arquivo);
  }
  async function stored(userId: number, arquivo: string) {
    const filePath = storedPath(userId, arquivo);
    const stat = await lstat(filePath).catch(ignoreMissing);
    if (!stat?.isFile()) throw new CampaignMediaError('O anexo não está mais disponível. Selecione o arquivo novamente.', 404);
    return { filePath, size: stat.size };
  }
  // Arquivos que algum envio ainda vai usar. Os concluídos não voltam a enviar.
  async function inUse(userId: number) {
    const rows = await queryRows(
      "SELECT campanha_config AS config FROM cobrancas WHERE user_id = :userId AND campanha_config IS NOT NULL AND status <> 'Concluído'",
      { userId },
    );
    const files = new Set<string>();
    for (const row of rows) {
      const arquivo = lerCampanha(row.config)?.midia?.arquivo;
      if (arquivo) files.add(arquivo);
    }
    return files;
  }
  const upload = multer({
    storage: multer.diskStorage({
      destination: (req, _file, done) => {
        const folder = userFolder((req as any).session.user.id);
        void mkdir(folder, { recursive: true, mode: 0o700 }).then(() => done(null, folder), (error) => done(error, ''));
      },
      filename: (_req, _file, done) => done(null, randomUUID() + '.upload'),
    }),
    limits: { fileSize: MAX_CAMPAIGN_VIDEO_BYTES, files: 1, fields: 0, parts: 1 },
    fileFilter: (_req, file, done) => campaignMediaKind(file.mimetype, file.originalname)
      ? done(null, true)
      : done(new CampaignMediaError('Envie uma imagem JPG ou PNG, ou um vídeo MP4 ou MOV.')),
  }).single('arquivo');

  return {
    async receive(userId: number, request: Request, response: Response): Promise<CampaignMedia> {
      try {
        await new Promise<void>((resolve, reject) => upload(request, response, (error) => error ? reject(error) : resolve()));
        const file = request.file;
        if (!file) throw new CampaignMediaError('Selecione uma imagem ou um vídeo.');
        const kind = campaignMediaKind(file.mimetype, file.originalname) as 'image' | 'video';
        const arquivo = `${randomUUID()}.${await inspect(file.path, file.size, kind)}`;
        await rename(file.path, storedPath(userId, arquivo));
        return { arquivo, nome: displayName(file.originalname), tamanho: file.size };
      } catch (error) {
        if (error instanceof multer.MulterError)
          throw new CampaignMediaError(error.code === 'LIMIT_FILE_SIZE'
            ? 'O WhatsApp aceita vídeos de até 64 MB.'
            : 'Envie um arquivo por vez.');
        throw error;
      } finally {
        if (request.file?.path) await unlink(request.file.path).catch(ignoreMissing);
      }
    },
    // Anexo informado no formulário: precisa existir na pasta desta conta.
    async resolve(userId: number, arquivo: string, nome: string): Promise<CampaignMedia> {
      const { size } = await stored(userId, arquivo);
      return { arquivo, nome: displayName(nome), tamanho: size };
    },
    async open(userId: number, arquivo: string) {
      const { filePath } = await stored(userId, arquivo);
      return { filePath, contentType: { jpg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4' }[arquivo.split('.')[1]]! };
    },
    async remove(userId: number, arquivo?: string) {
      if (!arquivo || (await inUse(userId)).has(arquivo)) return;
      await unlink(storedPath(userId, arquivo)).catch(ignoreMissing);
    },
    // Apaga anexos enviados e nunca salvos e os de envios já concluídos.
    async clean(userId: number) {
      const folder = userFolder(userId);
      const names = await readdir(folder).catch((error) => { ignoreMissing(error); return [] as string[]; });
      if (!names.length) return;
      const used = await inUse(userId);
      for (const name of names) {
        if (used.has(name)) continue;
        const filePath = path.join(folder, name);
        const stat = await lstat(filePath).catch(ignoreMissing);
        if (stat?.isFile() && now() - stat.mtimeMs > 24 * 60 * 60 * 1000)
          await unlink(filePath).catch(ignoreMissing);
      }
    },
  };
}

function displayName(value: string) {
  return String(value || '').replace(/[\u0000-\u001f\\/]/g, ' ').trim().slice(0, 120) || 'anexo';
}

export type CampaignMediaStore = ReturnType<typeof createCampaignMediaStore>;
export const campaignMediaStore = createCampaignMediaStore({
  queryRows,
  // Pasta oculta: o servidor de arquivos não a publica.
  directory: () => path.join(runtimeStorage().uploads, '.campaign-media'),
});
