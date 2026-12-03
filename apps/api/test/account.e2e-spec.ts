import { UserRole } from '../src/generated/prisma/client.js';
import { MediaQueueService } from '../src/common/storage/media-queue.service.js';
import { StorageService } from '../src/common/storage/storage.service.js';
import { FakeStorage } from './support/fake-storage.js';
import {
  createTestApp,
  resetState,
  type TestContext,
} from './support/test-app.js';
import { TestBrowser } from './support/test-browser.js';
import {
  createTestAgent,
  createTestUser,
  type TestAgent,
  TEST_PASSWORD,
} from './support/test-users.js';

const AGENT_EMAIL = 'agent@example.com';
const OTHER_EMAIL = 'other@example.com';
const ADMIN_EMAIL = 'admin@example.com';
const NEW_PASSWORD = 'calm-harbour-maple-2027';
const MB = 1024 * 1024;

interface AccountBody {
  id: string;
  email: string;
  role: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  avatarUrl: string | null;
  agent: {
    licenseNumber: string | null;
    saleCommissionRate: string | null;
    rentalCommissionRate: string | null;
  } | null;
}

interface SessionBody {
  id: string;
  device: string;
  current: boolean;
}

describe('Account (e2e)', () => {
  let context: TestContext;
  const storage = new FakeStorage();
  const enqueueAssetDeletion = vi.fn();
  let agent: TestAgent;
  let adminId: string;

  beforeAll(async () => {
    context = await createTestApp([
      { token: StorageService, value: storage },
      { token: MediaQueueService, value: { enqueueAssetDeletion } },
    ]);
  });

  afterAll(async () => {
    await context.app.close();
  });

  beforeEach(async () => {
    await resetState(context);
    storage.reset();
    enqueueAssetDeletion.mockReset();
    agent = await createTestAgent(context.prisma, AGENT_EMAIL);
    await context.prisma.user.update({
      where: { id: agent.userId },
      data: { phone: '+65 9123 4501' },
    });
    await context.prisma.agentProfile.update({
      where: { id: agent.profileId },
      data: {
        licenseNumber: 'R012345A',
        saleCommissionRate: '2.00',
        rentalCommissionRate: '100.00',
      },
    });
    await createTestAgent(context.prisma, OTHER_EMAIL);
    adminId = await createTestUser(context.prisma, {
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
    });
  });

  const signIn = async (
    email = AGENT_EMAIL,
    userAgent = 'Mozilla/5.0 (Windows NT 10.0) Chrome/157.0 Safari/537.36 Edg/157.0',
  ) => {
    const browser = await new TestBrowser(context.server).init();
    const path = email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : undefined;
    await browser
      .signIn(email, TEST_PASSWORD, path)
      .set('user-agent', userAgent)
      .expect(200);
    return browser;
  };

  /** Account actions only (sign-ins are recorded too, audit-log.md §2). */
  const auditActions = async (userId: string) =>
    (
      await context.prisma.auditLog.findMany({
        where: { entityId: userId, action: { startsWith: 'account.' } },
        orderBy: { createdAt: 'asc' },
      })
    ).map((row) => row.action);

  describe('profile (account.md §2)', () => {
    it('shows an agent their profile with read-only agent fields', async () => {
      const browser = await signIn();
      const response = await browser.get('/api/account');

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        email: AGENT_EMAIL,
        role: 'AGENT',
        phone: '+65 9123 4501',
        avatarUrl: null,
        agent: {
          licenseNumber: 'R012345A',
          saleCommissionRate: '2.00',
          rentalCommissionRate: '100.00',
        },
      });
      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    });

    it('hides the agent fields from an admin', async () => {
      const browser = await signIn(ADMIN_EMAIL);
      const body = (await browser.get('/api/account')).body as AccountBody;
      expect(body).toMatchObject({ id: adminId, role: 'ADMIN', agent: null });
    });

    it('lets a user change their name and phone, and audits only what changed', async () => {
      const browser = await signIn();
      const response = await browser.patch('/api/account', {
        firstName: '  Sarah ',
        phone: '+65 8000 1111',
      });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        firstName: 'Sarah',
        lastName: 'User',
        phone: '+65 8000 1111',
      });
      const row = await context.prisma.auditLog.findFirstOrThrow({
        where: { action: 'account.updated', entityId: agent.userId },
      });
      expect(row.changes).toEqual({
        before: { firstName: 'Test', phone: '+65 9123 4501' },
        after: { firstName: 'Sarah', phone: '+65 8000 1111' },
      });
    });

    it('refuses email, role, status and commission changes', async () => {
      const browser = await signIn();
      for (const field of [
        { email: 'new@example.com' },
        { role: 'ADMIN' },
        { status: 'SUSPENDED' },
        { saleCommissionRate: '5.00' },
        { licenseNumber: 'X' },
      ]) {
        expect((await browser.patch('/api/account', field)).status).toBe(400);
      }
      const user = await context.prisma.user.findUniqueOrThrow({
        where: { id: agent.userId },
      });
      expect(user).toMatchObject({ email: AGENT_EMAIL, role: 'AGENT' });
    });

    it('keeps an agent’s phone but lets an admin clear theirs', async () => {
      const asAgent = await signIn();
      const cleared = await asAgent.patch('/api/account', { phone: '' });
      expect(cleared.status).toBe(400);
      expect(cleared.body.code).toBe('ACCOUNT_PHONE_REQUIRED');

      const asAdmin = await signIn(ADMIN_EMAIL);
      await asAdmin
        .patch('/api/account', { phone: '+65 6000 0000' })
        .expect(200);
      const response = await asAdmin.patch('/api/account', { phone: null });
      expect(response.status).toBe(200);
      expect(response.body.phone).toBeNull();
    });

    it('rejects empty names and bad phones', async () => {
      const browser = await signIn();
      expect(
        (await browser.patch('/api/account', { firstName: ' ' })).status,
      ).toBe(400);
      expect(
        (await browser.patch('/api/account', { phone: 'call me' })).status,
      ).toBe(400);
    });

    it('is open to portal users too (client-portal.md §2), not to visitors', async () => {
      await createTestUser(context.prisma, { email: 'client@example.com' });
      const client = await signIn('client@example.com');
      expect((await client.get('/api/account')).status).toBe(200);
      // Avatars stay staff only.
      expect((await client.post('/api/account/avatar/upload')).status).toBe(
        403,
      );
      const anonymous = await new TestBrowser(context.server).init();
      expect((await anonymous.get('/api/account')).status).toBe(401);
    });
  });

  describe('avatar (account.md §2)', () => {
    const upload = async (browser: TestBrowser, bytes = MB) => {
      const ticket = await browser.post('/api/account/avatar/upload');
      expect(ticket.status).toBe(201);
      const key = ticket.body.storageKey as string;
      expect(key).toContain(`/avatars/${agent.userId}/`);
      storage.upload(key, { bytes });
      return key;
    };

    it('sets, replaces and removes the photo; old files go to the queue', async () => {
      const browser = await signIn();
      const first = await upload(browser);
      const set = await browser.put('/api/account/avatar', {
        storageKey: first,
      });
      expect(set.status).toBe(200);
      expect(set.body.avatarUrl).toContain(first);

      // Confirming the same file again changes nothing.
      await browser
        .put('/api/account/avatar', { storageKey: first })
        .expect(200);
      expect(enqueueAssetDeletion).not.toHaveBeenCalled();

      const second = await upload(browser);
      await browser
        .put('/api/account/avatar', { storageKey: second })
        .expect(200);
      expect(enqueueAssetDeletion).toHaveBeenCalledWith(
        first,
        expect.anything(),
      );

      const removed = await browser.delete('/api/account/avatar');
      expect(removed.status).toBe(200);
      expect(removed.body.avatarUrl).toBeNull();
      expect(enqueueAssetDeletion).toHaveBeenCalledWith(
        second,
        expect.anything(),
      );
      expect(await auditActions(agent.userId)).toEqual([
        'account.avatar_changed',
        'account.avatar_changed',
        'account.avatar_removed',
      ]);
    });

    it('refuses a photo over 5 MB and removes it from storage', async () => {
      const browser = await signIn();
      const key = await upload(browser, 6 * MB);
      const response = await browser.put('/api/account/avatar', {
        storageKey: key,
      });
      expect(response.status).toBe(400);
      expect(response.body.code).toBe('STORAGE_FILE_TOO_LARGE');
      expect(response.body.message).toContain('5 MB');
      expect(enqueueAssetDeletion).toHaveBeenCalledWith(key, expect.anything());
    });

    it('refuses a file from someone else’s folder or one never uploaded', async () => {
      const browser = await signIn();
      const other = await signIn(OTHER_EMAIL);
      const theirs = (await other.post('/api/account/avatar/upload')).body
        .storageKey as string;
      storage.upload(theirs);
      const stolen = await browser.put('/api/account/avatar', {
        storageKey: theirs,
      });
      expect(stolen.status).toBe(400);
      expect(stolen.body.code).toBe('STORAGE_UPLOAD_NOT_FOUND');

      const ticket = await browser.post('/api/account/avatar/upload');
      const missing = await browser.put('/api/account/avatar', {
        storageKey: ticket.body.storageKey as string,
      });
      expect(missing.body.code).toBe('STORAGE_UPLOAD_NOT_FOUND');
    });
  });

  describe('password (account.md §3)', () => {
    it('signs out other sessions, keeps this one, and audits the change', async () => {
      const here = await signIn();
      const elsewhere = await signIn();

      const response = await here.post('/api/auth/change-password', {
        currentPassword: TEST_PASSWORD,
        newPassword: NEW_PASSWORD,
      });

      expect(response.status).toBe(200);
      expect((await here.get('/api/account')).status).toBe(200);
      expect((await here.post('/api/auth/refresh')).status).toBe(200);
      expect((await elsewhere.post('/api/auth/refresh')).status).toBe(401);
      expect(await auditActions(agent.userId)).toContain(
        'account.password_changed',
      );
    });

    it('counts a wrong current password toward the sign-in lockout', async () => {
      const browser = await signIn();
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const wrong = await browser.post('/api/auth/change-password', {
          currentPassword: 'not-my-password',
          newPassword: NEW_PASSWORD,
        });
        expect(wrong.body.code).toBe('AUTH_CURRENT_PASSWORD_INVALID');
      }

      const locked = await browser.post('/api/auth/change-password', {
        currentPassword: TEST_PASSWORD,
        newPassword: NEW_PASSWORD,
      });
      expect(locked.status).toBe(429);
      expect(locked.body.code).toBe('AUTH_TOO_MANY_ATTEMPTS');
      const fresh = await new TestBrowser(context.server).init();
      const signIn429 = await fresh.signIn(AGENT_EMAIL, TEST_PASSWORD);
      expect(signIn429.status).toBe(429);
    });
  });

  describe('sessions (account.md §4)', () => {
    it('lists the user’s devices and marks this one', async () => {
      const here = await signIn();
      await signIn(
        AGENT_EMAIL,
        'Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) Version/19.1 Mobile/15E148 Safari/604.1',
      );
      await signIn(OTHER_EMAIL);

      const response = await here.get('/api/auth/sessions');
      expect(response.status).toBe(200);
      const sessions = response.body as SessionBody[];
      expect(sessions).toHaveLength(2);
      expect(sessions.filter((session) => session.current)).toHaveLength(1);
      expect(sessions.map((session) => session.device).sort()).toEqual([
        'Edge on Windows',
        'Safari on iOS',
      ]);
    });

    it('signs out one other session', async () => {
      const here = await signIn();
      const phone = await signIn();
      const other = (
        (await here.get('/api/auth/sessions')).body as SessionBody[]
      ).find((session) => !session.current);

      const response = await here.delete(`/api/auth/sessions/${other!.id}`);
      expect(response.status).toBe(200);
      expect((await phone.post('/api/auth/refresh')).status).toBe(401);
      expect((await here.post('/api/auth/refresh')).status).toBe(200);
      expect(await auditActions(agent.userId)).toContain(
        'account.sessions_revoked',
      );

      const again = await here.delete(`/api/auth/sessions/${other!.id}`);
      expect(again.status).toBe(404);
      expect(again.body.code).toBe('ACCOUNT_SESSION_NOT_FOUND');
    });

    it('signs out every other session at once', async () => {
      const here = await signIn();
      const second = await signIn();
      const third = await signIn();

      const response = await here.post('/api/auth/sessions/revoke-others');
      expect(response.body).toEqual({ revoked: 2 });
      expect((await second.post('/api/auth/refresh')).status).toBe(401);
      expect((await third.post('/api/auth/refresh')).status).toBe(401);
      const left = (await here.get('/api/auth/sessions')).body as SessionBody[];
      expect(left).toHaveLength(1);
      expect(left[0]?.current).toBe(true);
    });

    it('cannot touch another user’s session', async () => {
      const here = await signIn();
      const other = await signIn(OTHER_EMAIL);
      const theirs = (
        (await other.get('/api/auth/sessions')).body as SessionBody[]
      )[0];

      const response = await here.delete(`/api/auth/sessions/${theirs.id}`);
      expect(response.status).toBe(404);
      expect((await other.post('/api/auth/refresh')).status).toBe(200);
    });
  });
});
