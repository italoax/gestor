import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createAssetVersions } from '../../apps/api/src/core/web/assetVersions.ts';
import { execFileSync } from 'node:child_process';
import { hostingEntrySource } from '../deploy/hosting-entry.mts';
import { verifyPublicAssets } from '../check/check-public-assets.mts';
import { finish, step, warn } from './buildLog.mts';

const started = Date.now();
// Compatibilidade com hospedagens ainda configuradas para dist/server.js.
const dist = new URL('../../dist/', import.meta.url);
let assetVersion = '';
let nextSummary = '';

// Compila o Next com a saída guardada: no sucesso mostra só o resumo (a tabela
// de rotas ocupa a tela toda); se falhar, mostra tudo o que o Next escreveu.
function buildNext() {
  let output = '';
  try {
    output = execFileSync(
      process.execPath,
      ['node_modules/next/dist/bin/next', 'build', 'apps/web', '--webpack'],
      {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        maxBuffer: 64 * 1024 * 1024,
      },
    );
  } catch (error: any) {
    process.stdout.write(String(error.stdout || ''));
    process.stderr.write(String(error.stderr || ''));
    throw error;
  }
  const lines = output.split(/\r?\n/);
  for (const line of lines)
    if (line.includes('⚠')) warn(line.replace(/^\s*⚠\s*/, 'Next: '));
  const routes = lines.filter((line) => /^[┌├└]\s/.test(line)).length;
  const compiled = output.match(/Compiled successfully in ([\d.]+m?s)/)?.[1];
  const summary = `${routes} páginas compiladas${compiled ? ` em ${compiled}` : ''}`;
  console.log(`Next.js: ${summary}`);
  return summary;
}

await step(1, 5, 'Preparando e verificando tipos', async () => {
  await import('./prepare-next.mts');
  await import('../check/check-types.mts');
});
await step(2, 5, 'CSS, service worker e novidades', () =>
  import('./build-assets.mts'),
);
await step(3, 5, 'Backend', () => import('./build-backend.mts'));
await step(4, 5, 'Next.js', () => {
  verifyPublicAssets({ includeNext: false });
  mkdirSync(dist, { recursive: true });
  const assets = createAssetVersions(
    fileURLToPath(new URL('../../public/', import.meta.url)),
    { minifyStyles: true },
  );
  writeFileSync(
    new URL('assets-manifest.json', dist),
    JSON.stringify(assets.versions, null, 2) + '\n',
  );
  writeFileSync(new URL('sw.js', dist), assets.workerSource);
  assetVersion = assets.cacheName;
  console.log('Versões dos assets: ' + assetVersion);
  // A hospedagem pode servir arquivos públicos antes do Node. Uma nova versão
  // precisa de novas URLs também nas páginas e nos controladores do Next.
  process.env.NEXT_PUBLIC_ASSET_VERSION = assetVersion;
  nextSummary = buildNext();
});
await step(5, 5, 'Finalizando', () => {
  verifyPublicAssets();
  // Rastreamento e diagnósticos servem só para depurar o próprio build do Next.
  for (const file of ['trace', 'trace-build', 'diagnostics'])
    rmSync(new URL(`../../apps/web/.next/${file}`, import.meta.url), {
      recursive: true,
      force: true,
    });
  writeFileSync(new URL('server.js', dist), hostingEntrySource());
  console.log('Entrada da hospedagem criada: dist/server.js');
});

finish(started, [
  `Páginas:  ${nextSummary}`,
  `Assets:   ${assetVersion}`,
  'Entrada:  dist/server.js',
]);
