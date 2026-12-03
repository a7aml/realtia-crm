import {
  createTestApp,
  resetState,
  type TestContext,
} from './support/test-app.js';
import { testLeadSourceId } from './support/lead-source.js';
import { setCookieLine, TestBrowser } from './support/test-browser.js';
import { createTestUser, TEST_PASSWORD } from './support/test-users.js';

const NEW_USER = {
  email: 'new.client@example.com',
  password: 'calm-harbour-window-77',
  firstName: 'Nadia',
  lastName: 'Lim',
  role: 'CLIENT',
};

describe('Sign-up (e2e)', () => {
  let context: TestContext;
  let browser: TestBrowser;

  beforeAll(async () => {
    context = await createTestApp();
  });

  beforeEach(async () => {
    await resetState(context);
    // A migration always creates "Other"; the reset removes it.
    await testLeadSourceId(context.prisma);
    browser = await new TestBrowser(context.server).init();
  });

  afterAll(async () => {
    await context.app.close();
  });

  it('creates the account and signs it in at once', async () => {
    const response = await browser
      .post('/api/auth/sign-up', NEW_USER)
      .expect(201);

    expect(response.body.user).toMatchObject({
      email: NEW_USER.email,
      role: 'CLIENT',
      firstName: 'Nadia',
    });
    expect(response.body.user).not.toHaveProperty('passwordHash');
    expect(setCookieLine(response, 'realtia_at')).toMatch(/HttpOnly/);
    expect(setCookieLine(response, 'realtia_rt')).toMatch(/HttpOnly/);
    await browser.get('/api/auth/me').expect(200);
  });

  it('stores the email unverified and lower-case', async () => {
    await browser
      .post('/api/auth/sign-up', {
        ...NEW_USER,
        email: 'New.Client@Example.com',
      })
      .expect(201);

    const user = await context.prisma.user.findUniqueOrThrow({
      where: { email: 'new.client@example.com' },
    });
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.passwordHash.startsWith('$argon2id$')).toBe(true);
  });

  it('answers "email taken" for a registered email and sets no cookies', async () => {
    await createTestUser(context.prisma, { email: NEW_USER.email });

    const response = await browser
      .post('/api/auth/sign-up', NEW_USER)
      .expect(409);

    expect(response.body.code).toBe('AUTH_EMAIL_TAKEN');
    expect(response.body.details).toEqual([
      { field: 'email', message: expect.any(String) },
    ]);
    expect(setCookieLine(response, 'realtia_at')).toBeUndefined();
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

  it('lets the new account sign in again later with its password', async () => {
    await browser.post('/api/auth/sign-up', NEW_USER).expect(201);
    await browser.post('/api/auth/sign-out').expect(204);

    await browser.signIn(NEW_USER.email, NEW_USER.password).expect(200);
  });

  it('treats the email case-insensitively on sign-in', async () => {
    await createTestUser(context.prisma, { email: 'case@example.com' });

    await browser.signIn('  CASE@Example.com ', TEST_PASSWORD).expect(200);
  });
});
