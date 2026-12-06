import { env } from '../../core/config/env.ts';
import { projectRoot } from '../../../../../shared/server/paths.ts';
import { resolveStoragePaths } from '../../core/config/storagePaths.ts';
import {
  automationsActiveInProduction,
  automationsEnabled,
} from '../../core/security/automationPolicy.ts';
import { createLogger } from '../../core/lib/logger.ts';
import {
  createSchedulerHeartbeat,
  readSchedulerHealth,
  schedulerHealthDirectory,
} from './schedulerHealth.ts';

const logger = createLogger('monitor-agendador');
const directory = () =>
  schedulerHealthDirectory(resolveStoragePaths().dataRoot, projectRoot);
export const createDefaultSchedulerHeartbeat = () =>
  createSchedulerHeartbeat({
    directory: directory(),
    onError: (error) =>
      logger.error('Não foi possível atualizar o sinal do agendador.', error),
  });
export const readDefaultSchedulerHealth = async () => {
  const health = await readSchedulerHealth({
    directory: directory(),
    enabled: automationsEnabled(env),
  });
  // No desenvolvimento o agendador deste computador fica desligado de
  // propósito: quem envia é a produção, que usa o mesmo banco.
  if (!automationsEnabled(env) && automationsActiveInProduction(env))
    return { ...health, state: 'production' as const };
  return health;
};
