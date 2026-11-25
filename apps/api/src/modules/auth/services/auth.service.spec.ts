import { UserRole, UserStatus } from '../../../generated/prisma/client.js';
import { verifyPassword } from '../../../common/security/password-hasher.js';
import type { MailSender } from '../../mail/mail-sender.js';
import type { UsersService } from '../../users/users.service.js';
import type { UserCredentials } from '../../users/users.types.js';
import type { AccessTokenService } from './access-token.service.js';
import { AuthService } from './auth.service.js';
import type { EmailVerificationService } from './email-verification.service.js';
import type { LoginAttemptsService } from './login-attempts.service.js';
import type { SessionsService } from './sessions.service.js';

vi.mock('../../../common/security/password-hasher.js', () => ({
  hashPassword: vi.fn().mockResolvedValue('hashed'),
  verifyPassword: vi.fn(),
}));

const META = { userAgent: null, ipAddress: null };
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
    emailVerifiedAt: new Date(),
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
  const mail = { sendSignUpAttemptNotice: vi.fn() };
  const verification = { send: vi.fn() };
  const service = new AuthService(
    users as unknown as UsersService,
    { start: vi.fn().mockResolvedValue({}) } as unknown as SessionsService,
    {
      issue: vi.fn().mockResolvedValue('jwt'),
    } as unknown as AccessTokenService,
    attempts as unknown as LoginAttemptsService,
    verification as unknown as EmailVerificationService,
    mail as unknown as MailSender,
  );
  await service.onModuleInit();
  return { service, users, attempts, mail, verification };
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

  it('signs in an active, verified account and clears its failure count', async () => {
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
    users.create.mockResolvedValue({ id: 'user-2' });

    await service.signUp(input);

    expect(users.create).toHaveBeenCalledWith(
      expect.not.objectContaining({ password: expect.anything() }),
    );
  });

  it('sends a notice instead of a link when the email is taken', async () => {
    const { service, users, mail, verification } = await setup(null, false);
    users.create.mockResolvedValue(null);

    await service.signUp(input);

    expect(mail.sendSignUpAttemptNotice).toHaveBeenCalledWith({
      to: input.email,
    });
    expect(verification.send).not.toHaveBeenCalled();
  });
});
