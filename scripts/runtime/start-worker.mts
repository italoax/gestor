import dotenv from 'dotenv';
import { projectRoot } from '../../shared/server/paths.ts';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const configuration = dotenv.config({
  quiet: true,
  path: process.env.GESTOR_ENV_FILE || '.env',
});
if (process.env.GESTOR_ENV_FILE && configuration.error)
  throw new Error(
    'Não foi possível carregar a configuração explícita do ambiente.',
  );
process.env.NODE_ENV = 'production';
await import(
  pathToFileURL(path.join(projectRoot, 'dist/runtime/apps/api/src/worker.js')).href
);
