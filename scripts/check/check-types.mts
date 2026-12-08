import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { projectRoot } from '../../shared/server/paths.ts';
import { pruneGenerated } from '../lib/prune-generated.mts';

// Atualize o contrato das rotas antes do tsc, inclusive em um checkout limpo.
// A saída de sucesso ("Generating route types...") fica oculta; numa falha
// ela é mostrada inteira.
try {
  execFileSync(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'typegen', 'apps/web'],
    { cwd: projectRoot, stdio: ['ignore', 'pipe', 'inherit'] },
  );
} catch (error: any) {
  process.stdout.write(String(error.stdout || ''));
  throw error;
}
// Builds anteriores também podem ter criado um arquivo por página. O typegen
// atualiza o índice, mas não remove essas saídas quando uma página é excluída.
for (const output of ['.next/types/app', '.next/dev/types/app']) {
  pruneGenerated({
    sourceRoot: path.join(projectRoot, 'apps/web/app'),
    outputRoot: path.join(projectRoot, 'apps/web', output),
    extensions: { '.ts': ['.ts', '.tsx', '.js', '.jsx'] },
  });
}

for (const config of [
  'tsconfig.json',
  'apps/web/tsconfig.json',
  'apps/web/pwa/tsconfig.worker.json',
]) {
  execFileSync(
    process.execPath,
    ['node_modules/typescript/bin/tsc', '--noEmit', '-p', config],
    {
      cwd: projectRoot,
      stdio: 'inherit',
    },
  );
}
console.log(
  'Tipos verificados: backend, serviços, frontend, scripts e navegador.',
);
