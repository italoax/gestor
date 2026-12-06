import { open } from 'node:fs/promises';
import path from 'node:path';
import { MAX_APK_BYTES } from '../../../../../shared/apkDownloads.ts';

export class ApkError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export function apkFileName(original: string) {
  const name = path.posix.basename(path.win32.basename(original))
    .replace(/[^\p{L}\p{N} ._()-]/gu, '_').slice(0, 180);
  if (!/\.apk$/i.test(name)) throw new ApkError('Selecione um arquivo .apk.');
  return name;
}

// Confere a estrutura ZIP e a presença do manifesto Android sem extrair ou
// executar o conteúdo. Lê apenas o cabeçalho e o diretório do pacote.
export async function validateApk(filePath: string) {
  const file = await open(filePath, 'r');
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size < 22 || stat.size > MAX_APK_BYTES)
      throw new ApkError('O APK deve ter até 100 MB.');
    const header = Buffer.alloc(4);
    await file.read(header, 0, 4, 0);
    if (header.readUInt32LE(0) !== 0x04034b50) throw new ApkError('O arquivo não é um APK válido.');
    const tail = Buffer.alloc(Math.min(stat.size, 65557));
    await file.read(tail, 0, tail.length, stat.size - tail.length);
    let eocd = -1;
    for (let offset = tail.length - 22; offset >= 0; offset--)
      if (tail.readUInt32LE(offset) === 0x06054b50 && offset + 22 + tail.readUInt16LE(offset + 20) === tail.length) {
        eocd = offset;
        break;
      }
    if (eocd < 0) throw new ApkError('O pacote APK está incompleto ou inválido.');
    const entries = tail.readUInt16LE(eocd + 10);
    const length = tail.readUInt32LE(eocd + 12);
    const start = tail.readUInt32LE(eocd + 16);
    if (tail.readUInt16LE(eocd + 4) || tail.readUInt16LE(eocd + 6) ||
        tail.readUInt16LE(eocd + 8) !== entries || entries === 0xffff ||
        !entries || length > 8 * 1024 * 1024 ||
        start + length > stat.size - tail.length + eocd)
      throw new ApkError('A estrutura do APK não é compatível.');
    const directory = Buffer.alloc(length);
    const read = await file.read(directory, 0, length, start);
    if (read.bytesRead !== length) throw new ApkError('O pacote APK está incompleto.');
    let offset = 0;
    let manifest = false;
    for (let index = 0; index < entries; index++) {
      if (offset + 46 > length || directory.readUInt32LE(offset) !== 0x02014b50)
        throw new ApkError('O diretório do APK está inválido.');
      const nameLength = directory.readUInt16LE(offset + 28);
      const end = offset + 46 + nameLength + directory.readUInt16LE(offset + 30) + directory.readUInt16LE(offset + 32);
      if (end > length) throw new ApkError('O diretório do APK está incompleto.');
      if (directory.toString('utf8', offset + 46, offset + 46 + nameLength) === 'AndroidManifest.xml') manifest = true;
      offset = end;
    }
    if (!manifest || offset !== length) throw new ApkError('O arquivo não contém um manifesto Android válido.');
  } finally { await file.close(); }
}
