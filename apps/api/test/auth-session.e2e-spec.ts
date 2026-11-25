import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { UserRole, UserStatus } from '../src/generated/prisma/client.js';
import {
  createTestApp,
  resetState,
  type TestContext,
} from './support/test-app.js';
import {
  cookieFrom,
  setCookieLine,
  TestBrowser,
} from './support/test-browser.js';
import { createTestUser, TEST_PASSWORD } from './support/test-users.js';

const EMAIL = 'owner@example.com';
const ACCESS = 'realtia_at';
const REFRESH = 'realtia_rt';

describe('Sessions, tokens and sign-out (e2e)', () => {
  let context: TestContext;
  let browser: TestBrowser;
  let userId: string;

  beforeAll(async () => {
    context = await createTestApp();
  });

  beforeEach(async () => {
    await resetState(context);
    userId = await createTestUser(context.prisma, {
      email: EMAIL,
      role: UserRole.OWNER,
    });
    browser = await new TestBrowser(context.server).init();
  });

  afterAll(async () => {
    await context.app.close();
  });

  /** Calls /me with only the given access token as a cookie. */
  const meWithAccessToken = (token: string) =>
    request(context.server)
      .get('/api/auth/me')
      .set('Cookie', `${ACCESS}=${token}`);

  it('sets httpOnly, SameSite=Strict cookies scoped to the API', async () => {
    const response = await browser.signIn(EMAIL, TEST_PASSWORD).expect(200);

    expect(setCookieLine(response, ACCESS)).toMatch(
      /HttpOnly.*SameSite=Strict/,
    );
    expect(setCookieLine(response, ACCESS)).toContain('Path=/api;');
    expect(setCookieLine(response, REFRESH)).toContain('Path=/api/auth;');
    expect(response.body).not.toHaveProperty('accessToken');
    await browser.get('/api/auth/me').expect(200);
  });

  it('gives the same answer for an unknown email and a wrong password', async () => {
    const unknown = await browser
      .signIn('nobody@example.com', TEST_PASSWORD)
      .expect(401);
    const wrong = await browser
      .signIn(EMAIL, 'not-the-password-123')
      .expect(401);

    expect(unknown.body.code).toBe('AUTH_INVALID_CREDENTIALS');
    expect(wrong.body.code).toBe(unknown.body.code);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it('rejects state-changing requests without a matching CSRF token', async () => {
    const missing = await request(context.server)
      .post('/api/auth/sign-in')
      .send({ email: EMAIL, password: TEST_PASSWORD })
      .expect(403);
    expect(missing.body.code).toBe('AUTH_CSRF_INVALID');

    await request(context.server)
      .post('/api/auth/sign-in')
      .set('Cookie', 'realtia_csrf=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')
      .set('x-csrf-token', 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb')
      .send({ email: EMAIL, password: TEST_PASSWORD })
      .expect(403);
  });

  it('keeps admins and everyone else on their own sign-in page', async () => {
    await createTestUser(context.prisma, {
      email: 'admin@example.com',
      role: UserRole.ADMIN,
    });

    await browser.signIn('admin@example.com', TEST_PASSWORD).expect(401);
    await browser
      .signIn(EMAIL, TEST_PASSWORD, '/api/auth/admin/sign-in')
      .expect(401);
    const admin = await browser
      .signIn('admin@example.com', TEST_PASSWORD, '/api/auth/admin/sign-in')
      .expect(200);
    expect(admin.body.user.role).toBe('ADMIN');
  });

  it('rejects missing, tampered, expired and unsigned access tokens', async () => {
    const jwt = new JwtService();
    const secret = process.env.JWT_ACCESS_SECRET ?? '';
    const valid = await jwt.signAsync(
      { sub: userId, role: 'OWNER' },
      { secret },
    );
    const [header, , signature] = valid.split('.');
    const forgedPayload = Buffer.from(
      JSON.stringify({ sub: userId, role: 'ADMIN' }),
    ).toString('base64url');
    const unsigned = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${forgedPayload}.`;
    const expired = await jwt.signAsync(
      { sub: userId, role: 'OWNER', exp: Math.floor(Date.now() / 1000) - 60 },
      { secret },
    );

    await request(context.server).get('/api/auth/me').expect(401);
    await meWithAccessToken(`${header}.${forgedPayload}.${signature}`).expect(
      401,
    );
    await meWithAccessToken(unsigned).expect(401);
    await meWithAccessToken(expired).expect(401);
    await meWithAccessToken(valid).expect(200);
  });

  it('rotates the refresh token and revokes every session when an old one is reused', async () => {
    const signIn = await browser.signIn(EMAIL, TEST_PASSWORD).expect(200);
    const firstRefresh = cookieFrom(signIn, REFRESH);
    const refreshed = await browser.post('/api/auth/refresh').expect(200);
    expect(cookieFrom(refreshed, REFRESH)).not.toBe(firstRefresh);

    const reused = await request(context.server)
      .post('/api/auth/refresh')
      .set('Cookie', [`${REFRESH}=${firstRefresh}`, 'realtia_csrf=x'])
      .set('x-csrf-token', 'x')
      .expect(401);
    expect(reused.body.code).toBe('AUTH_SESSION_REVOKED');

    // The legitimate (newest) session is ended too.
    await browser.post('/api/auth/refresh').expect(401);
    expect(
      await context.prisma.refreshToken.count({ where: { revokedAt: null } }),
    ).toBe(0);
  });

  it('signs out: the refresh token stops working and cookies are cleared', async () => {
    const signIn = await browser.signIn(EMAIL, TEST_PASSWORD).expect(200);
    const refreshToken = cookieFrom(signIn, REFRESH);

    const signOut = await browser.post('/api/auth/sign-out').expect(204);
    expect(setCookieLine(signOut, ACCESS)).toMatch(/Expires=Thu, 01 Jan 1970/);

    await browser.get('/api/auth/me').expect(401);
    await request(context.server)
      .post('/api/auth/refresh')
      .set('Cookie', [`${REFRESH}=${refreshToken}`, 'realtia_csrf=x'])
      .set('x-csrf-token', 'x')
      .expect(401);
  });

  it('locks the email after repeated failures, even for the right password', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await browser.signIn(EMAIL, `wrong-password-${attempt}`).expect(401);
    }

    const locked = await browser.signIn(EMAIL, TEST_PASSWORD).expect(429);
    expect(locked.body.code).toBe('AUTH_TOO_MANY_ATTEMPTS');
  });

  it('cuts off a suspended user immediately', async () => {
    await browser.signIn(EMAIL, TEST_PASSWORD).expect(200);
    await context.prisma.user.update({
      where: { id: userId },
      data: { status: UserStatus.SUSPENDED },
    });

    await browser.get('/api/auth/me').expect(401);
    await browser.post('/api/auth/refresh').expect(401);
    const signIn = await browser.signIn(EMAIL, TEST_PASSWORD).expect(403);
    expect(signIn.body.code).toBe('AUTH_ACCOUNT_DISABLED');
  });
});
