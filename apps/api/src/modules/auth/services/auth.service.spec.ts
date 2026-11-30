import { UserRole, UserStatus } from '../../../generated/prisma/client.js';
import { verifyPassword } from '../../../common/security/password-hasher.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { UsersService } from '../../users/users.service.js';
import type { UserCredentials } from '../../users/users.types.js';
import type { AccessTokenService } from './access-token.service.js';
import { AuthService } from './auth.service.js';
import type { LoginAttemptsService } from './login-attempts.service.js';
import type { SessionsService } from './sessions.service.js';

vi.mock('../../../common/security/password-hasher.js', () => ({
  hashPassword: vi.fn().mockResolvedValue('hashed'),
  verifyPassword: vi.fn(),
}));

const META = { userAgent: null, ipAddress: null, requestId: null };
const CREDENTIALS = { email: 'a@example.com', password: 'whatever-password' };

function account(overrides: Partial<UserCredentials> = {}): UserCredentials {
  return {
    id: 'user-1',
    email: 'a@example.com',
    role: UserRole.CLIENT,
    firstName: 'A',
    lastName: 'B',
    passwordHash: 'stored-hash',
    status: UserStatus.ACTIVE,
    mustChangePassword: false,
    ...overrides,
  };
}

async function setup(found: UserCredentials | null, passwordMatches: boolean) {
  vi.mocked(verifyPassword).mockResolvedValue(passwordMatches);
  const users = {
    findCredentials: vi.fn().mockResolvedValue(found),
    create: vi.fn(),
    recordSignIn: vi.fn(),
  };
  const attempts = {
    assertNotLocked: vi.fn(),
    recordFailure: vi.fn(),
    clear: vi.fn(),
  };
  const sessions = { start: vi.fn().mockResolvedValue({}) };
  const service = new AuthService(
    users as unknown as UsersService,
    sessions as unknown as SessionsService,
    {
      issue: vi.fn().mockResolvedValue('jwt'),
    } as unknown as AccessTokenService,
    attempts as unknown as LoginAttemptsService,
    { record: vi.fn() } as unknown as AuditService,
  );
  await service.onModuleInit();
  return { service, users, attempts, sessions };
}

describe('AuthService.signIn', () => {
  beforeEach(() => vi.mocked(verifyPassword).mockReset());

  it('still checks a password hash when the email is unknown (equal timing)', async () => {
    const { service, attempts } = await setup(null, false);

    await expect(
      service.signIn(CREDENTIALS, 'portal', META),
    ).rejects.toMatchObject({
      code: 'AUTH_INVALID_CREDENTIALS',
    });
    expect(verifyPassword).toHaveBeenCalledTimes(1);
    expect(attempts.recordFailure).toHaveBeenCalledWith(CREDENTIALS.email);
  });

  it('gives an admin the generic error on the normal sign-in page', async () => {
    const { service } = await setup(account({ role: UserRole.ADMIN }), true);

    await expect(
      service.signIn(CREDENTIALS, 'portal', META),
    ).rejects.toMatchObject({
      code: 'AUTH_INVALID_CREDENTIALS',
    });
  });

  it('refuses a locked email before looking at the password', async () => {
    const { service, users, attempts } = await setup(account(), true);
    attempts.assertNotLocked.mockRejectedValue(new Error('locked'));

    await expect(service.signIn(CREDENTIALS, 'portal', META)).rejects.toThrow(
      'locked',
    );
    expect(users.findCredentials).not.toHaveBeenCalled();
  });

  it('signs in an active account and clears its failure count', async () => {
    const { service, attempts } = await setup(account(), true);

    const session = await service.signIn(CREDENTIALS, 'portal', META);

    expect(session.user).not.toHaveProperty('passwordHash');
    expect(attempts.clear).toHaveBeenCalled();
  });
});

describe('AuthService.signUp', () => {
  const input = {
    email: 'new@example.com',
    password: 'calm-harbour-window-77',
    firstName: 'N',
    lastName: 'L',
    role: UserRole.CLIENT,
  } as const;

  it('never passes the plain password to the database', async () => {
    const { service, users } = await setup(null, false);
    users.create.mockResolvedValue(account({ id: 'user-2' }));

    await service.signUp(input, META);

    expect(users.create).toHaveBeenCalledWith(
      expect.not.objectContaining({ password: expect.anything() }),
    );
  });

  it('signs the new account in at once (no email verification)', async () => {
    const { service, users, sessions } = await setup(null, false);
    users.create.mockResolvedValue(account({ id: 'user-2' }));

    const session = await service.signUp(input, META);

    expect(sessions.start).toHaveBeenCalledWith('user-2', META);
    expect(session.user.id).toBe('user-2');
  });

  it('answers "email taken" for a registered email and starts no session', async () => {
    const { service, users, sessions } = await setup(null, false);
    users.create.mockResolvedValue(null);

    await expect(service.signUp(input, META)).rejects.toMatchObject({
      code: 'AUTH_EMAIL_TAKEN',
    });
    expect(sessions.start).not.toHaveBeenCalled();
  });

  it('rejects a weak password before touching the database', async () => {
    const { service, users } = await setup(null, false);

    await expect(
      service.signUp({ ...input, password: 'Password1234' }, META),
    ).rejects.toMatchObject({ code: 'AUTH_WEAK_PASSWORD' });
    expect(users.create).not.toHaveBeenCalled();
  });
});
