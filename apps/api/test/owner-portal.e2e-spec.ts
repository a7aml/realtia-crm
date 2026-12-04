import {
  ClientStatus,
  ContractStatus,
  DealStage,
  DocumentType,
  ListingType,
  OwnerType,
  PropertyStatus,
  UserRole,
} from '../src/generated/prisma/client.js';
import { StorageService } from '../src/common/storage/storage.service.js';
import { FakeStorage } from './support/fake-storage.js';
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
const OWEN = 'owen@example.com';
const OLGA = 'olga@example.com';
const DAY_MS = 86_400_000;
const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\n%%EOF\n');

interface Property {
  id: string;
  title: string;
  addressLine: string;
  viewings: { status: string }[];
  deals: {
    id: string;
    stage: string;
    offers: { madeBy: string; status: string; amount: { amount: string } }[];
    contract: { status: string; hasDocument: boolean } | null;
  }[];
}
interface Doc {
  id: string;
  type: string;
  fileName: string;
  byYou: boolean;
  contractFile: boolean;
  propertyTitle: string | null;
}

describe('Owner portal (e2e)', () => {
  let context: TestContext;
  const storage = new FakeStorage();
  let agent: TestAgent;
  let ids: {
    owen: string;
    owenUser: string;
    olga: string;
    client: string;
    loft: string;
    gone: string;
    olgaFlat: string;
    deal: string;
  };

  beforeAll(async () => {
    context = await createTestApp([{ token: StorageService, value: storage }]);
  });

  afterAll(async () => {
    await context.app.close();
  });

  async function owner(email: string, first: string, linked = true) {
    const userId = await createTestUser(context.prisma, {
      email,
      role: UserRole.OWNER,
    });
    const row = await context.prisma.owner.create({
      data: {
        type: OwnerType.SELLER,
        firstName: first,
        lastName: 'Ng',
        email,
        assignedAgentId: agent.profileId,
        userId: linked ? userId : null,
      },
    });
    return { userId, ownerId: row.id };
  }

  async function listing(ownerId: string, title: string, deleted = false) {
    const row = await context.prisma.property.create({
      data: {
        ownerId,
        agentId: agent.profileId,
        title,
        listingType: ListingType.SALE,
        propertyType: 'CONDO',
        status: PropertyStatus.AVAILABLE,
        price: '1500000',
        currency: 'SGD',
        addressLine: '8 Marina Way #12-03',
        city: 'Singapore',
        country: 'SG',
        deletedAt: deleted ? new Date() : null,
      },
    });
    return row.id;
  }

  beforeEach(async () => {
    await resetState(context);
    storage.reset();
    agent = await createTestAgent(context.prisma, A_EMAIL);
    const owen = await owner(OWEN, 'Owen');
    const olga = await owner(OLGA, 'Olga');
    const client = await context.prisma.client.create({
      data: {
        leadSourceId: await testLeadSourceId(context.prisma),
        firstName: 'Clara',
        lastName: 'Secret',
        email: 'clara@example.com',
        intent: 'BUY',
        status: ClientStatus.ACTIVE,
        assignedAgentId: agent.profileId,
      },
    });
    const loft = await listing(owen.ownerId, 'Marina loft');
    const deal = await context.prisma.deal.create({
      data: {
        clientId: client.id,
        propertyId: loft,
        agentId: agent.profileId,
        dealType: ListingType.SALE,
        stage: DealStage.NEGOTIATION,
        currency: 'SGD',
        expectedValue: '1500000',
      },
    });
    await context.prisma.offer.create({
      data: {
        dealId: deal.id,
        madeBy: 'CLIENT',
        amount: '1400000',
        currency: 'SGD',
        status: 'COUNTERED',
        note: 'internal note',
        createdById: agent.userId,
      },
    });
    ids = {
      owen: owen.ownerId,
      owenUser: owen.userId,
      olga: olga.ownerId,
      client: client.id,
      loft,
      gone: await listing(owen.ownerId, 'Deleted flat', true),
      olgaFlat: await listing(olga.ownerId, 'Olga flat'),
      deal: deal.id,
    };
  });

  async function signIn(email: string) {
    const browser = await new TestBrowser(context.server).init();
    await browser.signIn(email, TEST_PASSWORD).expect(200);
    return browser;
  }

  it('is for linked owners only', async () => {
    await createTestUser(context.prisma, {
      email: 'new@example.com',
      role: UserRole.OWNER,
    });
    const unlinked = await signIn('new@example.com');
    const home = await unlinked.get('/api/owner/home').expect(404);
    expect((home.body as { code: string }).code).toBe(
      'OWNER_PORTAL_NOT_LINKED',
    );
    await createTestUser(context.prisma, { email: 'c@example.com' });
    const client = await signIn('c@example.com');
    await client.get('/api/owner/me').expect(403);
  });

  it('shows their own live properties, read only, without the client', async () => {
    await context.prisma.viewing.create({
      data: {
        agentId: agent.profileId,
        clientId: ids.client,
        propertyId: ids.loft,
        scheduledAt: new Date(Date.now() + 2 * DAY_MS),
        durationMinutes: 30,
        notes: 'client is picky',
      },
    });
    const owen = await signIn(OWEN);
    const list = (await owen.get('/api/owner/properties').expect(200)).body as {
      id: string;
      upcomingViewings: number;
      openDeals: number;
    }[];
    expect(list).toEqual([
      expect.objectContaining({
        id: ids.loft,
        upcomingViewings: 1,
        openDeals: 1,
      }),
    ]);
    const detail = (
      await owen.get(`/api/owner/properties/${ids.loft}`).expect(200)
    ).body as Property;
    expect(detail).toMatchObject({
      addressLine: '8 Marina Way #12-03',
      viewings: [{ status: 'REQUESTED' }],
      deals: [
        {
          id: ids.deal,
          stage: 'NEGOTIATION',
          offers: [
            {
              madeBy: 'CLIENT',
              status: 'COUNTERED',
              amount: { amount: '1400000' },
            },
          ],
          contract: null,
        },
      ],
    });
    const text = JSON.stringify(detail);
    for (const hidden of [
      'Clara',
      'Secret',
      'clara@example.com',
      'internal note',
      'client is picky',
      'createdById',
      'commission',
    ]) {
      expect(text).not.toContain(hidden);
    }
    await owen.get(`/api/owner/properties/${ids.olgaFlat}`).expect(404);
    await owen.get(`/api/owner/properties/${ids.gone}`).expect(404);
    const home = (await owen.get('/api/owner/home').expect(200)).body as {
      properties: unknown[];
      nextViewings: unknown[];
    };
    expect(home.properties).toHaveLength(1);
    expect(home.nextViewings).toHaveLength(1);
  });

  it('downloads the signed contract of a deal on their property, audited', async () => {
    const owen = await signIn(OWEN);
    const missing = await owen.get(
      `/api/owner/deals/${ids.deal}/contract-document`,
    );
    expect((missing.body as { code: string }).code).toBe(
      'OWNER_PORTAL_NO_CONTRACT_DOCUMENT',
    );
    const document = await context.prisma.document.create({
      data: {
        type: DocumentType.CONTRACT,
        fileName: 'signed.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 10,
        storageKey: 'realtia/test/contracts/x/signed.pdf',
        uploadedById: agent.userId,
        dealId: ids.deal,
        contractFile: true,
      },
    });
    await context.prisma.contract.create({
      data: {
        dealId: ids.deal,
        documentId: document.id,
        type: 'SALE',
        status: ContractStatus.SIGNED,
        price: '1450000',
        currency: 'SGD',
        startDate: new Date(),
        signedAt: new Date(),
      },
    });
    const link = (
      await owen
        .get(`/api/owner/deals/${ids.deal}/contract-document`)
        .expect(200)
    ).body as { url: string };
    expect(link.url).toContain('signed.pdf');
    const audit = await context.prisma.auditLog.findFirstOrThrow({
      where: { action: 'contract.document_link_issued', entityId: document.id },
    });
    expect(audit.actorId).toBe(ids.owenUser);
    const olga = await signIn(OLGA);
    await olga
      .get(`/api/owner/deals/${ids.deal}/contract-document`)
      .expect(404);
  });

  describe('documents', () => {
    it('lists their record, their properties and signed contracts only', async () => {
      const make = (data: object) =>
        context.prisma.document.create({
          data: {
            type: DocumentType.OTHER,
            fileName: 'x.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 10,
            storageKey: `realtia/test/documents/${Math.random()}.pdf`,
            uploadedById: agent.userId,
            ...data,
          },
        });
      const passport = await make({
        type: DocumentType.IDENTITY,
        ownerId: ids.owen,
      });
      const deed = await make({
        type: DocumentType.TITLE_DEED,
        propertyId: ids.loft,
      });
      const signed = await make({
        type: DocumentType.CONTRACT,
        dealId: ids.deal,
        contractFile: true,
      });
      await make({ dealId: ids.deal, fileName: 'agent-only.pdf' });
      await make({ clientId: ids.client, fileName: 'client.pdf' });
      await make({ propertyId: ids.gone });
      await make({ propertyId: ids.olgaFlat, fileName: 'olga.pdf' });
      await make({ ownerId: ids.olga });
      await make({ ownerId: ids.owen, deletedAt: new Date() });

      const owen = await signIn(OWEN);
      const docs = (await owen.get('/api/owner/documents').expect(200))
        .body as Doc[];
      expect(docs.map((doc) => doc.id).sort()).toEqual(
        [passport.id, deed.id, signed.id].sort(),
      );
      // Never the deal's label: it names the buyer.
      expect(JSON.stringify(docs)).not.toContain('Clara');
      expect(docs.find((doc) => doc.id === signed.id)?.propertyTitle).toBe(
        'Marina loft',
      );
      await owen
        .get(`/api/owner/documents/${passport.id}/download`)
        .expect(200);
      await context.prisma.auditLog.findFirstOrThrow({
        where: { action: 'document.downloaded', entityId: passport.id },
      });
      const others = await context.prisma.document.findFirstOrThrow({
        where: { fileName: 'olga.pdf' },
      });
      await owen.get(`/api/owner/documents/${others.id}/download`).expect(404);
    });

    it('uploads to their record or their property; the agent hears', async () => {
      const owen = await signIn(OWEN);
      const toProperty = await owen.uploadWith(
        '/api/owner/documents',
        PDF,
        'Deed.pdf',
        { type: 'TITLE_DEED', propertyId: ids.loft },
      );
      expect(toProperty.status, JSON.stringify(toProperty.body)).toBe(201);
      expect(toProperty.body).toMatchObject({
        type: 'TITLE_DEED',
        byYou: true,
        propertyId: ids.loft,
        propertyTitle: 'Marina loft',
      });
      const toRecord = await owen.uploadWith(
        '/api/owner/documents',
        PDF,
        'Passport.pdf',
        { type: 'IDENTITY' },
      );
      expect(toRecord.status).toBe(201);
      expect(
        await context.prisma.document.findFirstOrThrow({
          where: { fileName: 'Passport.pdf' },
        }),
      ).toMatchObject({ ownerId: ids.owen, uploadedById: ids.owenUser });
      const notes = await context.prisma.notification.findMany({
        where: { userId: agent.userId },
        orderBy: { createdAt: 'asc' },
      });
      expect(notes.map((note) => [note.title, note.link])).toEqual([
        ['Owen Ng uploaded Deed.pdf', `/properties/${ids.loft}`],
        ['Owen Ng uploaded Passport.pdf', `/owners/${ids.owen}`],
      ]);

      const notTheirs = await owen.uploadWith(
        '/api/owner/documents',
        PDF,
        'x.pdf',
        { type: 'OTHER', propertyId: ids.olgaFlat },
      );
      expect((notTheirs.body as { code: string }).code).toBe(
        'OWNER_PORTAL_PROPERTY_NOT_FOUND',
      );
      const contract = await owen.uploadWith(
        '/api/owner/documents',
        PDF,
        'x.pdf',
        { type: 'CONTRACT' },
      );
      expect(contract.status).toBe(400);
      expect(storage.documents.size).toBe(2);
    });
  });

  it('tells the owner of viewings and offers on their property, never who', async () => {
    const a = await new TestBrowser(context.server).init();
    await a.signIn(A_EMAIL, TEST_PASSWORD).expect(200);
    const when = new Date(Date.now() + 3 * DAY_MS);
    when.setUTCHours(4, 30, 0, 0);
    const viewing = (
      await a
        .post('/api/viewings', {
          clientId: ids.client,
          propertyId: ids.loft,
          scheduledAt: when.toISOString(),
        })
        .expect(201)
    ).body as { id: string };
    await a
      .post(`/api/viewings/${viewing.id}/status`, { status: 'CONFIRMED' })
      .expect(200);
    await context.prisma.offer.updateMany({
      where: { dealId: ids.deal },
      data: { status: 'REJECTED' },
    });
    await a
      .post(`/api/deals/${ids.deal}/offers`, {
        madeBy: 'CLIENT',
        amount: '1480000',
      })
      .expect(201);

    const owen = await signIn(OWEN);
    const notes = (await owen.get('/api/notifications').expect(200)).body as {
      items: { title: string; link: string }[];
    };
    const time = new Intl.DateTimeFormat('en-SG', {
      timeZone: 'Asia/Singapore',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(when);
    expect(notes.items.map((item) => [item.title, item.link]).sort()).toEqual(
      [
        [`A viewing of Marina loft is booked for ${time}`, '/owner/viewings'],
        [
          `The viewing of Marina loft on ${time} was confirmed`,
          '/owner/viewings',
        ],
        ['New offer on Marina loft', `/owner/properties/${ids.loft}`],
      ].sort(),
    );
    expect(JSON.stringify(notes)).not.toContain('Clara');
    // Olga's property was untouched.
    const olga = await signIn(OLGA);
    expect(
      (await olga.get('/api/notifications/unread-count').expect(200)).body,
    ).toEqual({ count: 0 });
  });
});
