import {
  createTestApp,
  resetState,
  type TestContext,
} from './support/test-app.js';
import { TestBrowser } from './support/test-browser.js';
import { createTestUser, TEST_PASSWORD } from './support/test-users.js';

const NEW_USER = {
  email: 'new.client@example.com',
  password: 'calm-harbour-window-77',
  firstName: 'Nadia',
  lastName: 'Lim',
  role: 'CLIENT',
};

describe('Sign-up and email verification (e2e)', () => {
  let context: TestContext;
  let browser: TestBrowser;

  beforeAll(async () => {
    context = await createTestApp();
  });

  beforeEach(async () => {
    await resetState(context);
    browser = await new TestBrowser(context.server).init();
  });

  afterAll(async () => {
    await context.app.close();
  });

  it('creates an unverified account and emails a verification link', async () => {
    const response = await browser
      .post('/api/auth/sign-up', NEW_USER)
      .expect(202);

    expect(response.body).toEqual({ message: expect.any(String) });
    expect(context.mail.verifications).toHaveLength(1);
    expect(context.mail.verifications[0]?.verificationUrl).toMatch(
      /^http:\/\/localhost:3000\/verify-email#token=/,
    );
  });

  it('answers the same for an email that already has an account', async () => {
    await createTestUser(context.prisma, { email: NEW_USER.email });

    const response = await browser
      .post('/api/auth/sign-up', NEW_USER)
      .expect(202);
    const fresh = await browser
      .post('/api/auth/sign-up', { ...NEW_USER, email: 'other@example.com' })
      .expect(202);

    expect(response.body).toEqual(fresh.body);
    expect(context.mail.signUpAttemptNotices).toEqual([{ to: NEW_USER.email }]);
  });

  it.each(['ADMIN', 'AGENT', 'admin'])(
    'rejects signing up as %s',
    async (role) => {
      const response = await browser
        .post('/api/auth/sign-up', { ...NEW_USER, role })
        .expect(400);

      expect(response.body.code).toBe('COMMON_VALIDATION_FAILED');
      expect(await context.prisma.user.count()).toBe(0);
    },
  );

  it('rejects unknown fields instead of saving them', async () => {
    await browser
      .post('/api/auth/sign-up', {
        ...NEW_USER,
        status: 'ACTIVE',
        emailVerifiedAt: '2026-01-01',
      })
      .expect(400);
  });

  it('rejects a common password with a field-level message', async () => {
    const response = await browser
      .post('/api/auth/sign-up', { ...NEW_USER, password: 'Password1234' })
      .expect(400);

    expect(response.body.code).toBe('AUTH_WEAK_PASSWORD');
    expect(response.body.details).toEqual([
      { field: 'password', message: expect.any(String) },
    ]);
  });

  it('blocks sign-in until the email is verified, then allows it', async () => {
    await browser.post('/api/auth/sign-up', NEW_USER).expect(202);
    const blocked = await browser
      .signIn(NEW_USER.email, NEW_USER.password)
      .expect(403);
    expect(blocked.body.code).toBe('AUTH_EMAIL_NOT_VERIFIED');

    const token = context.mail.lastVerificationToken(NEW_USER.email);
    await browser.post('/api/auth/verify-email', { token }).expect(200);

    const signedIn = await browser
      .signIn(NEW_USER.email, NEW_USER.password)
      .expect(200);
    expect(signedIn.body.user).toMatchObject({
      email: NEW_USER.email,
      role: 'CLIENT',
    });
    expect(signedIn.body.user).not.toHaveProperty('passwordHash');
  });

  it('accepts each verification link only once', async () => {
    await browser.post('/api/auth/sign-up', NEW_USER).expect(202);
    const token = context.mail.lastVerificationToken(NEW_USER.email);

    await browser.post('/api/auth/verify-email', { token }).expect(200);
    const reused = await browser
      .post('/api/auth/verify-email', { token })
      .expect(400);

    expect(reused.body.code).toBe('AUTH_VERIFICATION_LINK_INVALID');
  });

  it('rejects an expired verification link', async () => {
    await browser.post('/api/auth/sign-up', NEW_USER).expect(202);
    const token = context.mail.lastVerificationToken(NEW_USER.email);
    await context.prisma.verificationToken.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    await browser.post('/api/auth/verify-email', { token }).expect(400);
  });

  it('resends a link only to unverified accounts, answering the same either way', async () => {
    await createTestUser(context.prisma, { email: 'verified@example.com' });
    await createTestUser(context.prisma, {
      email: 'pending@example.com',
      verified: false,
    });

    const verified = await browser
      .post('/api/auth/verify-email/resend', { email: 'verified@example.com' })
      .expect(202);
    const pending = await browser
      .post('/api/auth/verify-email/resend', { email: 'pending@example.com' })
      .expect(202);

    expect(verified.body).toEqual(pending.body);
    expect(context.mail.verifications.map(({ to }) => to)).toEqual([
      'pending@example.com',
    ]);
  });

  it('treats the email case-insensitively', async () => {
    await createTestUser(context.prisma, { email: 'case@example.com' });

    await browser.signIn('  CASE@Example.com ', TEST_PASSWORD).expect(200);
  });
});
