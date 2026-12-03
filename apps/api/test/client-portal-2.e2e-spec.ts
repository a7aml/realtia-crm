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
const CLARA = 'clara@example.com';
const OLIVIA = 'olivia@example.com';
const DAY_MS = 86_400_000;
const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\n%%EOF\n');
const EXE = Buffer.from('MZ\x90\x00 this program cannot be run');

interface Deal {
  id: string;
  stage: string;
  offers: { amount: { amount: string }; madeBy: string; status: string }[];
  contract: { status: string; hasDocument: boolean } | null;
}
interface Doc {
  id: string;
  type: string;
  fileName: string;
  byYou: boolean;
  contractFile: boolean;
}

describe('Client portal, part 2 (e2e)', () => {
  let context: TestContext;
  const storage = new FakeStorage();
  let agent: TestAgent;
  let ids: {
    clara: string;
    olivia: string;
    claraUser: string;
    listing: string;
    deal: string;
    oliviaDeal: string;
  };

  beforeAll(async () => {
    context = await createTestApp([{ token: StorageService, value: storage }]);
  });

  afterAll(async () => {
    await context.app.close();
  });

  async function portalClient(email: string, first: string) {
    const userId = await createTestUser(context.prisma, {
      email,
      role: UserRole.CLIENT,
    });
    const client = await context.prisma.client.create({
      data: {
        leadSourceId: await testLeadSourceId(context.prisma),
        firstName: first,
        lastName: 'Lee',
        email,
        intent: 'BUY',
        status: ClientStatus.ACTIVE,
        assignedAgentId: agent.profileId,
        userId,
      },
    });
    return { userId, clientId: client.id };
  }

  async function deal(clientId: string, propertyId: string) {
    const row = await context.prisma.deal.create({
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
    return row.id;
  }

  beforeEach(async () => {
    await resetState(context);
    storage.reset();
    agent = await createTestAgent(context.prisma, A_EMAIL);
    const owner = await context.prisma.owner.create({
      data: {
        type: OwnerType.SELLER,
        firstName: 'Secret',
        lastName: 'Owner',
        phone: '+6590000101',
        assignedAgentId: agent.profileId,
      },
    });
    const listing = await context.prisma.property.create({
      data: {
        ownerId: owner.id,
        agentId: agent.profileId,
        title: 'Marina loft',
        listingType: ListingType.SALE,
        propertyType: 'CONDO',
        status: PropertyStatus.AVAILABLE,
        price: '1500000',
        currency: 'SGD',
        addressLine: '8 Marina Way',
        city: 'Singapore',
        country: 'SG',
      },
    });
    const clara = await portalClient(CLARA, 'Clara');
    const olivia = await portalClient(OLIVIA, 'Olivia');
    ids = {
      clara: clara.clientId,
      claraUser: clara.userId,
      olivia: olivia.clientId,
      listing: listing.id,
      deal: await deal(clara.clientId, listing.id),
      oliviaDeal: await deal(olivia.clientId, listing.id),
    };
    await context.prisma.offer.create({
      data: {
        dealId: ids.deal,
        madeBy: 'CLIENT',
        amount: '1400000',
        currency: 'SGD',
        status: 'COUNTERED',
        note: 'internal note',
        createdById: agent.userId,
      },
    });
  });

  async function signIn(email: string) {
    const browser = await new TestBrowser(context.server).init();
    await browser.signIn(email, TEST_PASSWORD).expect(200);
    return browser;
  }

  describe('deals', () => {
    it('shows the client their own deals, read only, without internals', async () => {
      const clara = await signIn(CLARA);
      const list = (await clara.get('/api/portal/deals').expect(200)).body as {
        id: string;
      }[];
      expect(list.map((item) => item.id)).toEqual([ids.deal]);
      const detail = (
        await clara.get(`/api/portal/deals/${ids.deal}`).expect(200)
      ).body as Deal;
      expect(detail).toMatchObject({
        stage: 'NEGOTIATION',
        offers: [
          {
            madeBy: 'CLIENT',
            status: 'COUNTERED',
            amount: { amount: '1400000' },
          },
        ],
        contract: null,
      });
      const text = JSON.stringify(detail);
      for (const hidden of [
        'internal note',
        'createdById',
        'commission',
        'Secret',
      ]) {
        expect(text).not.toContain(hidden);
      }
      await clara.get(`/api/portal/deals/${ids.oliviaDeal}`).expect(404);
    });

    it('downloads the signed contract, audited', async () => {
      const clara = await signIn(CLARA);
      const missing = await clara.get(
        `/api/portal/deals/${ids.deal}/contract-document`,
      );
      expect((missing.body as { code: string }).code).toBe(
        'PORTAL_NO_CONTRACT_DOCUMENT',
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
      const detail = (
        await clara.get(`/api/portal/deals/${ids.deal}`).expect(200)
      ).body as Deal;
      expect(detail.contract).toMatchObject({
        status: 'SIGNED',
        hasDocument: true,
      });
      const link = (
        await clara
          .get(`/api/portal/deals/${ids.deal}/contract-document`)
          .expect(200)
      ).body as { url: string };
      expect(link.url).toContain('signed.pdf');
      const audit = await context.prisma.auditLog.findFirstOrThrow({
        where: {
          action: 'contract.document_link_issued',
          entityId: document.id,
        },
      });
      expect(audit.actorId).toBe(ids.claraUser);
      // Olivia's deal on the same listing is not hers.
      const olivia = await signIn(OLIVIA);
      await olivia
        .get(`/api/portal/deals/${ids.deal}/contract-document`)
        .expect(404);
    });
  });

  describe('documents', () => {
    it('lists their own record’s files and their signed contracts only', async () => {
      const make = (data: object) =>
        context.prisma.document.create({
          data: {
            type: DocumentType.IDENTITY,
            fileName: 'x.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 10,
            storageKey: `realtia/test/documents/${Math.random()}.pdf`,
            uploadedById: agent.userId,
            ...data,
          },
        });
      const passport = await make({
        clientId: ids.clara,
        fileName: 'passport.pdf',
      });
      const signed = await make({
        type: DocumentType.CONTRACT,
        dealId: ids.deal,
        contractFile: true,
        fileName: 'signed.pdf',
      });
      await make({
        type: DocumentType.OTHER,
        dealId: ids.deal,
        fileName: 'agent-only.pdf',
      });
      await make({ type: DocumentType.TITLE_DEED, propertyId: ids.listing });
      await make({ clientId: ids.olivia, fileName: 'olivia.pdf' });
      await make({
        clientId: ids.clara,
        deletedAt: new Date(),
        fileName: 'gone.pdf',
      });

      const clara = await signIn(CLARA);
      const docs = (await clara.get('/api/portal/documents').expect(200))
        .body as Doc[];
      expect(docs.map((doc) => doc.id).sort()).toEqual(
        [passport.id, signed.id].sort(),
      );
      await clara
        .get(`/api/portal/documents/${passport.id}/download`)
        .expect(200);
      await context.prisma.auditLog.findFirstOrThrow({
        where: { action: 'document.downloaded', entityId: passport.id },
      });
      const others = await context.prisma.document.findFirstOrThrow({
        where: { fileName: 'olivia.pdf' },
      });
      await clara
        .get(`/api/portal/documents/${others.id}/download`)
        .expect(404);
    });

    it('uploads Identity, Financial or Other to their record; the agent hears', async () => {
      const clara = await signIn(CLARA);
      const uploaded = await clara.uploadWith(
        '/api/portal/documents',
        PDF,
        'Payslip.pdf',
        { type: 'FINANCIAL' },
      );
      expect(uploaded.status, JSON.stringify(uploaded.body)).toBe(201);
      expect(uploaded.body).toMatchObject({
        type: 'FINANCIAL',
        fileName: 'Payslip.pdf',
        byYou: true,
      });
      const row = await context.prisma.document.findFirstOrThrow({
        where: { fileName: 'Payslip.pdf' },
      });
      expect(row).toMatchObject({
        clientId: ids.clara,
        uploadedById: ids.claraUser,
      });
      const note = await context.prisma.notification.findFirstOrThrow({
        where: { userId: agent.userId },
      });
      expect(note.title).toBe('Clara Lee uploaded Payslip.pdf');

      const wrongType = await clara.uploadWith(
        '/api/portal/documents',
        PDF,
        'deed.pdf',
        { type: 'TITLE_DEED' },
      );
      expect(wrongType.status).toBe(400);
      const fake = await clara.uploadWith(
        '/api/portal/documents',
        EXE,
        'invoice.pdf',
        { type: 'OTHER' },
      );
      expect((fake.body as { code: string }).code).toBe(
        'STORAGE_FILE_TYPE_NOT_ALLOWED',
      );
      expect(storage.documents.size).toBe(1);
    });
  });

  describe('notifications', () => {
    it('tells the client of offers, viewings and the contract; not of their own acts', async () => {
      const a = await new TestBrowser(context.server).init();
      await a.signIn(A_EMAIL, TEST_PASSWORD).expect(200);
      await context.prisma.offer.updateMany({
        where: { dealId: ids.deal },
        data: { status: 'REJECTED' },
      });
      await a
        .post(`/api/deals/${ids.deal}/offers`, {
          madeBy: 'OWNER',
          amount: '1480000',
        })
        .expect(201);

      const clara = await signIn(CLARA);
      const viewing = (
        await clara
          .post('/api/portal/viewings', {
            propertyId: ids.listing,
            scheduledAt: new Date(Date.now() + 3 * DAY_MS).toISOString(),
          })
          .expect(201)
      ).body as { id: string };
      await a
        .post(`/api/viewings/${viewing.id}/status`, { status: 'CONFIRMED' })
        .expect(200);

      const notes = (await clara.get('/api/notifications').expect(200))
        .body as {
        items: { title: string; link: string }[];
      };
      expect(notes.items.map((item) => item.title).sort()).toEqual([
        'The owner made an offer on Marina loft',
        'Your viewing of Marina loft was confirmed',
      ]);
      expect(notes.items.map((item) => item.link).sort()).toEqual([
        `/portal/deals/${ids.deal}`,
        '/portal/viewings',
      ]);
      expect(
        (await clara.get('/api/notifications/unread-count').expect(200)).body,
      ).toEqual({ count: 2 });

      // An owner login has no bell yet.
      await createTestUser(context.prisma, {
        email: 'owen@example.com',
        role: UserRole.OWNER,
      });
      const owen = await signIn('owen@example.com');
      await owen.get('/api/notifications').expect(403);
    });
  });
});
