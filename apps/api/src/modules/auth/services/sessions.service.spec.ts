import type { AuditService } from '../../audit/audit.service.js';
import type { AppConfigService } from '../../../config/app-config.service.js';
import type {
  RefreshTokenRepository,
  StoredRefreshToken,
} from '../repositories/refresh-token.repository.js';
import { SessionsService } from './sessions.service.js';

const META = {
  userAgent: 'vitest',
  ipAddress: '127.0.0.1',
  requestId: 'req-1',
};
const FUTURE = new Date(Date.now() + 60_000);

function storedToken(overrides: Partial<StoredRefreshToken> = {}) {
  return {
    id: 'token-1',
    userId: 'user-1',
    familyId: 'family-1',
    expiresAt: FUTURE,
    revokedAt: null,
    replacedById: null,
    ...overrides,
  };
}

function setup(found: StoredRefreshToken | null, rotated = true) {
  const tokens = {
    findByHash: vi.fn().mockResolvedValue(found),
    create: vi.fn(),
    rotate: vi.fn().mockResolvedValue(rotated),
    revokeFamily: vi.fn(),
    revokeAllForUser: vi.fn(),
  };
  const config = {
    auth: { refreshTokenTtlDays: 7, tokenHashSecret: 'x'.repeat(32) },
  } as unknown as AppConfigService;
  const service = new SessionsService(
    tokens as unknown as RefreshTokenRepository,
    config,
    { record: vi.fn() } as unknown as AuditService,
  );
  return { service, tokens };
}

describe('SessionsService.rotate', () => {
  it('issues a new token in the same family and stores only its hash', async () => {
    const { service, tokens } = setup(storedToken());

    const session = await service.rotate('old-token', META);

    const [, stored] = tokens.rotate.mock.calls[0] as [
      string,
      { tokenHash: string; familyId: string },
    ];
    expect(stored.familyId).toBe('family-1');
    expect(stored.tokenHash).not.toBe(session.refreshToken);
    expect(session.userId).toBe('user-1');
  });

  it('rejects an unknown token without revoking anything', async () => {
    const { service, tokens } = setup(null);

    await expect(service.rotate('unknown', META)).rejects.toMatchObject({
      code: 'AUTH_SESSION_EXPIRED',
    });
    expect(tokens.revokeAllForUser).not.toHaveBeenCalled();
  });

  it('treats a signed-out token as expired, not as theft', async () => {
    const { service, tokens } = setup(storedToken({ revokedAt: new Date() }));

    await expect(service.rotate('signed-out', META)).rejects.toMatchObject({
      code: 'AUTH_SESSION_EXPIRED',
    });
    expect(tokens.revokeAllForUser).not.toHaveBeenCalled();
  });

  it('revokes every session when an already-rotated token is reused', async () => {
    const { service, tokens } = setup(
      storedToken({ revokedAt: new Date(), replacedById: 'token-2' }),
    );

    await expect(service.rotate('reused', META)).rejects.toMatchObject({
      code: 'AUTH_SESSION_REVOKED',
    });
    expect(tokens.revokeAllForUser).toHaveBeenCalledWith('user-1');
  });

  it('revokes every session when two requests race with the same token', async () => {
    const { service, tokens } = setup(storedToken(), false);

    await expect(service.rotate('raced', META)).rejects.toMatchObject({
      code: 'AUTH_SESSION_REVOKED',
    });
    expect(tokens.revokeAllForUser).toHaveBeenCalledWith('user-1');
  });

  it('rejects an expired token', async () => {
    const { service } = setup(
      storedToken({ expiresAt: new Date(Date.now() - 1) }),
    );

    await expect(service.rotate('expired', META)).rejects.toMatchObject({
      code: 'AUTH_SESSION_EXPIRED',
    });
  });
});
