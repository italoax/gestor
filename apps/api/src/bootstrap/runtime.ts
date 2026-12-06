import type { Express, ErrorRequestHandler } from 'express';
import type { ClientsDependencies } from '../modules/clients/clients.types.ts';
import type { CatalogDependencies } from '../modules/catalogs/catalog.types.ts';
import type { AuthDependencies } from '../modules/auth/auth.types.ts';
import type { PaymentWorkflow } from '../modules/payments/payments.types.ts';
import type { FeatureWorkflows } from '../core/workflow/workflow.types.ts';
import type { SchedulerHealth } from '../../../../shared/schedulerHealth.ts';
import type { MessageAttachmentFile } from '../modules/whatsapp/messageAttachment.ts';
import type { ApkLibrary } from '../modules/downloads/apkLibrary.ts';

export const BACKEND_RUNTIME = Symbol('BACKEND_RUNTIME');
export interface BackendRuntime {
  application: Express;
  features?: FeatureWorkflows;
  apkLibrary?: ApkLibrary;
  auth?: AuthDependencies;
  payments?: PaymentWorkflow;
  confirmPayment?: (
    userId: number,
    id: string,
  ) => Promise<{ status: number; data: Record<string, unknown> }>;
  catalogs?: CatalogDependencies;
  clients?: ClientsDependencies;
  clientMutations?: (
    userId: number,
    body: Record<string, unknown>,
    file?: MessageAttachmentFile,
  ) => Promise<{
    redirect: string;
    notices: { type: string; message: string }[];
  }>;
  plansServers?: Omit<CatalogDependencies, 'configs'>;
  handleError?: ErrorRequestHandler;
  initialize(): Promise<void>;
  checkDatabase(): Promise<unknown>;
  schedulerStatus?: () => Promise<SchedulerHealth>;
  startAutomations(): void;
  stopAutomations(): Promise<void>;
  closeSessionStores(): Promise<void>;
  closeDatabase(): Promise<void>;
}
