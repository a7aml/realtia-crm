import {
  ClientStatus,
  DealStage,
  DocumentType,
  ListingType,
  OwnerType,
  PropertyStatus,
  UserRole,
} from '../src/generated/prisma/client.js';
import { StorageService } from '../src/common/storage/storage.service.js';
import { DocumentPurge } from '../src/modules/documents/document-purge.service.js';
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

const ADMIN_EMAIL = 'admin@example.com';
const A_EMAIL = 'agent.a@example.com';
const B_EMAIL = 'agent.b@example.com';
const C_EMAIL = 'agent.c@example.com';
const UNKNOWN_ID = '0190a0b0-0000-7000-8000-000000000000';
const DAY_MS = 86_400_000;

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\n%%EOF\n');
const PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d,
]);
const EXE = Buffer.from('MZ\x90\x00 this program cannot be run');

interface Doc {
  id: string;
  type: DocumentType;
  fileName: string;
  format: string;
  sensitive: boolean;
  contractFile: boolean;
  canEdit: boolean;
  canRestore: boolean;
  record: { type: string; id: string; label: string } | null;
  agent: { id: string; name: string } | null;
  uploadedBy: { id: string };
  deletedAt: string | null;
}

interface Page {
  items: Doc[];
  total: number;
  canUpload: boolean | null;
}

describe('Documents (e2e)', () => {
  let context: TestContext;
  const storage = new FakeStorage();
  let agentA: TestAgent;
  let agentB: TestAgent;
  let adminId: string;
  let ids: {
    clientOfA: string;
    ownerOfA: string;
    listingOfA: string;
    draftOfA: string;
    listingOfB: string;
    dealOfA: string;
  };

  beforeAll(async () => {
    context = await createTestApp([{ token: StorageService, value: storage }]);
  });

  afterAll(async () => {
    await context.app.close();
  });

  async function property(agent: TestAgent, status: PropertyStatus) {
    const row = await context.prisma.property.create({
      data: {
        ownerId: ids.ownerOfA,
        agentId: agent.profileId,
        title: `Listing ${status}`,
        listingType: ListingType.SALE,
        propertyType: 'CONDO',
        status,
        price: '1000000',
        currency: 'SGD',
        addressLine: '1 Road',
        city: 'Singapore',
        district: 'Novena',
        country: 'SG',
      },
    });
    return row.id;
  }

  beforeEach(async () => {
    await resetState(context);
    storage.reset();
    adminId = await createTestUser(context.prisma, {
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
    });
    agentA = await createTestAgent(context.prisma, A_EMAIL);
    agentB = await createTestAgent(context.prisma, B_EMAIL);
    await createTestAgent(context.prisma, C_EMAIL);
    const owner = await context.prisma.owner.create({
      data: {
        type: OwnerType.BOTH,
        firstName: 'Owen',
        lastName: 'Ng',
        phone: '+6590000101',
        assignedAgentId: agentA.profileId,
      },
    });
    ids = { ownerOfA: owner.id } as typeof ids;
    const client = await context.prisma.client.create({
      data: {
        leadSourceId: await testLeadSourceId(context.prisma),
        firstName: 'Clara',
        lastName: 'Lee',
        phone: '+6590000201',
        intent: 'BUY',
        status: ClientStatus.ACTIVE,
        assignedAgentId: agentA.profileId,
      },
    });
    ids.clientOfA = client.id;
    ids.listingOfA = await property(agentA, PropertyStatus.AVAILABLE);
    ids.draftOfA = await property(agentA, PropertyStatus.DRAFT);
    ids.listingOfB = await property(agentB, PropertyStatus.AVAILABLE);
    // A's deal on B's listing: B is the listing agent (read only).
    const deal = await context.prisma.deal.create({
      data: {
        clientId: client.id,
        propertyId: ids.listingOfB,
        agentId: agentA.profileId,
        dealType: ListingType.SALE,
        stage: DealStage.NEGOTIATION,
        currency: 'SGD',
        expectedValue: '1000000',
      },
    });
    ids.dealOfA = deal.id;
  });

  async function signIn(email: string): Promise<TestBrowser> {
    const browser = await new TestBrowser(context.server).init();
    const path =
      email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  }

  function upload(
    browser: TestBrowser,
    recordType: string,
    recordId: string,
    type: DocumentType = DocumentType.OTHER,
    file: Buffer = PDF,
    name = 'file.pdf',
  ) {
    return browser.uploadWith('/api/documents', file, name, {
      type,
      recordType,
      recordId,
    });
  }

  async function uploaded(
    browser: TestBrowser,
    recordType: string,
    recordId: string,
    type: DocumentType = DocumentType.OTHER,
  ): Promise<Doc> {
    const response = await upload(browser, recordType, recordId, type);
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body as Doc;
  }

  function recordPage(
    browser: TestBrowser,
    recordType: string,
    recordId: string,
  ) {
    return browser.get(
      `/api/documents?recordType=${recordType}&recordId=${recordId}&pageSize=50`,
    );
  }

  describe('access', () => {
    it('answers 401 without a session and 403 to clients', async () => {
      const anonymous = await new TestBrowser(context.server).init();
      await anonymous.get('/api/documents').expect(401);
      await createTestUser(context.prisma, { email: 'c@example.com' });
      const client = await signIn('c@example.com');
      await client.get('/api/documents').expect(403);
    });
  });

  describe('uploading', () => {
    it('stores the file privately under a random name and audits it', async () => {
      const a = await signIn(A_EMAIL);
      const response = await upload(
        a,
        'CLIENT',
        ids.clientOfA,
        DocumentType.IDENTITY,
        PDF,
        'Passport scan.pdf',
      );
      expect(response.status, JSON.stringify(response.body)).toBe(201);
      const doc = response.body as Doc;
      expect(doc).toMatchObject({
        type: DocumentType.IDENTITY,
        fileName: 'Passport scan.pdf',
        format: 'pdf',
        sensitive: true,
        canEdit: true,
        record: { type: 'CLIENT', id: ids.clientOfA, label: 'Clara Lee' },
        agent: { id: agentA.userId },
      });
      const row = await context.prisma.document.findUniqueOrThrow({
        where: { id: doc.id },
      });
      expect(row.storageKey).toMatch(
        new RegExp(`/documents/client/${ids.clientOfA}/[0-9a-f-]{36}\\.pdf$`),
      );
      expect(row.isPrivate).toBe(true);
      expect(storage.documents.get(row.storageKey)).toEqual(PDF);
      const audit = await context.prisma.auditLog.findFirstOrThrow({
        where: { action: 'document.uploaded', entityId: doc.id },
      });
      expect(audit.actorId).toBe(agentA.userId);
    });

    it('accepts images and checks the real type, not the name', async () => {
      const a = await signIn(A_EMAIL);
      const image = await upload(
        a,
        'PROPERTY',
        ids.listingOfA,
        DocumentType.FLOOR_PLAN,
        PNG,
        'plan.png',
      );
      expect(image.status).toBe(201);
      expect((image.body as Doc).format).toBe('png');
      const fake = await upload(
        a,
        'PROPERTY',
        ids.listingOfA,
        DocumentType.OTHER,
        EXE,
        'invoice.pdf',
      );
      expect(fake.status).toBe(400);
      expect((fake.body as { code: string }).code).toBe(
        'STORAGE_FILE_TYPE_NOT_ALLOWED',
      );
      const big = await upload(
        a,
        'PROPERTY',
        ids.listingOfA,
        DocumentType.OTHER,
        Buffer.concat([PDF, Buffer.alloc(10 * 1024 * 1024)]),
      );
      expect(big.status).toBe(400);
      expect((big.body as { code: string }).code).toBe(
        'STORAGE_FILE_TOO_LARGE',
      );
      const none = await a.post('/api/documents', {
        type: 'OTHER',
        recordType: 'PROPERTY',
        recordId: ids.listingOfA,
      });
      expect((none.body as { code: string }).code).toBe(
        'DOCUMENT_FILE_MISSING',
      );
      expect(storage.documents.size).toBe(1);
    });

    it('lets agents upload to their own records only; admins to any', async () => {
      const a = await signIn(A_EMAIL);
      const b = await signIn(B_EMAIL);
      const admin = await signIn(ADMIN_EMAIL);
      for (const [type, id] of [
        ['CLIENT', ids.clientOfA],
        ['OWNER', ids.ownerOfA],
        ['PROPERTY', ids.draftOfA],
        ['DEAL', ids.dealOfA],
      ] as const) {
        expect((await upload(a, type, id)).status).toBe(201);
        expect((await upload(admin, type, id)).status).toBe(201);
      }
      // B can read A's shared listing, and A's deal on B's listing: 403.
      expect((await upload(b, 'PROPERTY', ids.listingOfA)).status).toBe(403);
      expect((await upload(b, 'DEAL', ids.dealOfA)).status).toBe(403);
      // Records B cannot read are not revealed.
      for (const [type, id] of [
        ['CLIENT', ids.clientOfA],
        ['OWNER', ids.ownerOfA],
        ['PROPERTY', ids.draftOfA],
        ['CLIENT', UNKNOWN_ID],
      ] as const) {
        const response = await upload(b, type, id);
        expect(response.status).toBe(404);
        expect((response.body as { code: string }).code).toBe(
          'DOCUMENT_RECORD_NOT_FOUND',
        );
      }
      expect(storage.documents.size).toBe(8);
    });

    it('allows at most 50 documents per record', async () => {
      const a = await signIn(A_EMAIL);
      await context.prisma.document.createMany({
        data: Array.from({ length: 50 }, (_, index) => ({
          type: DocumentType.OTHER,
          fileName: `f${index}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: 10,
          storageKey: `realtia/test/documents/x/${index}.pdf`,
          uploadedById: agentA.userId,
          clientId: ids.clientOfA,
        })),
      });
      const response = await upload(a, 'CLIENT', ids.clientOfA);
      expect(response.status).toBe(409);
      expect((response.body as { code: string }).code).toBe(
        'DOCUMENT_LIMIT_REACHED',
      );
      expect(storage.documents.size).toBe(0);
    });
  });

  describe('seeing and downloading', () => {
    it('hides sensitive files from other agents on a shared listing', async () => {
      const a = await signIn(A_EMAIL);
      const b = await signIn(B_EMAIL);
      const plan = await uploaded(
        a,
        'PROPERTY',
        ids.listingOfA,
        DocumentType.FLOOR_PLAN,
      );
      const deed = await uploaded(
        a,
        'PROPERTY',
        ids.listingOfA,
        DocumentType.TITLE_DEED,
      );

      const mine = (await recordPage(a, 'PROPERTY', ids.listingOfA).expect(200))
        .body as Page;
      expect(mine.items.map((doc) => doc.id).sort()).toEqual(
        [plan.id, deed.id].sort(),
      );
      expect(mine.canUpload).toBe(true);

      const theirs = (
        await recordPage(b, 'PROPERTY', ids.listingOfA).expect(200)
      ).body as Page;
      expect(theirs.items.map((doc) => doc.id)).toEqual([plan.id]);
      expect(theirs.items[0].canEdit).toBe(false);
      expect(theirs.canUpload).toBe(false);
      await b.get(`/api/documents/${plan.id}/download`).expect(200);
      await b.get(`/api/documents/${deed.id}/download`).expect(404);

      // A draft is not shared: the record is not revealed at all.
      await recordPage(b, 'PROPERTY', ids.draftOfA).expect(404);
      await recordPage(b, 'CLIENT', ids.clientOfA).expect(404);
    });

    it('shows the listing agent a deal’s files, but not the signed contract', async () => {
      const a = await signIn(A_EMAIL);
      const b = await signIn(B_EMAIL);
      const other = await uploaded(a, 'DEAL', ids.dealOfA, DocumentType.OTHER);
      await uploaded(a, 'DEAL', ids.dealOfA, DocumentType.FINANCIAL);
      const signed = await context.prisma.document.create({
        data: {
          type: DocumentType.CONTRACT,
          fileName: 'signed.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 10,
          storageKey: 'realtia/test/contracts/x/signed.pdf',
          uploadedById: agentA.userId,
          dealId: ids.dealOfA,
          contractFile: true,
        },
      });
      const listing = (await recordPage(b, 'DEAL', ids.dealOfA).expect(200))
        .body as Page;
      expect(listing.items.map((doc) => doc.id)).toEqual([other.id]);
      await b.get(`/api/documents/${signed.id}/download`).expect(404);

      const own = (await recordPage(a, 'DEAL', ids.dealOfA).expect(200))
        .body as Page;
      expect(own.items).toHaveLength(3);
      const contract = own.items.find((doc) => doc.id === signed.id)!;
      expect(contract).toMatchObject({ contractFile: true, canEdit: false });
      // Contract PDFs are managed in Contracts.
      await a
        .patch(`/api/documents/${signed.id}`, { fileName: 'x' })
        .expect(403);
      await a.delete(`/api/documents/${signed.id}`).expect(403);
      const c = await signIn(C_EMAIL);
      await recordPage(c, 'DEAL', ids.dealOfA).expect(404);
    });

    it('gives a 5-minute link and audits sensitive downloads only', async () => {
      const a = await signIn(A_EMAIL);
      const admin = await signIn(ADMIN_EMAIL);
      const plan = await uploaded(
        a,
        'PROPERTY',
        ids.listingOfA,
        DocumentType.FLOOR_PLAN,
      );
      const id = await uploaded(
        a,
        'CLIENT',
        ids.clientOfA,
        DocumentType.IDENTITY,
      );
      const link = (await a.get(`/api/documents/${id.id}/download`).expect(200))
        .body as { url: string; expiresAt: string };
      const expires = Number(new URL(link.url).searchParams.get('expires_at'));
      expect(expires * 1000 - Date.now()).toBeLessThanOrEqual(5 * 60_000);
      expect(expires * 1000 - Date.now()).toBeGreaterThan(4 * 60_000);
      await admin.get(`/api/documents/${id.id}/download`).expect(200);
      await a.get(`/api/documents/${plan.id}/download`).expect(200);

      const audits = await context.prisma.auditLog.findMany({
        where: { action: 'document.downloaded' },
        orderBy: { createdAt: 'asc' },
      });
      expect(audits.map((row) => [row.entityId, row.actorId])).toEqual([
        [id.id, agentA.userId],
        [id.id, adminId],
      ]);
    });
  });

  describe('changing', () => {
    it('lets the uploader rename and retype on their own record', async () => {
      const a = await signIn(A_EMAIL);
      const doc = await uploaded(a, 'CLIENT', ids.clientOfA);
      const response = await a
        .patch(`/api/documents/${doc.id}`, {
          fileName: 'Bank statement',
          type: DocumentType.FINANCIAL,
        })
        .expect(200);
      expect(response.body).toMatchObject({
        fileName: 'Bank statement.pdf',
        type: DocumentType.FINANCIAL,
        sensitive: true,
      });
      const audit = await context.prisma.auditLog.findFirstOrThrow({
        where: { action: 'document.updated', entityId: doc.id },
      });
      expect(audit.changes).toMatchObject({
        before: { fileName: 'file.pdf', type: 'OTHER' },
        after: { fileName: 'Bank statement.pdf', type: 'FINANCIAL' },
      });
    });

    it('refuses agents on uploads that are not theirs; admins may', async () => {
      const a = await signIn(A_EMAIL);
      const b = await signIn(B_EMAIL);
      const admin = await signIn(ADMIN_EMAIL);
      const byAdmin = await uploaded(admin, 'PROPERTY', ids.listingOfA);
      expect(byAdmin.canEdit).toBe(true);
      await a
        .patch(`/api/documents/${byAdmin.id}`, { fileName: 'x' })
        .expect(403);
      await a.delete(`/api/documents/${byAdmin.id}`).expect(403);
      const byA = await uploaded(a, 'PROPERTY', ids.listingOfA);
      await b.patch(`/api/documents/${byA.id}`, { fileName: 'x' }).expect(403);
      await b.delete(`/api/documents/${byA.id}`).expect(403);
      await admin
        .patch(`/api/documents/${byA.id}`, { fileName: 'y' })
        .expect(200);
      await admin.delete(`/api/documents/${byA.id}`).expect(204);
    });

    it('soft-deletes, then an admin restores within 30 days', async () => {
      const a = await signIn(A_EMAIL);
      const admin = await signIn(ADMIN_EMAIL);
      const doc = await uploaded(a, 'CLIENT', ids.clientOfA);
      await a.delete(`/api/documents/${doc.id}`).expect(204);
      await a.delete(`/api/documents/${doc.id}`).expect(404);
      await a.get(`/api/documents/${doc.id}/download`).expect(404);
      expect(
        ((await recordPage(a, 'CLIENT', ids.clientOfA)).body as Page).total,
      ).toBe(0);
      // The file stays in storage for the 30 days.
      expect(storage.documents.size).toBe(1);

      await a.get('/api/documents?deleted=true').expect(403);
      const deleted = (
        await admin.get('/api/documents?deleted=true').expect(200)
      ).body as Page;
      expect(deleted.items.map((item) => [item.id, item.canRestore])).toEqual([
        [doc.id, true],
      ]);
      await a.post(`/api/documents/${doc.id}/restore`).expect(403);
      await admin.post(`/api/documents/${doc.id}/restore`).expect(200);
      await a.get(`/api/documents/${doc.id}/download`).expect(200);
      const actions = await context.prisma.auditLog.findMany({
        where: { entityId: doc.id },
        orderBy: { createdAt: 'asc' },
        select: { action: true },
      });
      expect(actions.map((row) => row.action)).toEqual([
        'document.uploaded',
        'document.deleted',
        'document.restored',
      ]);

      await a.delete(`/api/documents/${doc.id}`).expect(204);
      await context.prisma.document.update({
        where: { id: doc.id },
        data: { deletedAt: new Date(Date.now() - 31 * DAY_MS) },
      });
      const late = await admin.post(`/api/documents/${doc.id}/restore`);
      expect(late.status).toBe(409);
      expect((late.body as { code: string }).code).toBe(
        'DOCUMENT_RESTORE_NOT_ALLOWED',
      );
    });

    it('deletes a record’s documents with the record, and keeps them on reassignment', async () => {
      const a = await signIn(A_EMAIL);
      const admin = await signIn(ADMIN_EMAIL);
      const onOwner = await uploaded(a, 'OWNER', ids.ownerOfA);
      // Documents belong to the record: a new agent takes them over.
      await context.prisma.owner.update({
        where: { id: ids.ownerOfA },
        data: { assignedAgentId: agentB.profileId },
      });
      const b = await signIn(B_EMAIL);
      const moved = (await recordPage(b, 'OWNER', ids.ownerOfA).expect(200))
        .body as Page;
      expect(moved.items.map((doc) => doc.id)).toEqual([onOwner.id]);
      await recordPage(a, 'OWNER', ids.ownerOfA).expect(404);

      const onClient = await uploaded(a, 'CLIENT', ids.clientOfA);
      await context.prisma.deal.delete({ where: { id: ids.dealOfA } });
      await a.delete(`/api/clients/${ids.clientOfA}`).expect(204);
      const row = await context.prisma.document.findUniqueOrThrow({
        where: { id: onClient.id },
      });
      expect(row.deletedAt).not.toBeNull();
      // The record is gone, so the document cannot be restored.
      const restore = await admin.post(`/api/documents/${onClient.id}/restore`);
      expect(restore.status).toBe(409);
    });
  });

  describe('documents pages', () => {
    it('lists agents their own records only; admins everything, filtered', async () => {
      const a = await signIn(A_EMAIL);
      const b = await signIn(B_EMAIL);
      const admin = await signIn(ADMIN_EMAIL);
      const plan = await uploaded(
        a,
        'PROPERTY',
        ids.listingOfA,
        DocumentType.FLOOR_PLAN,
      );
      const ofB = await uploaded(
        b,
        'PROPERTY',
        ids.listingOfB,
        DocumentType.OTHER,
      );
      const passport = await uploaded(
        admin,
        'CLIENT',
        ids.clientOfA,
        DocumentType.IDENTITY,
      );
      await a
        .patch(`/api/documents/${plan.id}`, { fileName: 'Level 3 plan' })
        .expect(200);

      const mine = (await a.get('/api/documents').expect(200)).body as Page;
      expect(mine.items.map((doc) => doc.id)).toEqual([passport.id, plan.id]);
      const theirs = (await b.get('/api/documents').expect(200)).body as Page;
      expect(theirs.items.map((doc) => doc.id)).toEqual([ofB.id]);

      const all = (await admin.get('/api/documents').expect(200)).body as Page;
      expect(all.total).toBe(3);
      const query = async (params: string) =>
        (
          (await admin.get(`/api/documents?${params}`).expect(200)).body as Page
        ).items.map((doc) => doc.id);
      expect(await query('type=IDENTITY')).toEqual([passport.id]);
      expect(await query('recordType=PROPERTY')).toEqual([ofB.id, plan.id]);
      expect(await query(`agentId=${agentB.userId}`)).toEqual([ofB.id]);
      expect(await query(`uploadedById=${adminId}`)).toEqual([passport.id]);
      expect(await query('search=level%203')).toEqual([plan.id]);
      expect(await query('search=%25')).toEqual([]);
      const today = new Date().toISOString().slice(0, 10);
      expect(await query(`from=${today}&to=${today}`)).toHaveLength(3);
      expect(await query('to=2020-01-01')).toEqual([]);

      const uploaders = (await a.get('/api/documents/uploaders').expect(200))
        .body as { id: string }[];
      expect(uploaders.map((user) => user.id).sort()).toEqual(
        [agentA.userId, adminId].sort(),
      );
    });
  });

  describe('purge', () => {
    it('removes files 30 days after delete, once', async () => {
      const a = await signIn(A_EMAIL);
      const old = await uploaded(a, 'CLIENT', ids.clientOfA);
      const recent = await uploaded(a, 'CLIENT', ids.clientOfA);
      const live = await uploaded(a, 'CLIENT', ids.clientOfA);
      await a.delete(`/api/documents/${old.id}`).expect(204);
      await a.delete(`/api/documents/${recent.id}`).expect(204);
      await context.prisma.document.update({
        where: { id: old.id },
        data: { deletedAt: new Date(Date.now() - 31 * DAY_MS) },
      });
      const purge = context.app.get(DocumentPurge);
      expect(await purge.run(new Date())).toBe(1);
      expect(await purge.run(new Date())).toBe(0);
      const left = await context.prisma.document.findMany({
        select: { id: true },
      });
      expect(left.map((row) => row.id).sort()).toEqual(
        [recent.id, live.id].sort(),
      );
      expect(storage.documents.size).toBe(2);
    });
  });
});
