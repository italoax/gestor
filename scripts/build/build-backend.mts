import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { projectRoot } from '../../shared/server/paths.ts';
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
  removeEmptyDirectories: true,
});
// A interface pertence ao build do Next. Fontes que ainda existem em apps/web
// podem ter deixado cópias antigas quando o backend também compilava React.
removed.push(
  ...pruneGenerated({
    sourceRoot: path.join(projectRoot, 'apps/web'),
    outputRoot: path.join(projectRoot, 'dist/runtime/apps/web'),
    extensions: {
      '.js': ['.ts', '.tsx'],
      '.js.map': ['.ts', '.tsx'],
    },
    entryPoints: [],
    removeEmptyDirectories: true,
  }).map((file) => path.join('apps/web', file)),
);
// O runtime utiliza o supervisor e a verificação de build, com seus auxiliares.
// As demais ferramentas executam os fontes .mts pelos comandos do package.json.
removed.push(
  ...pruneGenerated({
    sourceRoot: path.join(projectRoot, 'scripts'),
    outputRoot: path.join(projectRoot, 'dist/runtime/scripts'),
    extensions: {
      '.mjs': ['.mts'],
      '.mjs.map': ['.mts'],
    },
    entryPoints: [
      'runtime/run-stack.mts',
      'runtime/start-backend.mts',
      'runtime/start-worker.mts',
      'build/verify-build.mts',
      'build/build-styles.mts',
      'check/check-public-assets.mts',
      'lib/source-files.mts',
      'lib/prune-generated.mts',
    ].map((file) => path.join(projectRoot, 'scripts', file)),
    removeEmptyDirectories: true,
  }).map((file) => path.join('scripts', file)),
);
if (removed.length)
  console.log(
    `Backend: ${removed.length} arquivos gerados obsoletos removidos.`,
  );
console.log('Backend, serviços e scripts compilados em dist/runtime.');
