import { Injectable, type OnModuleInit } from '@nestjs/common';
import { UserRole, UserStatus } from '../../../generated/prisma/client.js';
import type { AuthUser } from '../../../common/auth/auth-user.js';
import {
  hashPassword,
  verifyPassword,
} from '../../../common/security/password-hasher.js';
import { findPasswordProblem } from '../../../common/security/password-policy.js';
import { generateToken } from '../../../common/security/secure-token.js';
import { normalizeEmail } from '../../../common/utils/normalize-email.js';
import { MailSender } from '../../mail/mail-sender.js';
import { UsersService } from '../../users/users.service.js';
import type { UserCredentials } from '../../users/users.types.js';
import { authErrors } from '../auth.errors.js';
import type { SelfSignUpRole } from '../dto/sign-up.dto.js';
import { AccessTokenService } from './access-token.service.js';
import { EmailVerificationService } from './email-verification.service.js';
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
    private readonly emailVerification: EmailVerificationService,
    private readonly mail: MailSender,
  ) {}

  async onModuleInit(): Promise<void> {
    this.dummyPasswordHash = await hashPassword(generateToken());
  }

  /**
   * Same outcome whether or not the email is registered (no enumeration):
   * a new account gets a verification link, an existing one gets a notice.
   */
  async signUp(input: SignUpInput): Promise<void> {
    const problem = findPasswordProblem(input.password, input.email);
    if (problem) {
      throw authErrors.weakPassword(problem);
    }
    const passwordHash = await hashPassword(input.password);
    // Map fields explicitly: never pass request input straight to the database.
    const user = await this.users.create({
      email: input.email,
      passwordHash,
      role: input.role,
      firstName: input.firstName,
      lastName: input.lastName,
    });
    if (!user) {
      await this.mail.sendSignUpAttemptNotice({
        to: normalizeEmail(input.email),
      });
      return;
    }
    await this.emailVerification.send(user);
  }

  async signIn(
    input: SignInInput,
    scope: SignInScope,
    meta: SessionMeta,
  ): Promise<AuthSession> {
    await this.loginAttempts.assertNotLocked(input.email);
    const account = await this.checkCredentials(input, scope);
    if (!account) {
      await this.loginAttempts.recordFailure(input.email);
      throw authErrors.invalidCredentials();
    }
    await this.loginAttempts.clear(input.email);
    assertCanSignIn(account);
    await this.users.recordSignIn(account.id);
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

  signOut(refreshToken: string): Promise<void> {
    return this.sessions.end(refreshToken);
  }

  /** The account, only if the password matches and the role fits the page. */
  private async checkCredentials(
    input: SignInInput,
    scope: SignInScope,
  ): Promise<UserCredentials | null> {
    const account = await this.users.findCredentials(input.email);
    const passwordMatches = await verifyPassword(
      account?.passwordHash ?? this.dummyPasswordHash,
      input.password,
    );
    const roleAllowed = account
      ? ROLES_BY_SCOPE[scope].has(account.role)
      : false;
    return account && passwordMatches && roleAllowed ? account : null;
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

/** Runs only after the password matched, so it reveals nothing to strangers. */
function assertCanSignIn(account: UserCredentials): void {
  if (account.status !== UserStatus.ACTIVE) {
    throw authErrors.accountDisabled();
  }
  if (!account.emailVerifiedAt) {
    throw authErrors.emailNotVerified();
  }
}

function toAuthUser(account: UserCredentials): AuthUser {
  const { id, email, role, firstName, lastName } = account;
  return { id, email, role, firstName, lastName };
}
