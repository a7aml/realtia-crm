import {
  ClientStatus,
  DealStage,
  ListingType,
  OwnerType,
  PropertyStatus,
  UserRole,
} from '../src/generated/prisma/client.js';
import type { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../src/common/redis/redis.constants.js';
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
const A_EMAIL = 'agent.a@example.com';
const B_EMAIL = 'agent.b@example.com';

interface Group<T> {
  items: T[];
  total: number;
}
interface Result {
  clients: Group<{ id: string; name: string; agentName: string | null }>;
  owners: Group<{ id: string; name: string; propertyCount: number }>;
  properties: Group<{ id: string; title: string; shared: boolean }>;
  deals: Group<{ id: string; propertyTitle: string; clientName: string }>;
}

describe('Global search (e2e)', () => {
  let context: TestContext;
  let agentA: TestAgent;
  let agentB: TestAgent;
  let ids: Record<string, string>;

  beforeAll(async () => {
    context = await createTestApp();
  });

  afterAll(async () => {
    await context.app.close();
  });

  async function client(
    agent: TestAgent,
    first: string,
    last: string,
    contact: { email?: string; phone?: string } = {},
  ) {
    const row = await context.prisma.client.create({
      data: {
        leadSourceId: await testLeadSourceId(context.prisma),
        firstName: first,
        lastName: last,
        intent: 'BUY',
        status: ClientStatus.ACTIVE,
        assignedAgentId: agent.profileId,
        phone: contact.phone ?? null,
        email: contact.email ?? null,
      },
    });
    return row.id;
  }

  async function property(
    agent: TestAgent,
    ownerId: string,
    title: string,
    status: PropertyStatus,
    extra: { postalCode?: string } = {},
  ) {
    const row = await context.prisma.property.create({
      data: {
        ownerId,
        agentId: agent.profileId,
        title,
        listingType: ListingType.SALE,
        propertyType: 'CONDO',
        status,
        price: '1500000',
        currency: 'SGD',
        addressLine: '8 Marina Way',
        city: 'Singapore',
        district: 'Marina Bay',
        postalCode: extra.postalCode ?? null,
        country: 'SG',
      },
    });
    return row.id;
  }

  beforeEach(async () => {
    await resetState(context);
    await createTestUser(context.prisma, {
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
    });
    agentA = await createTestAgent(context.prisma, A_EMAIL);
    agentB = await createTestAgent(context.prisma, B_EMAIL);
    const ownerA = await context.prisma.owner.create({
      data: {
        type: OwnerType.BOTH,
        firstName: 'Marina',
        lastName: 'Tan',
        phone: '+6590001111',
        assignedAgentId: agentA.profileId,
      },
    });
    const ownerB = await context.prisma.owner.create({
      data: {
        type: OwnerType.BOTH,
        firstName: 'Marina',
        lastName: 'Ong',
        phone: '+6590002222',
        assignedAgentId: agentB.profileId,
      },
    });
    ids = {
      ownerA: ownerA.id,
      ownerB: ownerB.id,
      clientA: await client(agentA, 'Marina', 'Lee', {
        email: 'marina.lee@example.com',
        phone: '+6591234567',
      }),
      clientB: await client(agentB, 'Marina', 'Koh', {
        phone: '+6598887777',
      }),
      listingA: await property(
        agentA,
        ownerA.id,
        'Marina One loft',
        PropertyStatus.AVAILABLE,
        {
          postalCode: '018935',
        },
      ),
      draftB: await property(
        agentB,
        ownerB.id,
        'Marina draft',
        PropertyStatus.DRAFT,
      ),
      sharedB: await property(
        agentB,
        ownerB.id,
        'Marina Bay suite',
        PropertyStatus.AVAILABLE,
      ),
    };
    const deal = (agent: TestAgent, clientId: string, propertyId: string) =>
      context.prisma.deal.create({
        data: {
          clientId,
          propertyId,
          agentId: agent.profileId,
          dealType: ListingType.SALE,
          stage: DealStage.NEGOTIATION,
          currency: 'SGD',
          expectedValue: '1500000',
        },
      });
    // B's client on A's listing: A sees it as the listing agent.
    ids.dealOnA = (await deal(agentB, ids.clientB, ids.listingA)).id;
    ids.dealOfB = (await deal(agentB, ids.clientB, ids.sharedB)).id;
  });

  async function signIn(email: string): Promise<TestBrowser> {
    const browser = await new TestBrowser(context.server).init();
    const path =
      email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  }

  const search = async (browser: TestBrowser, q: string) =>
    (await browser.get(`/api/search?q=${encodeURIComponent(q)}`).expect(200))
      .body as Result;

  const idsOf = (group: Group<{ id: string }>) =>
    group.items.map((item) => item.id).sort();

  it('finds what an agent could open from their lists, and nothing else', async () => {
    const a = await signIn(A_EMAIL);
    const result = await search(a, 'marina');
    expect(idsOf(result.clients)).toEqual([ids.clientA]);
    expect(idsOf(result.owners)).toEqual([ids.ownerA]);
    // Own listing and B's shared one; never B's draft.
    expect(idsOf(result.properties)).toEqual(
      [ids.listingA, ids.sharedB].sort(),
    );
    expect(
      result.properties.items.find((item) => item.id === ids.sharedB)?.shared,
    ).toBe(true);
    // A deal on A's listing, not B's own deal elsewhere.
    expect(idsOf(result.deals)).toEqual([ids.dealOnA]);
    expect(result.clients.items[0].agentName).toBeNull();
  });

  it('finds everything for admins, with the agent’s name', async () => {
    const admin = await signIn(ADMIN_EMAIL);
    const result = await search(admin, 'marina');
    expect(result.clients.total).toBe(2);
    expect(result.owners.total).toBe(2);
    expect(result.properties.total).toBe(3);
    expect(result.deals.total).toBe(2);
    expect(result.clients.items.every((item) => item.agentName)).toBe(true);
  });

  it('matches email, phone in any format, postal code, and deal client names', async () => {
    const a = await signIn(A_EMAIL);
    expect(idsOf((await search(a, 'MARINA.LEE@')).clients)).toEqual([
      ids.clientA,
    ]);
    expect(idsOf((await search(a, '+65 9123-4567')).clients)).toEqual([
      ids.clientA,
    ]);
    expect(idsOf((await search(a, '9000 1111')).owners)).toEqual([ids.ownerA]);
    expect(idsOf((await search(a, '018935')).properties)).toEqual([
      ids.listingA,
    ]);
    expect(idsOf((await search(a, 'koh')).deals)).toEqual([ids.dealOnA]);
    const none = await search(a, '%%');
    expect(none.clients.total + none.properties.total).toBe(0);
  });

  it('never finds deleted records', async () => {
    const a = await signIn(A_EMAIL);
    await context.prisma.client.update({
      where: { id: ids.clientA },
      data: { deletedAt: new Date() },
    });
    expect((await search(a, 'marina lee')).clients.total).toBe(0);
  });

  it('shows 5 per type, best first, with the full count', async () => {
    const a = await signIn(A_EMAIL);
    for (let index = 0; index < 6; index += 1) {
      await client(agentA, `Zed${index}`, 'Marina', {
        phone: `+659777000${index}`,
      });
    }
    const result = await search(a, 'marina');
    expect(result.clients.items).toHaveLength(5);
    expect(result.clients.total).toBe(7);
    // "Marina Lee" starts with the text: first.
    expect(result.clients.items[0].name).toBe('Marina Lee');
  });

  it('needs 2 to 100 characters, staff only, and limits searches per user', async () => {
    const a = await signIn(A_EMAIL);
    await a.get('/api/search?q=m').expect(400);
    await a.get(`/api/search?q=${'x'.repeat(101)}`).expect(400);
    await createTestUser(context.prisma, { email: 'c@example.com' });
    const portal = await signIn('c@example.com');
    await portal.get('/api/search?q=marina').expect(403);

    // Fill this minute's count, then one more is refused.
    const window = Math.floor(Date.now() / 60_000);
    // The app's client adds the environment prefix, as the guard's does.
    const redis = context.app.get<Redis>(REDIS_CLIENT);
    await redis.set(`rate:search:${agentA.userId}:${window}`, '60');
    const refused = await a.get('/api/search?q=marina');
    if (Math.floor(Date.now() / 60_000) === window) {
      expect(refused.status).toBe(429);
      expect(refused.headers['retry-after']).toBeDefined();
      expect((refused.body as { code: string }).code).toBe(
        'COMMON_TOO_MANY_REQUESTS',
      );
    }
    // Another user is not affected.
    const b = await signIn(B_EMAIL);
    await b.get('/api/search?q=marina').expect(200);
  });
});
