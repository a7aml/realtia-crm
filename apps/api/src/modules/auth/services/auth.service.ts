import { ClientSignUp } from '../../portal/client-sign-up.service.js';
import { TransactionRunner } from '../../../prisma/transaction-runner.js';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { UserRole, UserStatus } from '../../../generated/prisma/client.js';
import type { AuthUser } from '../../../common/auth/auth-user.js';
import type { RequestContext } from '../../../common/auth/request-context.decorator.js';
import {
  hashPassword,
  verifyPassword,
} from '../../../common/security/password-hasher.js';
import { findPasswordProblem } from '../../../common/security/password-policy.js';
import { generateToken } from '../../../common/security/secure-token.js';
import { type AuditSnapshot, AuditService } from '../../audit/audit.service.js';
import { UsersService } from '../../users/users.service.js';
import type { UserCredentials } from '../../users/users.types.js';
import { authErrors } from '../auth.errors.js';
import type { SelfSignUpRole } from '../dto/sign-up.dto.js';
import { AccessTokenService } from './access-token.service.js';
import { LoginAttemptsService } from './login-attempts.service.js';
import { type SessionMeta, SessionsService } from './sessions.service.js';

/** Which sign-in page is being used: admins have their own hidden page. */
export type SignInScope = 'portal' | 'admin';

const ROLES_BY_SCOPE: Record<SignInScope, ReadonlySet<UserRole>> = {
  portal: new Set([UserRole.CLIENT, UserRole.OWNER, UserRole.AGENT]),
  admin: new Set([UserRole.ADMIN]),
};

export interface SignUpInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: SelfSignUpRole;
}

export interface SignInInput {
  email: string;
  password: string;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface AuthSession {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

@Injectable()
export class AuthService implements OnModuleInit {
  /** Checked when the email is unknown, so every sign-in costs one hash check. */
  private dummyPasswordHash = '';

  constructor(
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
    private readonly accessTokens: AccessTokenService,
    private readonly loginAttempts: LoginAttemptsService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly clientSignUp: ClientSignUp,
  ) {}

  async onModuleInit(): Promise<void> {
    this.dummyPasswordHash = await hashPassword(generateToken());
  }

  /**
   * Creates the account and signs the user in at once: no email
   * verification (ADR 0006). Answers "email taken" for a registered email,
   * an accepted exception to the no-enumeration rule.
   */
  async signUp(input: SignUpInput, meta: SessionMeta): Promise<AuthSession> {
    const problem = findPasswordProblem(input.password, input.email);
    if (problem) {
      throw authErrors.weakPassword(problem);
    }
    const passwordHash = await hashPassword(input.password);
    const user = await this.transactions.run(async (tx) => {
      // Map fields explicitly: never pass request input straight to the database.
      const created = await this.users.create(
        {
          email: input.email,
          passwordHash,
          role: input.role,
          firstName: input.firstName,
          lastName: input.lastName,
        },
        tx,
      );
      if (!created) {
        throw authErrors.emailTaken();
      }
      // client-portal.md §1: a client gets their client record at once.
      if (created.role === UserRole.CLIENT) {
        await this.clientSignUp.attach(
          created,
          {
            actorId: created.id,
            requestId: meta.requestId,
            ipAddress: meta.ipAddress,
          },
          tx,
        );
      }
      return created;
    });
    await this.users.recordSignIn(user.id);
    return this.startSession(user, meta);
  }

  async signIn(
    input: SignInInput,
    scope: SignInScope,
    meta: SessionMeta,
  ): Promise<AuthSession> {
    await this.loginAttempts.assertNotLocked(input.email);
    const { account, matched } = await this.checkCredentials(input, scope);
    if (!matched || !account) {
      await this.securityEvent(
        'auth.sign_in_failed',
        account?.id ?? null,
        meta,
        {
          // The typed email, never the password (audit-log.md §2).
          email: input.email,
        },
      );
      await this.failedAttempt(input.email, account?.id ?? null, meta);
      throw authErrors.invalidCredentials();
    }
    await this.loginAttempts.clear(input.email);
    if (account.status !== UserStatus.ACTIVE) {
      await this.securityEvent('auth.sign_in_failed', account.id, meta, {
        email: input.email,
        reason: 'account_disabled',
      });
      throw authErrors.accountDisabled();
    }
    await this.users.recordSignIn(account.id);
    await this.securityEvent('auth.signed_in', account.id, meta, { scope });
    return this.startSession(toAuthUser(account), meta);
  }

  async refresh(refreshToken: string, meta: SessionMeta): Promise<AuthSession> {
    const rotated = await this.sessions.rotate(refreshToken, meta);
    const user = await this.users.findActiveById(rotated.userId);
    if (!user) {
      // Suspended or deleted since the last sign-in.
      await this.sessions.revokeAll(rotated.userId);
      throw authErrors.sessionExpired();
    }
    return {
      user,
      accessToken: await this.accessTokens.issue(user),
      refreshToken: rotated.refreshToken,
      refreshExpiresAt: rotated.refreshExpiresAt,
    };
  }

  /**
   * The user sets their own password (also after an admin reset). Ends every
   * other session and starts a fresh one for this device.
   */
  async changePassword(
    userId: string,
    input: ChangePasswordInput,
    meta: SessionMeta,
    context: RequestContext,
  ): Promise<AuthSession> {
    const account = await this.users.findCredentialsById(userId);
    if (!account) throw authErrors.currentPasswordInvalid();
    // A wrong current password counts toward the sign-in lockout (account.md §3).
    await this.loginAttempts.assertNotLocked(account.email);
    if (!(await verifyPassword(account.passwordHash, input.currentPassword))) {
      await this.failedAttempt(account.email, account.id, meta);
      throw authErrors.currentPasswordInvalid();
    }
    if (input.newPassword === input.currentPassword) {
      throw authErrors.passwordUnchanged();
    }
    const problem = findPasswordProblem(input.newPassword, account.email);
    if (problem) {
      throw authErrors.weakPassword(problem, 'newPassword');
    }
    await this.users.setOwnPassword(
      userId,
      await hashPassword(input.newPassword),
    );
    await this.loginAttempts.clear(account.email);
    // Every session ends; this browser gets a new one (account.md §3).
    await this.sessions.revokeAll(userId);
    await this.audit.record(context, {
      action: 'account.password_changed',
      entityType: 'User',
      entityId: userId,
    });
    return this.startSession(
      { ...toAuthUser(account), mustChangePassword: false },
      meta,
    );
  }

  signOut(refreshToken: string): Promise<void> {
    return this.sessions.end(refreshToken);
  }

  /** Counts a failed attempt; the one that locks the account is recorded. */
  private async failedAttempt(
    email: string,
    userId: string | null,
    meta: SessionMeta,
  ): Promise<void> {
    if (await this.loginAttempts.recordFailure(email)) {
      await this.securityEvent('auth.locked', userId, meta, { email });
    }
  }

  /**
   * A sign-in or lockout row in the audit log (audit-log.md §2), about the
   * account. Only a successful sign-in names its user as the actor: a failed
   * attempt may be someone else.
   */
  private securityEvent(
    action: string,
    userId: string | null,
    meta: SessionMeta,
    after: AuditSnapshot,
  ): Promise<void> {
    const actorId = action === 'auth.signed_in' ? userId : null;
    return this.audit.record(
      { actorId, requestId: meta.requestId, ipAddress: meta.ipAddress },
      { action, entityType: 'User', entityId: userId, after },
    );
  }

  /**
   * The account behind the email (whatever the password), and whether the
   * password matches and the role fits the page.
   */
  private async checkCredentials(
    input: SignInInput,
    scope: SignInScope,
  ): Promise<{ account: UserCredentials | null; matched: boolean }> {
    const account = await this.users.findCredentials(input.email);
    const passwordMatches = await verifyPassword(
      account?.passwordHash ?? this.dummyPasswordHash,
      input.password,
    );
    const roleAllowed = account
      ? ROLES_BY_SCOPE[scope].has(account.role)
      : false;
    return {
      account,
      matched: Boolean(account && passwordMatches && roleAllowed),
    };
  }

  private async startSession(
    user: AuthUser,
    meta: SessionMeta,
  ): Promise<AuthSession> {
    const [accessToken, session] = await Promise.all([
      this.accessTokens.issue(user),
      this.sessions.start(user.id, meta),
    ]);
    return { user, accessToken, ...session };
  }
}

function toAuthUser(account: UserCredentials): AuthUser {
  const { id, email, role, firstName, lastName, mustChangePassword } = account;
  return { id, email, role, firstName, lastName, mustChangePassword };
}
