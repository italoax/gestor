export const SCHEDULER_HEARTBEAT_MS = 20_000;
export const SCHEDULER_STALE_MS = 90_000;
export type SchedulerWorkerState =
  'starting' | 'running' | 'idle' | 'error' | 'stopped';
export interface SchedulerHealth {
  // production: ambiente de desenvolvimento, em que os envios ficam com o servidor online.
  state:
    | SchedulerWorkerState
    | 'stale'
    | 'unconfirmed'
    | 'disabled'
    | 'production';
  lastHeartbeatAt: string | null;
  lastCheckAt: string | null;
  serverNow: string;
  staleAfterMs: number;
}
