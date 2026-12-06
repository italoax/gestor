import 'express-session';
import type { PanelUser } from '../modules/auth/auth.types.ts';

declare module 'express-session' {
  interface SessionData {
    user?: PanelUser;
    cliente?: { id: number; revision: string; viaLink?: boolean };
    csrfToken?: string;
    cacheRevision?: number;
    security?: import('../modules/auth/sessionSecurity.ts').SessionSecurity;
    twoFactorChallenge?: {
      userId: number;
      revision: string;
      createdAt: number;
      attempts: number;
    };
    twoFactorSetup?: { sealed: string; createdAt: number; revision: string };
  }
}
