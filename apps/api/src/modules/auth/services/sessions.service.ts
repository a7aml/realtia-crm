import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import {
  generateToken,
  hashToken,
} from '../../../common/security/secure-token.js';
import { AppConfigService } from '../../../config/app-config.service.js';
import { AuditService } from '../../audit/audit.service.js';
import { authErrors } from '../auth.errors.js';
import {
  type ActiveSessionRow,
  type NewRefreshToken,
  RefreshTokenRepository,
  type StoredRefreshToken,
} from '../repositories/refresh-token.repository.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface SessionMeta {
  userAgent: string | null;
  ipAddress: string | null;
  /** For the audit log's security events (audit-log.md §2). */
  requestId: string | null;
}

export interface IssuedSession {
  refreshToken: string;
  refreshExpiresAt: Date;
}

export interface RotatedSession extends IssuedSession {
  userId: string;
}

/**
 * Refresh-token sessions: rotated on every use, stored only as keyed hashes.
 * Every sign-in starts a "family"; each rotation stays in that family.
 */
@Injectable()
export class SessionsService {
  private readonly logger = new Logger(SessionsService.name);

  constructor(
    private readonly tokens: RefreshTokenRepository,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
  ) {}

  async start(userId: string, meta: SessionMeta): Promise<IssuedSession> {
    const { token, record } = this.build(userId, randomUUID(), meta);
    await this.tokens.create(record);
    return { refreshToken: token, refreshExpiresAt: record.expiresAt };
  }

  async rotate(
    refreshToken: string,
    meta: SessionMeta,
  ): Promise<RotatedSession> {
    const current = await this.tokens.findByHash(this.hash(refreshToken));
    if (!current || current.revokedAt || current.expiresAt <= new Date()) {
      if (current?.replacedById) {
        return this.handleReuse(current, meta);
      }
      throw authErrors.sessionExpired();
    }
    const next = this.build(current.userId, current.familyId, meta);
    if (!(await this.tokens.rotate(current.id, next.record))) {
      // Lost a race: the same token was used twice at the same moment.
      return this.handleReuse(current, meta);
    }
    return {
      userId: current.userId,
      refreshToken: next.token,
      refreshExpiresAt: next.record.expiresAt,
    };
  }

  /** Sign-out: ends this device's session (its whole token family). */
  async end(refreshToken: string): Promise<void> {
    const current = await this.tokens.findByHash(this.hash(refreshToken));
    if (current) {
      await this.tokens.revokeFamily(current.familyId);
    }
  }

  revokeAll(userId: string): Promise<void> {
    return this.tokens.revokeAllForUser(userId);
  }

  /** The session (token family) a refresh token belongs to, if it is live. */
  async familyOf(
    userId: string,
    refreshToken: string | undefined,
  ): Promise<string | null> {
    if (!refreshToken) return null;
    const current = await this.tokens.findByHash(this.hash(refreshToken));
    return current &&
      current.userId === userId &&
      !current.revokedAt &&
      current.expiresAt > new Date()
      ? current.familyId
      : null;
  }

  /** The user's signed-in devices, newest activity first (account.md §4). */
  list(userId: string): Promise<ActiveSessionRow[]> {
    return this.tokens.listActive(userId, new Date());
  }

  /** Ends one of the user's own sessions; false when there is none to end. */
  async revokeOne(userId: string, familyId: string): Promise<boolean> {
    return (await this.tokens.revokeFamilyOf(userId, familyId)) > 0;
  }

  /** Ends every other session of the user; returns how many ended. */
  revokeOthers(userId: string, keepFamilyId: string): Promise<number> {
    return this.tokens.revokeOthers(userId, keepFamilyId);
  }

  /**
   * A refresh token that was already rotated is being used again: it may
   * have been stolen. End every session of the user (security rules §1).
   */
  private async handleReuse(
    token: StoredRefreshToken,
    meta: SessionMeta,
  ): Promise<never> {
    this.logger.warn({
      msg: 'Refresh token reuse detected; all sessions revoked',
      userId: token.userId,
      familyId: token.familyId,
    });
    await this.tokens.revokeAllForUser(token.userId);
    // A security event (audit-log.md §2): no actor, it may not be the user.
    await this.audit.record(
      { actorId: null, requestId: meta.requestId, ipAddress: meta.ipAddress },
      {
        action: 'auth.token_reuse',
        entityType: 'User',
        entityId: token.userId,
        after: { sessionsEnded: 'all' },
      },
    );
    throw authErrors.sessionRevoked();
  }

  private build(userId: string, familyId: string, meta: SessionMeta) {
    const token = generateToken();
    const ttlMs = this.config.auth.refreshTokenTtlDays * DAY_MS;
    const record: NewRefreshToken = {
      userId,
      familyId,
      tokenHash: this.hash(token),
      expiresAt: new Date(Date.now() + ttlMs),
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    };
    return { token, record };
  }

  private hash(token: string): string {
    return hashToken(token, this.config.auth.tokenHashSecret);
  }
}
