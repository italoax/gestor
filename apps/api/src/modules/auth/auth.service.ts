import { Inject, Injectable } from '@nestjs/common';
import { BACKEND_RUNTIME, type BackendRuntime } from '../../bootstrap/runtime.ts';
import type { PanelUser } from './auth.types.ts';
import { createHash } from 'node:crypto';
import { credentialRevision } from './sessionSecurity.ts';
import { TwoFactorError } from './twoFactor.ts';
// Hash de comparação sem conta associada; evita o retorno rápido para usuário inexistente.
const DUMMY_HASH =
  '$2b$12$/2QObIbCdbYgQ262/oShoeRadHCpNQouzCtKPHQzCspuWm9SnWoty';
@Injectable()
export class AuthService {
  constructor(
    @Inject(BACKEND_RUNTIME) private readonly runtime: BackendRuntime,
  ) {}
  private get dependencies() {
    if (!this.runtime.auth)
      throw new Error('Authentication dependencies unavailable.');
    return this.runtime.auth;
  }
  get twoFactor() {
    if (!this.dependencies.twoFactor)
      throw new Error('Two-factor service unavailable.');
    return this.dependencies.twoFactor;
  }
  async audit(event: string, userId: number, reason: string) {
    await this.dependencies.auditSecurity?.(event, { userId, reason });
  }
  async authenticate(
    username: string,
    password: string,
  ): Promise<
    | (PanelUser & { credentialRevision: string; twoFactorRequired?: boolean })
    | null
  > {
    // Entra com o usuário ou com o e-mail da conta.
    const byEmail = username.includes('@');
    if (
      !username ||
      username.length > (byEmail ? 254 : 60) ||
      !password ||
      Buffer.byteLength(password, 'utf8') > 72
    )
      return null;
    const candidates = byEmail
      ? await this.dependencies.queryRows(
          'SELECT id, name, username, email, password_hash AS passwordHash, is_admin AS isAdmin, session_version AS sessionVersion FROM users WHERE LOWER(email) = :email LIMIT 5',
          { email: username.toLowerCase() },
        )
      : [
          await this.dependencies.queryOne(
            'SELECT id, name, username, email, password_hash AS passwordHash, is_admin AS isAdmin, session_version AS sessionVersion FROM users WHERE username = :username LIMIT 1',
            { username },
          ),
        ].filter(Boolean);
    // Sem conta, compara mesmo assim: a resposta leva o mesmo tempo.
    if (!candidates.length) {
      await this.dependencies.comparePassword(password, DUMMY_HASH);
      return null;
    }
    // O mesmo e-mail pode estar em mais de uma conta: a senha decide qual.
    let user: Record<string, unknown> | null = null;
    for (const candidate of candidates) {
      const allowed = await this.dependencies.loginAttempts.consume(
        Number(candidate.id),
      );
      const valid = await this.dependencies.comparePassword(
        password,
        allowed ? (candidate.passwordHash as string) : DUMMY_HASH,
      );
      if (allowed && valid) {
        user = candidate;
        break;
      }
    }
    if (!user) return null;
    return this.firstFactorPassed(user);
  }
  // Conta-se uma tentativa do código por e-mail no mesmo contador da senha.
  allowAttempt(userId: number) {
    return this.dependencies.loginAttempts.consume(userId);
  }
  // Senha ou código por e-mail conferidos: falta o Authenticator, se ativo.
  async firstFactorPassed(
    user: Record<string, unknown>,
  ): Promise<
    PanelUser & { credentialRevision: string; twoFactorRequired?: boolean }
  > {
    const twoFactorRequired = this.dependencies.twoFactor
      ? (await this.dependencies.twoFactor.status(Number(user.id))).enabled
      : false;
    if (!twoFactorRequired)
      await this.dependencies.loginAttempts.reset(Number(user.id));
    return {
      id: Number(user.id),
      name: user.name as string,
      username: user.username as string,
      email: user.email as string | undefined,
      isAdmin: Boolean(Number(user.isAdmin)),
      credentialRevision: credentialRevision(user),
      ...(twoFactorRequired ? { twoFactorRequired: true } : {}),
    };
  }
  async findSessionUser(userId: number, revision: string) {
    const user = await this.dependencies.queryOne(
      'SELECT id, name, username, email, password_hash AS passwordHash, is_admin AS isAdmin, session_version AS sessionVersion FROM users WHERE id = :id LIMIT 1',
      { id: userId },
    );
    if (!user || credentialRevision(user) !== revision) return null;
    return user;
  }
  async completeTwoFactor(
    challenge: NonNullable<
      import('express-session').SessionData['twoFactorChallenge']
    >,
    code: unknown,
  ) {
    const user = await this.dependencies.queryOne(
      'SELECT id, name, username, email, password_hash AS passwordHash, is_admin AS isAdmin, session_version AS sessionVersion FROM users WHERE id = :id LIMIT 1',
      { id: challenge.userId },
    );
    if (
      !user ||
      credentialRevision(user) !== challenge.revision ||
      !(await this.dependencies.loginAttempts.consume(challenge.userId))
    )
      return null;
    try {
      if (
        !(await this.twoFactor.verify(
          challenge.userId,
          challenge.revision,
          code,
        ))
      )
        return null;
    } catch (error) {
      if (error instanceof TwoFactorError) return null;
      throw error;
    }
    await this.dependencies.loginAttempts.reset(challenge.userId);
    return {
      id: Number(user.id),
      name: String(user.name),
      username: String(user.username),
      email: user.email as string | undefined,
      isAdmin: Boolean(Number(user.isAdmin)),
      credentialRevision: challenge.revision,
    };
  }
  recordAttempt(
    username: string,
    user: PanelUser | null,
    ip: string | undefined,
  ) {
    const logger = this.dependencies.logger ?? console;
    const event = JSON.stringify({
      event: 'auth.login',
      at: new Date().toISOString(),
      outcome: user ? 'success' : 'failure',
      userId: user?.id,
      account: createHash('sha256')
        .update(username.trim().toLowerCase())
        .digest('hex'),
      sourceHash: ip
        ? createHash('sha256').update(ip).digest('hex')
        : undefined,
    });
    if (user) logger.log(event);
    else logger.warn(event);
    void this.dependencies
      .auditSecurity?.(user ? 'login.success' : 'login.failure', {
        userId: user?.id,
        ip,
      })
      .catch(() => {});
  }
}
