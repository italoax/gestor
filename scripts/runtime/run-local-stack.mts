import { spawn, type ChildProcess } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { parse } from 'dotenv';

const projectRoot = fileURLToPath(new URL('../..', import.meta.url));
const whatsappApiRoot = resolve(projectRoot, '..', 'whatsapp-api');
const whatsappApiPort = 3003;
const whatsappApiUrl = `http://127.0.0.1:${whatsappApiPort}`;

const [gestorEnv, whatsappApiEnv] = await Promise.all([
  readFile(resolve(projectRoot, '.env'), 'utf8').then(parse),
  readFile(resolve(whatsappApiRoot, '.env'), 'utf8').then(parse),
]);

const apiToken =
  process.env.WA_SESSION_API_TOKEN ||
  gestorEnv.WA_SESSION_API_TOKEN ||
  whatsappApiEnv.API_TOKEN ||
  whatsappApiEnv.WA_SESSION_API_TOKEN;

if (!apiToken) {
  throw new Error(
    'Configure WA_SESSION_API_TOKEN no .env do Gestor ou API_TOKEN no .env da whatsapp-api.',
  );
}

const children: ChildProcess[] = [];
let stopping = false;

function stopChildren() {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
}

process.once('SIGINT', stopChildren);
process.once('SIGTERM', stopChildren);

function start(
  command: string,
  args: string[],
  options: { cwd: string; env: NodeJS.ProcessEnv },
) {
  const child = spawn(command, args, { ...options, stdio: 'inherit' });
  children.push(child);
  return child;
}

function exited(child: ChildProcess) {
  return new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(
    (resolveExit) => {
      child.once('exit', (code, signal) => resolveExit({ code, signal }));
    },
  );
}

const api = start(
  process.execPath,
  ['--v8-pool-size=1', 'src/server.js'],
  {
    cwd: whatsappApiRoot,
    env: {
      ...process.env,
      API_TOKEN: apiToken,
      PORT: String(whatsappApiPort),
      NODE_ENV: 'development',
    },
  },
);
const apiExit = exited(api);

try {
  let ready = false;
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline && !stopping) {
    if (api.exitCode !== null) throw new Error('A API do WhatsApp encerrou antes de iniciar.');
    try {
      const response = await fetch(`${whatsappApiUrl}/health`, {
        signal: AbortSignal.timeout(1_500),
      });
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      // Aguarda a API terminar de iniciar.
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 500));
  }

  if (!ready && !stopping) throw new Error('A API local do WhatsApp não respondeu em 30 segundos.');
  if (stopping) {
    await apiExit;
    process.exitCode = 0;
  } else {
    console.log(`[Local] API do WhatsApp pronta em ${whatsappApiUrl}`);
    const gestor = start(
      process.execPath,
      ['--import', 'tsx', 'scripts/runtime/run-stack.mts', '--dev'],
      {
        cwd: projectRoot,
        env: {
          ...process.env,
          WA_SESSION_API_URL: whatsappApiUrl,
          WA_SESSION_API_TOKEN: apiToken,
        },
      },
    );
    const gestorExit = exited(gestor);

    const firstExit = await Promise.race([
      apiExit.then((result) => ({ name: 'API do WhatsApp', ...result })),
      gestorExit.then((result) => ({ name: 'Gestor', ...result })),
    ]);
    if (!stopping) {
      console.error(`[Local] ${firstExit.name} encerrou; parando os processos locais.`);
      stopChildren();
    }
    await Promise.all([apiExit, gestorExit]);
    process.exitCode = firstExit.code ?? (firstExit.signal ? 1 : 0);
  }
} catch (error) {
  stopChildren();
  await apiExit;
  throw error;
}
