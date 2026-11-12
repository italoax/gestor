import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { sourceFiles } from '../lib/source-files.mts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const files = ['src', 'public', 'scripts', 'apps/web'].flatMap((dir) =>
  sourceFiles(path.join(root, dir), (file) => /\.m?js$/.test(file), [
    '.next', 'node_modules', 'uploads',
  ]),
);
for (const file of files)
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
console.log(`Sintaxe verificada: ${files.length} arquivos JavaScript.`);
