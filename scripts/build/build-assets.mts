import path from 'node:path';
import { build, context, type BuildOptions } from 'esbuild';
import { buildStyles } from './build-styles.mts';
import { projectRoot } from '../../shared/server/paths.ts';
import { writeReleaseNotes } from './release-notes.mts';
import { pruneGenerated } from '../lib/prune-generated.mts';

writeReleaseNotes();
const development =
  process.argv.includes('--dev') || process.argv.includes('--watch');
const styles = await buildStyles({ watch: process.argv.includes('--watch') });
const sourceRoot = path.join(projectRoot, 'apps/web/pwa');
// Somente o fallback offline e o worker rodam fora das páginas Next.js.
// Controles, efeitos e termos entram na compilação do próprio Next.
const entryPoints = [path.join(sourceRoot, 'offline.ts')];
const browserOptions: BuildOptions = {
  entryPoints,
  outbase: sourceRoot,
  outdir: path.join(projectRoot, 'public/assets/js'),
  target: 'es2020',
  platform: 'browser',
  bundle: true,
  format: 'iife',
  minify: !development,
  sourcemap: false,
  legalComments: 'none',
};
const workerOptions: BuildOptions = {
  entryPoints: [path.join(projectRoot, 'apps/web/pwa/sw.ts')],
  outfile: path.join(projectRoot, 'public/sw.js'),
  format: 'iife',
  target: 'es2020',
  platform: 'browser',
  bundle: false,
  minify: !development,
  sourcemap: false,
  legalComments: 'none',
};
if (process.argv.includes('--watch')) {
  const browser = await context(browserOptions);
  const worker = await context(workerOptions);
  await browser.watch();
  await worker.watch();
  const stop = async () => {
    await Promise.all([
      browser.dispose(),
      worker.dispose(),
      styles?.dispose(),
    ]);
  };
  process.once('SIGINT', () => void stop());
  process.once('SIGTERM', () => void stop());
} else {
  await build(browserOptions);
  await build(workerOptions);
}
pruneGenerated({
  sourceRoot,
  outputRoot: path.join(projectRoot, 'public/assets/js'),
  extensions: { '.js': ['.ts'] },
  entryPoints,
  preserve: ['vendor'],
});
if (process.env.GESTOR_COMPACT_LOGS !== 'true')
  console.log(
    'CSS, fallback offline e service worker preparados.',
  );
