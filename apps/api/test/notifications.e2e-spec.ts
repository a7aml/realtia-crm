import {
  ClientStatus,
  CommissionStatus,
  DealStage,
  ListingType,
  OwnerType,
  PropertyStatus,
  UserRole,
  UserStatus,
} from '../src/generated/prisma/client.js';
import { NotificationsService } from '../src/modules/notifications/notifications.service.js';
import { TransactionRunner } from '../src/prisma/transaction-runner.js';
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
const LISTING_AGENT_EMAIL = 'listing@example.com';
const BUYER_AGENT_EMAIL = 'buyer@example.com';
const DAY_MS = 86_400_000;
const SOCKET = '/api/socket.io/?EIO=4&transport=polling';
const PACKET_SEPARATOR = '\u001e';

interface Note {
  id: string;
  type: string;
  title: string;
  link: string | null;
  readAt: string | null;
}

describe('Notifications (e2e)', () => {
  let context: TestContext;
  let listingAgent: TestAgent;
  let buyerAgent: TestAgent;
  let ids: { listing: string; buyerClient: string; ownClient: string };

  beforeAll(async () => {
    context = await createTestApp();
    // A listening server: otherwise each request starts and stops it, and
    // the socket sessions close with it.
    await context.app.listen(0);
  });

  afterAll(async () => {
    await context.app.close();
  });

  const signIn = async (email: string) => {
    const browser = await new TestBrowser(context.server).init();
    const path =
      email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  };

  const notesOf = (userId: string) =>
    context.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });

  beforeEach(async () => {
    await resetState(context);
    await createTestUser(context.prisma, {
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
    });
    listingAgent = await createTestAgent(context.prisma, LISTING_AGENT_EMAIL);
    buyerAgent = await createTestAgent(context.prisma, BUYER_AGENT_EMAIL);
    const owner = await context.prisma.owner.create({
      data: {
        type: OwnerType.SELLER,
        firstName: 'O',
        lastName: 'W',
        phone: '+6590000001',
        assignedAgentId: listingAgent.profileId,
      },
    });
    const listing = await context.prisma.property.create({
      data: {
        ownerId: owner.id,
        agentId: listingAgent.profileId,
        title: 'Marina Loft',
        listingType: ListingType.SALE,
        propertyType: 'CONDO',
        status: PropertyStatus.AVAILABLE,
        price: '1000000',
        currency: 'SGD',
        addressLine: '1 Marina Way',
        city: 'Singapore',
        district: 'Marina',
        country: 'SG',
      },
    });
    const leadSourceId = await testLeadSourceId(context.prisma);
    const makeClient = async (agent: TestAgent, phone: string) =>
      (
        await context.prisma.client.create({
          data: {
            firstName: 'C',
            lastName: phone.slice(-3),
            phone,
            intent: 'BUY',
            status: ClientStatus.ACTIVE,
            assignedAgentId: agent.profileId,
            leadSourceId,
          },
        })
      ).id;
    ids = {
      listing: listing.id,
      buyerClient: await makeClient(buyerAgent, '+6591000001'),
      ownClient: await makeClient(listingAgent, '+6591000002'),
    };
  });

  const inDays = (days: number) => {
    const date = new Date(Date.now() + days * DAY_MS);
    date.setUTCHours(3, 0, 0, 0);
    return date.toISOString();
  };

  describe('events (notifications.md §2)', () => {
    it('tells the listing agent about another agent’s viewing, not the booker', async () => {
      const buyer = await signIn(BUYER_AGENT_EMAIL);
      const booked = await buyer.post('/api/viewings', {
        clientId: ids.buyerClient,
        propertyId: ids.listing,
        scheduledAt: inDays(2),
      });
      expect(booked.status).toBe(201);
      await buyer
        .post(`/api/viewings/${booked.body.id as string}/status`, {
          status: 'CONFIRMED',
        })
        .expect(200);

      const notes = await notesOf(listingAgent.userId);
      expect(notes.map((note) => [note.type, note.title, note.link])).toEqual([
        [
          'VIEWING_REQUESTED',
          'Viewing booked on Marina Loft',
          `/properties/${ids.listing}`,
        ],
        [
          'VIEWING_UPDATED',
          'Viewing confirmed on Marina Loft',
          `/properties/${ids.listing}`,
        ],
      ]);
      expect(await notesOf(buyerAgent.userId)).toHaveLength(0);
    });

    it('stays quiet when agents book viewings on their own listing', async () => {
      const own = await signIn(LISTING_AGENT_EMAIL);
      await own
        .post('/api/viewings', {
          clientId: ids.ownClient,
          propertyId: ids.listing,
          scheduledAt: inDays(3),
        })
        .expect(201);
      expect(await context.prisma.notification.count()).toBe(0);
    });

    it('tells the listing agent about a client’s offer through another deal', async () => {
      const buyer = await signIn(BUYER_AGENT_EMAIL);
      const deal = await buyer.post('/api/deals', {
        clientId: ids.buyerClient,
        propertyId: ids.listing,
        dealType: 'SALE',
      });
      expect(deal.status).toBe(201);
      await buyer
        .post(`/api/deals/${deal.body.id as string}/offers`, {
          madeBy: 'CLIENT',
          amount: '950000',
        })
        .expect(201);

      const [note] = await notesOf(listingAgent.userId);
      expect(note).toMatchObject({
        type: 'OFFER_RECEIVED',
        title: 'New offer on Marina Loft',
        link: `/deals/${deal.body.id as string}`,
      });
    });

    it('tells an agent when an admin approves and pays their commission', async () => {
      const deal = await context.prisma.deal.create({
        data: {
          clientId: ids.buyerClient,
          propertyId: ids.listing,
          agentId: buyerAgent.profileId,
          dealType: ListingType.SALE,
          stage: DealStage.WON,
          expectedValue: '1000000',
          finalValue: '1000000',
          currency: 'SGD',
          closedAt: new Date(),
        },
      });
      const commission = await context.prisma.commission.create({
        data: {
          dealId: deal.id,
          agentId: buyerAgent.profileId,
          amount: '20000',
          currency: 'SGD',
          rate: '2.00',
          basis: 'SALE',
          status: CommissionStatus.PENDING,
          wonAt: new Date(),
        },
      });
      const admin = await signIn(ADMIN_EMAIL);
      await admin
        .post('/api/commissions/approve', { ids: [commission.id] })
        .expect(200);
      await admin
        .post('/api/commissions/pay', {
          ids: [commission.id],
          paidAt: new Date().toISOString().slice(0, 10),
          paymentReference: 'PAY-1',
        })
        .expect(200);

      const titles = (await notesOf(buyerAgent.userId)).map(
        (note) => note.title,
      );
      expect(titles).toEqual([
        'Your commission on Marina Loft was approved',
        'Your commission on Marina Loft was paid',
      ]);
    });

    it('notifies once per event even if a job runs again, and never a suspended user', async () => {
      const notifications = context.app.get(NotificationsService);
      const transactions = context.app.get(TransactionRunner);
      const send = () =>
        transactions.run((tx) =>
          notifications.notify(tx, {
            userId: buyerAgent.userId,
            actorId: null,
            type: 'OFFER_UPDATED',
            title: 'An offer on Marina Loft expired',
            link: '/deals/x',
            dedupeKey: 'offer-expired:1',
          }),
        );
      await send();
      await send();
      expect(await notesOf(buyerAgent.userId)).toHaveLength(1);

      await context.prisma.user.update({
        where: { id: listingAgent.userId },
        data: { status: UserStatus.SUSPENDED },
      });
      await transactions.run((tx) =>
        notifications.notify(tx, {
          userId: listingAgent.userId,
          actorId: null,
          type: 'SYSTEM',
          title: 'Hello',
          link: null,
        }),
      );
      expect(await notesOf(listingAgent.userId)).toHaveLength(0);
    });

    it('leaves nothing behind when the change rolls back', async () => {
      const notifications = context.app.get(NotificationsService);
      await expect(
        context.app.get(TransactionRunner).run(async (tx) => {
          await notifications.notify(tx, {
            userId: buyerAgent.userId,
            actorId: null,
            type: 'SYSTEM',
            title: 'Rolled back',
            link: null,
          });
          throw new Error('the change failed');
        }),
      ).rejects.toThrow('the change failed');
      expect(await context.prisma.notification.count()).toBe(0);
    });
  });

  describe('reading (notifications.md §4)', () => {
    const seed = async (userId: string, count: number) => {
      const base = Date.now();
      await context.prisma.notification.createMany({
        data: Array.from({ length: count }, (_, index) => ({
          userId,
          type: 'SYSTEM' as const,
          title: `Note ${index}`,
          createdAt: new Date(base - index * 1000),
        })),
      });
    };

    it('lists own notifications newest first, by page, with an unread filter', async () => {
      await seed(buyerAgent.userId, 25);
      await seed(listingAgent.userId, 3);
      const buyer = await signIn(BUYER_AGENT_EMAIL);

      const first = await buyer.get('/api/notifications?limit=20');
      expect(first.status).toBe(200);
      expect(first.body.items).toHaveLength(20);
      expect(first.body.items[0].title).toBe('Note 0');
      const second = await buyer.get(
        `/api/notifications?limit=20&after=${first.body.nextCursor as string}`,
      );
      expect(second.body.items).toHaveLength(5);
      expect(second.body.nextCursor).toBeNull();
      expect((await buyer.get('/api/notifications/unread-count')).body).toEqual(
        {
          count: 25,
        },
      );
    });

    it('marks one and all as read; someone else’s is not found', async () => {
      await seed(buyerAgent.userId, 3);
      await seed(listingAgent.userId, 1);
      const buyer = await signIn(BUYER_AGENT_EMAIL);
      const [first] = (await buyer.get('/api/notifications')).body
        .items as Note[];

      const read = await buyer.post(`/api/notifications/${first.id}/read`);
      expect(read.status).toBe(200);
      expect(read.body.readAt).not.toBeNull();
      expect(
        (await buyer.get('/api/notifications/unread-count')).body.count,
      ).toBe(2);
      const unread = (await buyer.get('/api/notifications?unread=true')).body
        .items as Note[];
      expect(unread).toHaveLength(2);

      const [theirs] = await notesOf(listingAgent.userId);
      const stolen = await buyer.post(`/api/notifications/${theirs.id}/read`);
      expect(stolen.status).toBe(404);
      expect(stolen.body.code).toBe('NOTIFICATION_NOT_FOUND');

      expect((await buyer.post('/api/notifications/read-all')).body).toEqual({
        count: 2,
      });
      expect(
        (await buyer.get('/api/notifications/unread-count')).body.count,
      ).toBe(0);
      expect((await notesOf(listingAgent.userId))[0]?.readAt).toBeNull();
    });

    it('is for staff and clients (client-portal.md §4), not owners or visitors', async () => {
      await createTestUser(context.prisma, { email: 'client@example.com' });
      const client = await signIn('client@example.com');
      expect((await client.get('/api/notifications')).status).toBe(200);
      await createTestUser(context.prisma, {
        email: 'owner@example.com',
        role: UserRole.OWNER,
      });
      const owner = await signIn('owner@example.com');
      expect((await owner.get('/api/notifications')).status).toBe(403);
      const anonymous = await new TestBrowser(context.server).init();
      expect((await anonymous.get('/api/notifications')).status).toBe(401);
    });
  });

  describe('retention (notifications.md §5)', () => {
    it('deletes read ones after 90 days and any after 180, idempotently', async () => {
      const ago = (days: number) => new Date(Date.now() - days * DAY_MS);
      const make = (title: string, createdAt: Date, read: boolean) =>
        context.prisma.notification.create({
          data: {
            userId: buyerAgent.userId,
            type: 'SYSTEM',
            title,
            createdAt,
            readAt: read ? createdAt : null,
          },
        });
      await make('read, 100 days', ago(100), true);
      await make('unread, 100 days', ago(100), false);
      await make('unread, 200 days', ago(200), false);
      await make('read, 10 days', ago(10), true);
      const notifications = context.app.get(NotificationsService);

      expect(await notifications.deleteExpired(new Date())).toBe(2);
      expect(await notifications.deleteExpired(new Date())).toBe(0);
      const left = (await notesOf(buyerAgent.userId)).map((note) => note.title);
      expect(left.sort()).toEqual(['read, 10 days', 'unread, 100 days']);
    });
  });

  describe('live updates (notifications.md §3)', () => {
    /** Engine.IO over HTTP polling: open, join the default namespace. */
    const openSocket = async (browser: TestBrowser) => {
      const open = await browser.get(SOCKET);
      expect(open.status).toBe(200);
      const sid = (JSON.parse(open.text.slice(1)) as { sid: string }).sid;
      const url = `${SOCKET}&sid=${sid}`;
      await browser
        .post(url, '40' as unknown as object)
        .set('content-type', 'text/plain;charset=UTF-8')
        .expect(200);
      return url;
    };
    const packets = (text: string) => text.split(PACKET_SEPARATOR);

    it('refuses a socket without the sign-in cookie', async () => {
      const anonymous = await new TestBrowser(context.server).init();
      const url = await openSocket(anonymous);
      const reply = await anonymous.get(url);
      expect(packets(reply.text)).toContain('41');
    });

    it('tells a signed-in agent’s tab when something new arrives', async () => {
      const listing = await signIn(LISTING_AGENT_EMAIL);
      const url = await openSocket(listing);
      const connected = await listing.get(url);
      expect(connected.text.startsWith('40')).toBe(true);

      // The next poll waits; a viewing by another agent wakes it.
      const waiting = listing.get(url).then((reply) => reply.text);
      await new Promise((resolve) => setTimeout(resolve, 200));
      const buyer = await signIn(BUYER_AGENT_EMAIL);
      await buyer
        .post('/api/viewings', {
          clientId: ids.buyerClient,
          propertyId: ids.listing,
          scheduledAt: inDays(4),
        })
        .expect(201);

      expect(packets(await waiting)).toContain('42["notifications:changed"]');
    });
  });
});
