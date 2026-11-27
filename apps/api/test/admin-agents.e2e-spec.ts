import { UserRole } from '../src/generated/prisma/client.js';
import {
  createTestApp,
  resetState,
  type TestContext,
} from './support/test-app.js';
import { TestBrowser } from './support/test-browser.js';
import { createTestUser, TEST_PASSWORD } from './support/test-users.js';

const ADMIN_EMAIL = 'admin@example.com';
const AGENT_EMAIL = 'agent@example.com';
const NEW_PASSWORD = 'amber-orchid-lantern-73';
const NEW_AGENT = {
  firstName: 'Marcus',
  lastName: 'Ng',
  email: 'Marcus.Ng@Example.com',
  phone: '+6591234504',
  licenseNumber: 'R045678D',
  saleCommissionRate: 2,
  rentalCommissionRate: 100,
};
const SAMPLE_ID = '0196a4b0-0000-7000-8000-000000000000';

/** Every admin endpoint with a request that would succeed for an admin. */
const ENDPOINTS: readonly (readonly [
  method: 'get' | 'post' | 'patch' | 'delete',
  path: string,
])[] = [
  ['get', '/api/admin/agents'],
  ['post', '/api/admin/agents'],
  ['get', `/api/admin/agents/${SAMPLE_ID}`],
  ['patch', `/api/admin/agents/${SAMPLE_ID}`],
  ['post', `/api/admin/agents/${SAMPLE_ID}/reset-password`],
  ['get', `/api/admin/agents/${SAMPLE_ID}/open-records`],
  ['post', `/api/admin/agents/${SAMPLE_ID}/suspend`],
  ['post', `/api/admin/agents/${SAMPLE_ID}/reactivate`],
  ['delete', `/api/admin/agents/${SAMPLE_ID}`],
  ...[
    'kpis',
    'pipeline',
    'revenue-trend',
    'top-agents',
    'lead-sources',
    'commissions',
    'activity',
  ].map((section) => ['get', `/api/admin/dashboard/${section}`] as const),
];

describe('Admin: agents management (e2e)', () => {
  let context: TestContext;

  beforeAll(async () => {
    context = await createTestApp();
  });

  afterAll(async () => {
    await context.app.close();
  });

  beforeEach(async () => {
    await resetState(context);
    await createTestUser(context.prisma, {
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
    });
  });

  const browser = () => new TestBrowser(context.server).init();

  async function signedInAdmin(): Promise<TestBrowser> {
    const admin = await browser();
    await admin
      .signIn(ADMIN_EMAIL, TEST_PASSWORD, '/api/auth/admin/sign-in')
      .expect(200);
    return admin;
  }

  async function createAgent(admin: TestBrowser) {
    const response = await admin.post('/api/admin/agents', NEW_AGENT);
    expect(response.status).toBe(201);
    return response.body as {
      agent: { id: string; email: string; mustChangePassword: boolean };
      temporaryPassword: string;
    };
  }

  describe('access', () => {
    it.each(ENDPOINTS)(
      '%s %s answers 401 without a session',
      async (method, path) => {
        const anonymous = await browser();
        const response = await anonymous[method](path);
        expect(response.status).toBe(401);
      },
    );

    it.each(ENDPOINTS)(
      '%s %s answers 403 for an agent',
      async (method, path) => {
        await createTestUser(context.prisma, {
          email: AGENT_EMAIL,
          role: UserRole.AGENT,
        });
        const agent = await browser();
        await agent.signIn(AGENT_EMAIL, TEST_PASSWORD).expect(200);

        const response = await agent[method](path);

        expect(response.status).toBe(403);
        expect(response.body.code).toBe('AUTH_FORBIDDEN');
      },
    );

    it('answers 200 to an admin on every read endpoint', async () => {
      const admin = await signedInAdmin();
      const { agent } = await createAgent(admin);
      const reads = ENDPOINTS.filter(([method]) => method === 'get').map(
        ([, path]) => path.replace(SAMPLE_ID, agent.id),
      );

      for (const path of reads) {
        const response = await admin.get(path);
        expect({ path, status: response.status }).toEqual({
          path,
          status: 200,
        });
      }
    });
  });

  it('create → first sign-in → forced password change → access', async () => {
    const admin = await signedInAdmin();
    const { agent, temporaryPassword } = await createAgent(admin);
    expect(agent.email).toBe('marcus.ng@example.com');
    expect(agent.mustChangePassword).toBe(true);
    expect(JSON.stringify(agent)).not.toContain('passwordHash');

    const newAgent = await browser();
    const signIn = await newAgent
      .signIn('marcus.ng@example.com', temporaryPassword)
      .expect(200);
    expect(signIn.body.user.mustChangePassword).toBe(true);

    // Until the password is changed, only /me and change-password work.
    const blocked = await newAgent.get('/api/admin/dashboard/kpis');
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('AUTH_PASSWORD_CHANGE_REQUIRED');
    await newAgent.get('/api/auth/me').expect(200);

    await newAgent
      .post('/api/auth/change-password', {
        currentPassword: temporaryPassword,
        newPassword: temporaryPassword,
      })
      .expect(400);
    const changed = await newAgent
      .post('/api/auth/change-password', {
        currentPassword: temporaryPassword,
        newPassword: NEW_PASSWORD,
      })
      .expect(200);
    expect(changed.body.user.mustChangePassword).toBe(false);

    // The gate is lifted: what's left is the normal role check.
    const after = await newAgent.get('/api/admin/dashboard/kpis');
    expect(after.body.code).toBe('AUTH_FORBIDDEN');
    const me = await newAgent.get('/api/auth/me').expect(200);
    expect(me.body.user.mustChangePassword).toBe(false);
  });

  it('sorts by the full name in both directions', async () => {
    const admin = await signedInAdmin();
    for (const [index, [firstName, lastName]] of [
      ['Zara', 'Adams'],
      ['Amy', 'Zhou'],
    ].entries()) {
      await admin
        .post('/api/admin/agents', {
          ...NEW_AGENT,
          firstName,
          lastName,
          email: `sort${index}@example.com`,
          licenseNumber: `RS0000${index}`,
        })
        .expect(201);
    }
    const names = async (order: string) => {
      const response = await admin
        .get(`/api/admin/agents?sort=name&order=${order}`)
        .expect(200);
      return (response.body as { items: { firstName: string }[] }).items.map(
        ({ firstName }) => firstName,
      );
    };

    expect(await names('asc')).toEqual(['Amy', 'Zara']);
    expect(await names('desc')).toEqual(['Zara', 'Amy']);
  });

  it('rejects a duplicate email regardless of case', async () => {
    const admin = await signedInAdmin();
    await createAgent(admin);

    const response = await admin.post('/api/admin/agents', {
      ...NEW_AGENT,
      email: 'MARCUS.NG@example.com',
      licenseNumber: 'R999999Z',
    });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('AGENT_EMAIL_TAKEN');
  });

  it('suspend ends the agent’s session; reactivate lets them back in', async () => {
    const admin = await signedInAdmin();
    const { agent, temporaryPassword } = await createAgent(admin);
    const agentBrowser = await browser();
    await agentBrowser
      .signIn('marcus.ng@example.com', temporaryPassword)
      .expect(200);
    await agentBrowser.get('/api/auth/me').expect(200);

    const openRecords = await admin
      .get(`/api/admin/agents/${agent.id}/open-records`)
      .expect(200);
    expect(openRecords.body).toMatchObject({ clients: 0, deals: 0 });
    const suspended = await admin
      .post(`/api/admin/agents/${agent.id}/suspend`)
      .expect(200);
    expect(suspended.body.status).toBe('SUSPENDED');

    await agentBrowser.get('/api/auth/me').expect(401);
    await agentBrowser.post('/api/auth/refresh').expect(401);
    const again = await browser();
    const refused = await again.signIn(
      'marcus.ng@example.com',
      temporaryPassword,
    );
    expect(refused.status).toBe(403);
    expect(refused.body.code).toBe('AUTH_ACCOUNT_DISABLED');

    await admin.post(`/api/admin/agents/${agent.id}/reactivate`).expect(200);
    await again.signIn('marcus.ng@example.com', temporaryPassword).expect(200);
  });

  it('reset password issues a new temporary password and ends sessions', async () => {
    const admin = await signedInAdmin();
    const { agent, temporaryPassword } = await createAgent(admin);
    const agentBrowser = await browser();
    await agentBrowser
      .signIn('marcus.ng@example.com', temporaryPassword)
      .expect(200);

    const reset = await admin
      .post(`/api/admin/agents/${agent.id}/reset-password`, {})
      .expect(200);

    expect(reset.body.temporaryPassword).not.toBe(temporaryPassword);
    // The refresh token is revoked; the short-lived access token can only
    // reach the password-change routes now.
    const blocked = await agentBrowser.get('/api/admin/dashboard/kpis');
    expect(blocked.body.code).toBe('AUTH_PASSWORD_CHANGE_REQUIRED');
    await agentBrowser.post('/api/auth/refresh').expect(401);
  });

  it('deletes an agent who never signed in, refuses one who has', async () => {
    const admin = await signedInAdmin();
    const { agent, temporaryPassword } = await createAgent(admin);
    const agentBrowser = await browser();
    await agentBrowser
      .signIn('marcus.ng@example.com', temporaryPassword)
      .expect(200);

    const refused = await admin.delete(`/api/admin/agents/${agent.id}`);
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe('AGENT_HAS_HISTORY');

    const second = await admin
      .post('/api/admin/agents', {
        ...NEW_AGENT,
        email: 'unused@example.com',
        licenseNumber: 'R111111A',
      })
      .expect(201);
    await admin.delete(`/api/admin/agents/${second.body.agent.id}`).expect(204);
    await admin.get(`/api/admin/agents/${second.body.agent.id}`).expect(404);
  });

  it('audits every write without passwords', async () => {
    const admin = await signedInAdmin();
    const { agent, temporaryPassword } = await createAgent(admin);
    await admin.post(`/api/admin/agents/${agent.id}/reset-password`, {});

    const logs = await context.prisma.auditLog.findMany({
      where: { entityId: agent.id },
      orderBy: { createdAt: 'asc' },
    });

    expect(logs.map(({ action }) => action)).toEqual([
      'agent.created',
      'agent.password_reset',
    ]);
    expect(logs.every(({ requestId }) => requestId)).toBe(true);
    expect(JSON.stringify(logs)).not.toContain(temporaryPassword);
  });
});
