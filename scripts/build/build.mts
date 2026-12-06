await import('./prepare-next.mts');
await import('../check/check-types.mts');
await import('./build-assets.mts');
await import('./build-backend.mts');
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createAssetVersions } from '../../apps/api/src/core/web/assetVersions.ts';
import { execFileSync } from 'node:child_process';
import { hostingEntrySource } from '../deploy/hosting-entry.mts';
import { verifyPublicAssets } from '../check/check-public-assets.mts';

verifyPublicAssets({ includeNext: false });

// Compatibilidade com hospedagens ainda configuradas para dist/server.js.
const output = new URL('../../dist/', import.meta.url);
mkdirSync(output, { recursive: true });
const assets = createAssetVersions(
  fileURLToPath(new URL('../../public/', import.meta.url)),
  { minifyStyles: true },
);
writeFileSync(
  new URL('assets-manifest.json', output),
  JSON.stringify(assets.versions, null, 2) + '\n',
);
writeFileSync(new URL('sw.js', output), assets.workerSource);
console.log('Versões automáticas dos assets geradas: ' + assets.cacheName);
// A hospedagem pode servir arquivos públicos antes do Node. Uma nova versão
// precisa de novas URLs também nas páginas e nos controladores do Next.
process.env.NEXT_PUBLIC_ASSET_VERSION = assets.cacheName;
execFileSync(
  process.execPath,
  ['node_modules/next/dist/bin/next', 'build', 'apps/web', '--webpack'],
  { stdio: 'inherit' },
);
verifyPublicAssets();
// Rastreamento e diagnósticos servem só para depurar o próprio build do Next.
for (const file of ['trace', 'trace-build', 'diagnostics'])
  rmSync(new URL(`../../apps/web/.next/${file}`, import.meta.url), {
    recursive: true,
    force: true,
  });
writeFileSync(new URL('server.js', output), hostingEntrySource());
console.log('Entrada de compatibilidade criada: dist/server.js');
