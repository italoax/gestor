import { execFileSync } from 'node:child_process';
import { readdirSync, rmdirSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { projectRoot } from '../../shared/server/paths.ts';

// tsconfig.build.json parte só dos pontos de entrada de produção; o tsc segue
// os imports e emite exatamente o que o runtime carrega.
const output = execFileSync(
  process.execPath,
  [
    'node_modules/typescript/bin/tsc',
    '-p',
    'tsconfig.build.json',
    '--listEmittedFiles',
  ],
  { cwd: projectRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
);
const emitted = new Set(
  output
    .split(/\r?\n/)
    .filter((line) => line.startsWith('TSFILE: '))
    .map((line) => path.resolve(line.slice('TSFILE: '.length))),
);
if (!emitted.size) throw new Error('O tsc não emitiu nenhum arquivo do backend.');

// Remove saídas de builds anteriores que este build não emitiu mais.
// Só toca em arquivos gerados; links simbólicos e outros arquivos ficam.
const runtimeRoot = path.join(projectRoot, 'dist/runtime');
const generated = /\.(?:[mc]?js)(?:\.map)?$/;
let removed = 0;
function prune(directory: string) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      prune(file);
      if (readdirSync(file).length === 0) rmdirSync(file);
    } else if (
      entry.isFile() &&
      generated.test(entry.name) &&
      !emitted.has(path.resolve(file))
    ) {
      unlinkSync(file);
      removed++;
    }
  }
}
prune(runtimeRoot);
if (removed)
  console.log(`Backend: ${removed} arquivos de builds anteriores removidos.`);
console.log(`Backend compilado em dist/runtime: ${emitted.size / 2} módulos.`);
