import {
  ClientStatus,
  ListingType,
  OwnerType,
  PropertyStatus,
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

const A_EMAIL = 'agent.a@example.com';
const B_EMAIL = 'agent.b@example.com';
const NEW_PASSWORD = 'calm-harbour-window-77';
const DAY_MS = 86_400_000;

interface Card {
  id: string;
  title: string;
  street: string;
  available: boolean;
  agent: { name: string } | null;
}
interface Viewing {
  id: string;
  status: string;
  agentName: string;
  canCancel: boolean;
}

/** A weekday morning, `days` from now, on the hour (no clash with others). */
const slot = (days: number, hour = 2) => {
  const date = new Date(Date.now() + days * DAY_MS);
  date.setUTCHours(hour, 0, 0, 0);
  return date.toISOString();
};

describe('Client portal, part 1 (e2e)', () => {
  let context: TestContext;
  let agentA: TestAgent;
  let agentB: TestAgent;
  let ids: { available: string; draft: string; listingOfB: string };

  beforeAll(async () => {
    context = await createTestApp();
  });

  afterAll(async () => {
    await context.app.close();
  });

  async function listing(
    agent: TestAgent,
    ownerId: string,
    title: string,
    status: PropertyStatus,
    extra: object = {},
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
        addressLine: '8 Marina Way #12-03',
        city: 'Singapore',
        district: 'Marina Bay',
        country: 'SG',
        bedrooms: 3,
        publishedAt: new Date(),
        ...extra,
      },
    });
    return row.id;
  }

  beforeEach(async () => {
    await resetState(context);
    await testLeadSourceId(context.prisma);
    for (const name of ['Website', 'Other']) {
      await context.prisma.leadSource.upsert({
        where: { name },
        create: { name, sortOrder: 9 },
        update: {},
      });
    }
    agentA = await createTestAgent(context.prisma, A_EMAIL);
    agentB = await createTestAgent(context.prisma, B_EMAIL);
    const owner = await context.prisma.owner.create({
      data: {
        type: OwnerType.SELLER,
        firstName: 'Secret',
        lastName: 'Owner',
        phone: '+6590000101',
        email: 'owner.secret@example.com',
        assignedAgentId: agentA.profileId,
      },
    });
    ids = {
      available: await listing(
        agentA,
        owner.id,
        'Marina loft',
        PropertyStatus.AVAILABLE,
      ),
      draft: await listing(
        agentA,
        owner.id,
        'Hidden draft',
        PropertyStatus.DRAFT,
      ),
      listingOfB: await listing(
        agentB,
        owner.id,
        'B listing',
        PropertyStatus.AVAILABLE,
        {
          listingType: ListingType.RENT,
          price: '4500',
          bedrooms: 1,
        },
      ),
    };
  });

  /** Signs up through the API, as the web app does. */
  async function signUp(email: string, firstName = 'Clara') {
    const browser = await new TestBrowser(context.server).init();
    const response = await browser.post('/api/auth/sign-up', {
      email,
      password: NEW_PASSWORD,
      firstName,
      lastName: 'Lee',
      role: 'CLIENT',
    });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return browser;
  }

  async function signIn(email: string) {
    const browser = await new TestBrowser(context.server).init();
    await browser.signIn(email, TEST_PASSWORD).expect(200);
    return browser;
  }

  describe('sign-up', () => {
    it('creates a linked LEAD with no agent, from the website', async () => {
      await signUp('clara@example.com');
      const client = await context.prisma.client.findFirstOrThrow({
        where: { email: 'clara@example.com' },
        include: { leadSource: true, user: true },
      });
      expect(client).toMatchObject({
        status: ClientStatus.LEAD,
        assignedAgentId: null,
        firstName: 'Clara',
      });
      expect(client.leadSource.name).toBe('Website');
      expect(client.user?.email).toBe('clara@example.com');
      const audit = await context.prisma.auditLog.findFirstOrThrow({
        where: { action: 'client.created', entityId: client.id },
      });
      expect(audit.actorId).toBe(client.userId);
    });

    it('links an agent’s existing record with the same email instead', async () => {
      const existing = await context.prisma.client.create({
        data: {
          leadSourceId: await testLeadSourceId(context.prisma),
          firstName: 'Clara',
          lastName: 'Lee',
          email: 'CLARA@example.com',
          intent: 'RENT',
          status: ClientStatus.ACTIVE,
          assignedAgentId: agentA.profileId,
        },
      });
      await signUp('clara@example.com');
      expect(await context.prisma.client.count()).toBe(1);
      const linked = await context.prisma.client.findUniqueOrThrow({
        where: { id: existing.id },
      });
      expect(linked.userId).not.toBeNull();
      expect(linked.assignedAgentId).toBe(agentA.profileId);
    });

    it('gives owners no client record', async () => {
      const browser = await new TestBrowser(context.server).init();
      await browser
        .post('/api/auth/sign-up', {
          email: 'owen@example.com',
          password: NEW_PASSWORD,
          firstName: 'Owen',
          lastName: 'Ng',
          role: 'OWNER',
        })
        .expect(201);
      expect(await context.prisma.client.count()).toBe(0);
    });
  });

  describe('public listings', () => {
    it('shows available listings to anyone, without owner or unit', async () => {
      const anonymous = await new TestBrowser(context.server).init();
      const page = (await anonymous.get('/api/public/listings').expect(200))
        .body as { items: Card[]; total: number };
      expect(page.items.map((item) => item.title).sort()).toEqual([
        'B listing',
        'Marina loft',
      ]);
      expect(page.items[0].street).toBe('8 Marina Way');
      const text = JSON.stringify(page);
      expect(text).not.toContain('Secret');
      expect(text).not.toContain('owner.secret');
      expect(text).not.toContain('#12-03');

      const detail = (
        await anonymous.get(`/api/public/listings/${ids.available}`).expect(200)
      ).body as Card & { photos: unknown[] };
      expect(detail).toMatchObject({ title: 'Marina loft', available: true });
      expect(JSON.stringify(detail)).not.toContain('Secret');
      await anonymous.get(`/api/public/listings/${ids.draft}`).expect(404);
    });

    it('filters and sorts', async () => {
      const anonymous = await new TestBrowser(context.server).init();
      const titles = async (query: string) =>
        (
          (await anonymous.get(`/api/public/listings?${query}`).expect(200))
            .body as { items: Card[] }
        ).items.map((item) => item.title);
      expect(await titles('listingType=RENT')).toEqual(['B listing']);
      expect(await titles('minBedrooms=2')).toEqual(['Marina loft']);
      expect(await titles('maxPrice=10000')).toEqual(['B listing']);
      expect(await titles('sort=price-desc')).toEqual([
        'Marina loft',
        'B listing',
      ]);
      expect(
        (await anonymous.get('/api/public/listings/districts').expect(200))
          .body,
      ).toEqual(['Marina Bay']);
    });
  });

  describe('the signed-in client', () => {
    it('keeps staff and record-less accounts out', async () => {
      const a = await signIn(A_EMAIL);
      await a.get('/api/portal/home').expect(403);
      await createTestUser(context.prisma, { email: 'bare@example.com' });
      const bare = await signIn('bare@example.com');
      const response = await bare.get('/api/portal/home');
      expect(response.status).toBe(404);
      expect((response.body as { code: string }).code).toBe(
        'PORTAL_NO_CLIENT_RECORD',
      );
    });

    it('saves available listings; the agent sees them', async () => {
      const clara = await signUp('clara@example.com');
      await clara.put(`/api/portal/saved/${ids.available}`).expect(204);
      await clara.put(`/api/portal/saved/${ids.available}`).expect(204);
      await clara.put(`/api/portal/saved/${ids.draft}`).expect(404);
      expect(
        (await clara.get('/api/portal/saved/ids').expect(200)).body,
      ).toEqual([ids.available]);
      const client = await context.prisma.client.findFirstOrThrow();
      await context.prisma.client.update({
        where: { id: client.id },
        data: { assignedAgentId: agentA.profileId },
      });
      const a = await signIn(A_EMAIL);
      const seen = (
        await a.get(`/api/clients/${client.id}/saved-listings`).expect(200)
      ).body as { id: string }[];
      expect(seen.map((item) => item.id)).toEqual([ids.available]);
      const b = await signIn(B_EMAIL);
      await b.get(`/api/clients/${client.id}/saved-listings`).expect(404);

      // No longer available: kept, and marked.
      await context.prisma.property.update({
        where: { id: ids.available },
        data: { status: PropertyStatus.SOLD },
      });
      const saved = (await clara.get('/api/portal/saved').expect(200))
        .body as Card[];
      expect(saved[0]).toMatchObject({ id: ids.available, available: false });
      await clara.delete(`/api/portal/saved/${ids.available}`).expect(204);
      expect((await clara.get('/api/portal/saved').expect(200)).body).toEqual(
        [],
      );
    });

    it('edits preferences with the agent’s checks; the agent hears of it', async () => {
      const clara = await signUp('clara@example.com');
      const client = await context.prisma.client.findFirstOrThrow();
      await context.prisma.client.update({
        where: { id: client.id },
        data: { assignedAgentId: agentA.profileId },
      });
      await clara
        .put('/api/portal/preferences', {
          minBudget: '900000',
          maxBudget: '800000',
        })
        .expect(400);
      const saved = (
        await clara
          .put('/api/portal/preferences', {
            listingType: 'SALE',
            minBedrooms: 2,
            areas: ['Marina Bay'],
          })
          .expect(200)
      ).body as { preferences: { minBedrooms: number } };
      expect(saved.preferences.minBedrooms).toBe(2);
      const note = await context.prisma.notification.findFirstOrThrow({
        where: { userId: agentA.userId },
      });
      expect(note.title).toBe('Clara Lee updated their preferences');
      await context.prisma.auditLog.findFirstOrThrow({
        where: { action: 'client.preferences_saved', entityId: client.id },
      });
      // Home lists matching listings.
      const home = (await clara.get('/api/portal/home').expect(200)).body as {
        matches: Card[];
        hasPreferences: boolean;
        me: { agent: { name: string } | null };
      };
      expect(home.hasPreferences).toBe(true);
      expect(home.matches.map((item) => item.title)).toEqual(['Marina loft']);
      expect(home.me.agent?.name).toBe('Test User');
    });
  });

  describe('viewings', () => {
    it('asks for a viewing; a client with no agent gets the listing’s agent', async () => {
      const clara = await signUp('clara@example.com');
      const response = await clara.post('/api/portal/viewings', {
        propertyId: ids.listingOfB,
        scheduledAt: slot(3),
      });
      expect(response.status, JSON.stringify(response.body)).toBe(201);
      expect(response.body).toMatchObject({
        status: 'REQUESTED',
        canCancel: true,
      });
      const client = await context.prisma.client.findFirstOrThrow();
      expect(client.assignedAgentId).toBe(agentB.profileId);
      // A lead becomes active with their first viewing (viewings.md).
      expect(client.status).toBe(ClientStatus.ACTIVE);
      await context.prisma.auditLog.findFirstOrThrow({
        where: { action: 'client.assigned', entityId: client.id },
      });
      const note = await context.prisma.notification.findFirstOrThrow({
        where: { userId: agentB.userId },
      });
      expect(note.title).toBe('Clara Lee requested a viewing of B listing');
    });

    it('books for the client’s own agent, with the same checks', async () => {
      const clara = await signUp('clara@example.com');
      const client = await context.prisma.client.findFirstOrThrow();
      await context.prisma.client.update({
        where: { id: client.id },
        data: { assignedAgentId: agentA.profileId },
      });
      const viewing = (
        await clara
          .post('/api/portal/viewings', {
            propertyId: ids.listingOfB,
            scheduledAt: slot(4),
          })
          .expect(201)
      ).body as Viewing;
      // Booked for A (her agent); B hears as the listing agent.
      const row = await context.prisma.viewing.findUniqueOrThrow({
        where: { id: viewing.id },
      });
      expect(row.agentId).toBe(agentA.profileId);
      const notified = await context.prisma.notification.findMany({
        select: { userId: true },
      });
      expect(notified.map((note) => note.userId).sort()).toEqual(
        [agentA.userId, agentB.userId].sort(),
      );

      await clara
        .post('/api/portal/viewings', {
          propertyId: ids.available,
          scheduledAt: slot(4),
        })
        .expect(409);
      await clara
        .post('/api/portal/viewings', {
          propertyId: ids.available,
          scheduledAt: slot(-1),
        })
        .expect(400);
      await clara
        .post('/api/portal/viewings', {
          propertyId: ids.draft,
          scheduledAt: slot(5),
        })
        .expect(404);
    });

    it('cancels the client’s own upcoming viewing, with a reason', async () => {
      const clara = await signUp('clara@example.com');
      const viewing = (
        await clara
          .post('/api/portal/viewings', {
            propertyId: ids.available,
            scheduledAt: slot(3),
          })
          .expect(201)
      ).body as Viewing;
      await clara
        .post(`/api/portal/viewings/${viewing.id}/cancel`, { reason: '' })
        .expect(400);
      const other = await signUp('olivia@example.com', 'Olivia');
      await other
        .post(`/api/portal/viewings/${viewing.id}/cancel`, {
          reason: 'Not mine',
        })
        .expect(404);
      const cancelled = (
        await clara
          .post(`/api/portal/viewings/${viewing.id}/cancel`, {
            reason: 'Found another place',
          })
          .expect(200)
      ).body as Viewing;
      expect(cancelled).toMatchObject({
        status: 'CANCELLED',
        canCancel: false,
      });
      const list = (await clara.get('/api/portal/viewings').expect(200))
        .body as Viewing[];
      expect(list).toHaveLength(1);
      expect(JSON.stringify(list)).not.toContain('notes');
      expect(
        (await other.get('/api/portal/viewings').expect(200)).body,
      ).toEqual([]);
    });
  });

  describe('account', () => {
    it('lets a client edit their name, but not upload an avatar', async () => {
      const clara = await signUp('clara@example.com');
      const updated = (
        await clara.patch('/api/account', { firstName: 'Clarissa' }).expect(200)
      ).body as { firstName: string };
      expect(updated.firstName).toBe('Clarissa');
      await clara.post('/api/account/avatar/upload').expect(403);
      await clara.get('/api/auth/sessions').expect(200);
    });
  });
});
