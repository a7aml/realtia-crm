import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { UserRole } from '../../../generated/prisma/client.js';
import type { AuthUser } from '../../../common/auth/auth-user.js';
import { AppConfigService } from '../../../config/app-config.service.js';

// Pinned: tokens signed with any other algorithm (or "none") are rejected.
const ALGORITHM = 'HS256';

/** Only the user id and role: no personal data in the token (security §1). */
export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
}

@Injectable()
export class AccessTokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
  ) {}

  issue(user: Pick<AuthUser, 'id' | 'role'>): Promise<string> {
    const { accessTokenSecret, accessTokenTtlSeconds } = this.config.auth;
    const payload: AccessTokenPayload = { sub: user.id, role: user.role };
    return this.jwt.signAsync(payload, {
      secret: accessTokenSecret,
      algorithm: ALGORITHM,
      expiresIn: accessTokenTtlSeconds,
    });
  }

  /** The payload of a valid token; null if it is expired, tampered or malformed. */
  async verify(token: string): Promise<AccessTokenPayload | null> {
    try {
      return await this.jwt.verifyAsync<AccessTokenPayload>(token, {
        secret: this.config.auth.accessTokenSecret,
        algorithms: [ALGORITHM],
      });
    } catch {
      // An invalid token is an expected outcome; the guard answers 401.
      return null;
    }
  }
}
