import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { projectRoot } from '../../src/config/paths.ts';
import { pruneGenerated } from '../lib/prune-generated.mts';
execFileSync(
  process.execPath,
  ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.json'],
  { stdio: 'inherit' },
);
const removed = pruneGenerated({
  sourceRoot: projectRoot,
  outputRoot: path.join(projectRoot, 'dist/runtime'),
  extensions: {
    '.js': ['.ts', '.tsx'],
    '.js.map': ['.ts', '.tsx'],
    '.mjs': ['.mts'],
    '.mjs.map': ['.mts'],
    '.cjs': ['.cts'],
    '.cjs.map': ['.cts'],
  },
});
if (removed.length)
  console.log(
    `Backend: ${removed.length} arquivos gerados sem origem removidos.`,
  );
console.log('Backend, serviços e scripts compilados em dist/runtime.');
