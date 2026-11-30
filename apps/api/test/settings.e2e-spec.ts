import {
  DealStage,
  ListingType,
  OwnerType,
  UserRole,
} from '../src/generated/prisma/client.js';
import { testLeadSourceId } from './support/lead-source.js';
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

const ADMIN_EMAIL = 'admin@example.com';
const OTHER_ADMIN_EMAIL = 'admin2@example.com';
const AGENT_EMAIL = 'agent@example.com';
const DAY_MS = 86_400_000;

interface Settings {
  name: string;
  branchName: string | null;
  defaultSaleCommissionRate: string;
  defaultRentalCommissionRate: string;
  stuckDealDays: number;
  currency: string;
  timeZone: string;
  version: number;
  updatedByName: string | null;
}

describe('Agency settings (e2e)', () => {
  let context: TestContext;
  let agent: TestAgent;
  let admin: TestBrowser;

  beforeAll(async () => {
    context = await createTestApp();
  });

  afterAll(async () => {
    await context.app.close();
  });

  const signIn = async (email: string) => {
    const browser = await new TestBrowser(context.server).init();
    const path = email.startsWith('admin')
      ? '/api/auth/admin/sign-in'
      : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  };

  beforeEach(async () => {
    await resetState(context);
    await createTestUser(context.prisma, {
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
    });
    await createTestUser(context.prisma, {
      email: OTHER_ADMIN_EMAIL,
      role: UserRole.ADMIN,
    });
    agent = await createTestAgent(context.prisma, AGENT_EMAIL);
    admin = await signIn(ADMIN_EMAIL);
  });

  const read = async (browser = admin) => {
    const response = await browser.get('/api/admin/settings');
    expect(response.status).toBe(200);
    return response.body as Settings;
  };

  const form = (settings: Settings, changes: Record<string, unknown> = {}) => ({
    version: settings.version,
    name: settings.name,
    branchName: settings.branchName,
    defaultSaleCommissionRate: Number(settings.defaultSaleCommissionRate),
    defaultRentalCommissionRate: Number(settings.defaultRentalCommissionRate),
    stuckDealDays: settings.stuckDealDays,
    ...changes,
  });

  it('is created on first use from the configuration (§2)', async () => {
    expect(await context.prisma.agencySettings.count()).toBe(0);
    const settings = await read();
    expect(settings).toMatchObject({
      name: 'Realtia',
      branchName: null,
      defaultSaleCommissionRate: '2.00',
      defaultRentalCommissionRate: '100.00',
      stuckDealDays: 14,
      currency: 'SGD',
      timeZone: 'Asia/Singapore',
      version: 1,
    });
    expect(await context.prisma.agencySettings.count()).toBe(1);
  });

  it('is edited by admins only; agents read just the name (§1)', async () => {
    const asAgent = await signIn(AGENT_EMAIL);
    expect((await asAgent.get('/api/admin/settings')).status).toBe(403);
    expect(
      (await asAgent.put('/api/admin/settings', form(await read()))).status,
    ).toBe(403);
    const agency = await asAgent.get('/api/agency');
    expect(agency.status).toBe(200);
    expect(agency.body).toEqual({ name: 'Realtia', branchName: null });
    const anonymous = await new TestBrowser(context.server).init();
    expect((await anonymous.get('/api/agency')).status).toBe(401);
  });

  it('saves every field, audits only the changes, and shows them at once (§4)', async () => {
    const before = await read();
    const response = await admin.put(
      '/api/admin/settings',
      form(before, {
        name: '  Realtia Demo Realty ',
        branchName: 'Orchard Branch',
        defaultSaleCommissionRate: 2.5,
      }),
    );
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      name: 'Realtia Demo Realty',
      branchName: 'Orchard Branch',
      defaultSaleCommissionRate: '2.50',
      version: 2,
      updatedByName: 'Test User',
    });
    // The cache was cleared: the next read and the agency name are current.
    expect((await read()).version).toBe(2);
    const asAgent = await signIn(AGENT_EMAIL);
    expect((await asAgent.get('/api/agency')).body).toEqual({
      name: 'Realtia Demo Realty',
      branchName: 'Orchard Branch',
    });

    const audit = await context.prisma.auditLog.findFirstOrThrow({
      where: { action: 'settings.updated' },
    });
    expect(audit).toMatchObject({
      entityType: 'AgencySettings',
      entityId: null,
    });
    expect(audit.changes).toEqual({
      before: {
        name: 'Realtia',
        branchName: null,
        defaultSaleCommissionRate: '2.00',
      },
      after: {
        name: 'Realtia Demo Realty',
        branchName: 'Orchard Branch',
        defaultSaleCommissionRate: '2.50',
      },
    });
  });

  it('changes nothing and audits nothing when nothing changed', async () => {
    const before = await read();
    const response = await admin.put('/api/admin/settings', form(before));
    expect(response.body.version).toBe(before.version);
    expect(
      await context.prisma.auditLog.count({
        where: { action: 'settings.updated' },
      }),
    ).toBe(0);
  });

  it('refuses the second of two saves from the same version (§4)', async () => {
    const other = await signIn(OTHER_ADMIN_EMAIL);
    const loaded = await read();
    await admin
      .put('/api/admin/settings', form(loaded, { stuckDealDays: 21 }))
      .expect(200);

    const late = await other.put(
      '/api/admin/settings',
      form(loaded, { name: 'Overwritten' }),
    );
    expect(late.status).toBe(409);
    expect(late.body.code).toBe('SETTINGS_STALE');
    expect(await read()).toMatchObject({ name: 'Realtia', stuckDealDays: 21 });
  });

  it('validates every field and refuses currency and time zone (§2)', async () => {
    const settings = await read();
    for (const changes of [
      { name: 'X' },
      { name: 'x'.repeat(101) },
      { branchName: 'x'.repeat(101) },
      { defaultSaleCommissionRate: -1 },
      { defaultSaleCommissionRate: 100.01 },
      { defaultRentalCommissionRate: 2.555 },
      { stuckDealDays: 0 },
      { stuckDealDays: 91 },
      { stuckDealDays: 7.5 },
      { currency: 'USD' },
      { timeZone: 'UTC' },
      { version: undefined },
    ]) {
      const response = await admin.put(
        '/api/admin/settings',
        form(settings, changes),
      );
      expect(response.status, JSON.stringify(changes)).toBe(400);
    }
    expect((await read()).version).toBe(1);
  });

  it('applies a new stuck threshold to the pipeline report at once (§3)', async () => {
    const owner = await context.prisma.owner.create({
      data: {
        type: OwnerType.SELLER,
        firstName: 'O',
        lastName: 'W',
        phone: '+6590000001',
      },
    });
    const property = await context.prisma.property.create({
      data: {
        ownerId: owner.id,
        agentId: agent.profileId,
        title: 'Quiet Deal',
        listingType: ListingType.SALE,
        propertyType: 'CONDO',
        price: 1_000_000,
        currency: 'SGD',
        addressLine: '1 Road',
        city: 'Singapore',
        country: 'SG',
      },
    });
    const client = await context.prisma.client.create({
      data: {
        firstName: 'C',
        lastName: 'L',
        phone: '+6591000001',
        intent: 'BUY',
        assignedAgentId: agent.profileId,
        leadSourceId: await testLeadSourceId(context.prisma),
      },
    });
    await context.prisma.deal.create({
      data: {
        clientId: client.id,
        propertyId: property.id,
        agentId: agent.profileId,
        dealType: ListingType.SALE,
        stage: DealStage.VIEWING,
        expectedValue: 1_000_000,
        currency: 'SGD',
        stageChangedAt: new Date(Date.now() - 10 * DAY_MS),
      },
    });
    const stuck = async () =>
      (await admin.get('/api/reports/pipeline')).body.summary
        .stuckDeals as number;

    expect(await stuck()).toBe(0);
    await admin
      .put('/api/admin/settings', form(await read(), { stuckDealDays: 7 }))
      .expect(200);
    expect(await stuck()).toBe(1);
  });
});
