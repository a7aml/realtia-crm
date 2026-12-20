import { vi } from 'vitest';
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
import { AuditService } from '../src/modules/audit/audit.service.js';
import { NotificationsService } from '../src/modules/notifications/notifications.service.js';
import { PrivacyCopyBuilder } from '../src/modules/privacy/privacy-copy.builder.js';
import { PrivacyMaintenance } from '../src/modules/privacy/privacy-maintenance.service.js';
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

const ADMIN = 'admin@example.com';
const AGENT = 'agent@example.com';
const CLARA = 'clara@example.com';
const OWEN = 'owen@example.com';
const DAY_MS = 86_400_000;

interface Mine {
  id: string;
  kind: string;
  status: string;
  downloadable: boolean;
  refusalReason: string | null;
}
interface Detail extends Mine {
  personName: string;
  overdue: boolean;
  preview: {
    hasLogin: boolean;
    erased: { item: string; count: number }[];
    kept: { item: string; count: number }[];
    blockers: { kind: string; label: string }[];
  } | null;
}
type Copy = {
  record: Record<string, unknown>;
  account: { email: string } | null;
  preferences: { areas: string[] } | null;
  deals: { offers: { madeBy: string }[] }[];
  messages: { from: string; body: string }[];
  documents: { name: string }[];
  viewings?: { property: string }[];
};

describe('Personal data requests (e2e)', () => {
  let context: TestContext;
  const storage = new FakeStorage();
  const queue = { add: vi.fn() };
  let builder: PrivacyCopyBuilder;
  let maintenance: PrivacyMaintenance;
  let agent: TestAgent;
  let ids: {
    clara: string;
    claraUser: string;
    owen: string;
    owenUser: string;
    loft: string;
    deal: string;
    doc: string;
    docKey: string;
    conversation: string;
  };

  beforeAll(async () => {
    context = await createTestApp([{ token: StorageService, value: storage }]);
    // The worker's services, wired to the test app's providers.
    const notifications = context.app.get(NotificationsService);
    builder = new PrivacyCopyBuilder(
      context.prisma,
      storage,
      context.app.get(AuditService),
      notifications,
    );
    maintenance = new PrivacyMaintenance(
      context.prisma,
      storage,
      notifications,
      queue as never,
    );
  });

  afterAll(async () => {
    await context.app.close();
  });

  beforeEach(async () => {
    await resetState(context);
    storage.reset();
    queue.add.mockReset();
    await createTestUser(context.prisma, {
      email: ADMIN,
      role: UserRole.ADMIN,
    });
    agent = await createTestAgent(context.prisma, AGENT);
    const claraUser = await createTestUser(context.prisma, { email: CLARA });
    const owenUser = await createTestUser(context.prisma, {
      email: OWEN,
      role: UserRole.OWNER,
    });
    const owen = await context.prisma.owner.create({
      data: {
        type: OwnerType.SELLER,
        firstName: 'Owen',
        lastName: 'Ng',
        email: OWEN,
        phone: '+6590000001',
        notes: 'prefers mornings',
        assignedAgentId: agent.profileId,
        userId: owenUser,
      },
    });
    const clara = await context.prisma.client.create({
      data: {
        leadSourceId: await testLeadSourceId(context.prisma),
        firstName: 'Clara',
        lastName: 'Tan',
        email: CLARA,
        phone: '+6590000002',
        notes: 'internal: tough negotiator',
        intent: 'BUY',
        status: ClientStatus.ACTIVE,
        assignedAgentId: agent.profileId,
        userId: claraUser,
        preference: { create: { areas: ['Marina'] } },
      },
    });
    const loft = await context.prisma.property.create({
      data: {
        ownerId: owen.id,
        agentId: agent.profileId,
        title: 'Marina loft',
        listingType: ListingType.SALE,
        propertyType: 'CONDO',
        status: PropertyStatus.UNDER_OFFER,
        price: '1500000',
        currency: 'SGD',
        addressLine: '8 Marina Way',
        city: 'Singapore',
        country: 'SG',
      },
    });
    const deal = await context.prisma.deal.create({
      data: {
        clientId: clara.id,
        propertyId: loft.id,
        agentId: agent.profileId,
        dealType: ListingType.SALE,
        stage: DealStage.NEGOTIATION,
        currency: 'SGD',
      },
    });
    await context.prisma.offer.create({
      data: {
        dealId: deal.id,
        madeBy: 'CLIENT',
        amount: '1400000',
        currency: 'SGD',
        status: 'PENDING',
      },
    });
    await context.prisma.viewing.create({
      data: {
        agentId: agent.profileId,
        clientId: clara.id,
        propertyId: loft.id,
        scheduledAt: new Date(Date.now() - DAY_MS),
        status: 'COMPLETED',
        notes: 'liked the view',
        feedback: 'too small',
        rating: 4,
      },
    });
    await context.prisma.savedProperty.create({
      data: { clientId: clara.id, propertyId: loft.id },
    });
    const conversation = await context.prisma.conversation.create({
      data: {
        type: 'AGENT_CLIENT',
        clientId: clara.id,
        participants: {
          create: [{ userId: agent.userId }, { userId: claraUser }],
        },
        messages: {
          create: [
            { senderId: claraUser, body: 'Is it still free?' },
            { senderId: agent.userId, body: 'Yes it is' },
          ],
        },
      },
    });
    const doc = await storage.uploadPrivateDocument(
      'documents/x',
      Buffer.from('id'),
    );
    const document = await context.prisma.document.create({
      data: {
        type: DocumentType.IDENTITY,
        fileName: 'passport.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 2,
        storageKey: doc.storageKey,
        uploadedById: agent.userId,
        clientId: clara.id,
      },
    });
    await context.prisma.activity.create({
      data: {
        type: 'CALL',
        subject: 'Called Clara',
        body: 'She mentioned her divorce',
        createdById: agent.userId,
        clientId: clara.id,
      },
    });
    await context.prisma.task.create({
      data: {
        title: 'Send Clara the brochure',
        assignedToId: agent.userId,
        createdById: agent.userId,
        clientId: clara.id,
      },
    });
    await context.prisma.notification.create({
      data: {
        userId: agent.userId,
        type: 'SYSTEM',
        title: 'Clara Tan uploaded a document',
        link: `/clients/${clara.id}`,
      },
    });
    ids = {
      clara: clara.id,
      claraUser,
      owen: owen.id,
      owenUser,
      loft: loft.id,
      deal: deal.id,
      doc: document.id,
      docKey: doc.storageKey,
      conversation: conversation.id,
    };
  });

  async function signIn(email: string) {
    const browser = await new TestBrowser(context.server).init();
    const path = email === ADMIN ? '/api/auth/admin/sign-in' : undefined;
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  }

  const copyOf = async (requestId: string): Promise<Copy> => {
    const row = await context.prisma.privacyRequest.findUniqueOrThrow({
      where: { id: requestId },
    });
    const file = storage.documents.get(row.storageKey ?? '');
    return JSON.parse(file?.toString('utf8') ?? 'null') as Copy;
  };

  it('gives a portal client a copy of their data, without other people or notes', async () => {
    const clara = await signIn(CLARA);
    const created = (await clara.post('/api/privacy/access').expect(202))
      .body as Mine;
    expect(created).toMatchObject({ kind: 'ACCESS', status: 'PENDING' });
    const again = await clara.post('/api/privacy/access').expect(409);
    expect((again.body as { code: string }).code).toBe(
      'PRIVACY_REQUEST_ALREADY_PENDING',
    );
    await clara.get(`/api/privacy/access/${created.id}/download`).expect(409);

    expect(await builder.build(created.id, true, null)).toBe('READY');
    const mine = (await clara.get('/api/privacy/my-requests').expect(200))
      .body as Mine[];
    expect(mine).toEqual([
      expect.objectContaining({ status: 'COMPLETED', downloadable: true }),
    ]);
    const link = (
      await clara.get(`/api/privacy/access/${created.id}/download`).expect(200)
    ).body as { url: string };
    expect(link.url).toContain('.json');

    const copy = await copyOf(created.id);
    expect(copy.record).toMatchObject({ firstName: 'Clara', email: CLARA });
    expect(copy.record).not.toHaveProperty('notes');
    expect(copy.account?.email).toBe(CLARA);
    expect(copy.preferences?.areas).toEqual(['Marina']);
    expect(copy.deals[0].offers[0].madeBy).toBe('you');
    expect(copy.viewings).toEqual([
      expect.objectContaining({ property: 'Marina loft' }),
    ]);
    expect(copy.messages.map((m) => m.from)).toEqual(['you', 'agent']);
    expect(copy.documents).toEqual([
      expect.objectContaining({ name: 'passport.pdf' }),
    ]);
    const text = JSON.stringify(copy);
    expect(text).not.toContain('Owen');
    expect(text).not.toContain('tough negotiator');
    expect(text).not.toContain('liked the view');

    const bell = await context.prisma.notification.findMany({
      where: { userId: ids.claraUser },
    });
    expect(bell.map((n) => n.title)).toContain(
      'Your copy of your data is ready',
    );
    const actions = await context.prisma.auditLog.findMany({
      where: { entityId: created.id },
      select: { action: true },
    });
    expect(actions.map((a) => a.action).sort()).toEqual([
      'privacy.export_ready',
      'privacy.requested',
    ]);
    // §2: deleted 7 days after it is ready.
    await maintenance.expireFiles(new Date(Date.now() + 8 * DAY_MS));
    expect(storage.documents.size).toBe(1); // only the passport is left
    await clara.get(`/api/privacy/access/${created.id}/download`).expect(410);
  });

  it('erases a client after admin approval, keeping the money records', async () => {
    const clara = await signIn(CLARA);
    const wrong = await clara
      .post('/api/privacy/erasure', { email: 'other@example.com' })
      .expect(400);
    expect((wrong.body as { code: string }).code).toBe(
      'PRIVACY_EMAIL_MISMATCH',
    );
    const first = (
      await clara.post('/api/privacy/erasure', { email: CLARA.toUpperCase() })
    ).body as Mine;
    expect(first.status).toBe('PENDING');
    await clara.post(`/api/privacy/erasure/${first.id}/cancel`).expect(200);
    await clara.post(`/api/privacy/erasure/${first.id}/cancel`).expect(409);
    const request = (
      await clara.post('/api/privacy/erasure', { email: CLARA }).expect(201)
    ).body as Mine;
    // Assistant conversations about Clara, about her deal, and about the loft.
    const chat = (title: string, referencedIds: string[]) =>
      context.prisma.assistantConversation.create({
        data: {
          userId: agent.userId,
          title,
          messages: {
            create: [
              { role: 'USER', content: title },
              { role: 'TOOL', toolName: 'find_records', referencedIds },
            ],
          },
        },
      });
    const aboutClara = await chat('About Clara', [ids.clara]);
    const aboutDeal = await chat('About her deal', [ids.deal]);
    const aboutLoft = await chat('About the loft', [ids.loft]);

    const admin = await signIn(ADMIN);
    const adminBell = await admin.get('/api/notifications').expect(200);
    expect(JSON.stringify(adminBell.body)).toContain(
      'New request to erase personal data',
    );
    const detail = (
      await admin.get(`/api/admin/privacy-requests/${request.id}`).expect(200)
    ).body as Detail;
    expect(detail.personName).toBe('Clara Tan');
    expect(detail.preview?.hasLogin).toBe(true);
    expect(detail.preview?.blockers).toEqual([
      expect.objectContaining({ kind: 'DEAL' }),
    ]);
    const blocked = await admin
      .post(`/api/admin/privacy-requests/${request.id}/approve`, {
        name: 'Clara Tan',
      })
      .expect(409);
    expect((blocked.body as { code: string }).code).toBe(
      'PRIVACY_ERASURE_BLOCKED',
    );

    await context.prisma.deal.update({
      where: { id: ids.deal },
      data: {
        stage: DealStage.LOST,
        lostReason: 'PRICE',
        lostAtStage: DealStage.NEGOTIATION,
        closedAt: new Date(),
      },
    });
    await admin
      .post(`/api/admin/privacy-requests/${request.id}/approve`, {
        name: 'Clara',
      })
      .expect(400);
    const done = (
      await admin
        .post(`/api/admin/privacy-requests/${request.id}/approve`, {
          name: '  clara   tan ',
        })
        .expect(200)
    ).body as Detail;
    expect(done.status).toBe('COMPLETED');
    expect(done.personName).toBe('Erased client');

    const client = await context.prisma.client.findUniqueOrThrow({
      where: { id: ids.clara },
    });
    expect(client).toMatchObject({
      firstName: 'Erased',
      lastName: 'client',
      email: null,
      phone: null,
      notes: null,
      userId: null,
    });
    expect(client.erasedAt).not.toBeNull();
    expect(client.deletedAt).not.toBeNull();
    const user = await context.prisma.user.findUniqueOrThrow({
      where: { id: ids.claraUser },
    });
    expect(user.email).toBe(`erased-${ids.claraUser}@erased.invalid`);
    expect(user.status).toBe('SUSPENDED');
    await clara.get('/api/account').expect(401);
    await new TestBrowser(context.server)
      .init()
      .then((b) => b.signIn(CLARA, TEST_PASSWORD).expect(401));

    const p = context.prisma;
    expect(await p.clientPreference.count()).toBe(0);
    expect(await p.savedProperty.count()).toBe(0);
    expect(await p.document.count({ where: { id: ids.doc } })).toBe(0);
    expect(await p.conversation.count()).toBe(0);
    expect(await p.message.count()).toBe(0);
    const chatsLeft = await p.assistantConversation.findMany({
      select: { id: true },
    });
    expect(chatsLeft.map((row) => row.id)).toEqual([aboutLoft.id]);
    expect(
      await p.assistantMessage.count({
        where: { conversationId: { in: [aboutClara.id, aboutDeal.id] } },
      }),
    ).toBe(0);
    expect(
      await p.notification.count({ where: { link: `/clients/${ids.clara}` } }),
    ).toBe(0);
    expect(await p.activity.findFirstOrThrow()).toMatchObject({
      subject: 'Erased',
      body: null,
      type: 'CALL',
    });
    expect(await p.task.findFirstOrThrow()).toMatchObject({
      title: 'Erased',
      status: 'CANCELLED',
    });
    expect(await p.viewing.findFirstOrThrow()).toMatchObject({
      notes: null,
      feedback: null,
      rating: 4,
    });
    expect(await p.deal.count()).toBe(1);
    expect(await p.offer.count()).toBe(1);
    const agentBell = await p.notification.findMany({
      where: { userId: agent.userId },
    });
    expect(agentBell.map((n) => n.title)).toContain(
      'A client record you handled was erased',
    );
    expect(JSON.stringify(agentBell)).not.toContain('Clara');
    const audit = await p.auditLog.findFirstOrThrow({
      where: { action: 'privacy.erased' },
    });
    expect(JSON.stringify(audit.changes)).toContain(ids.clara);
    expect(JSON.stringify(audit.changes)).not.toContain('Clara');
    // The address can sign up again.
    await createTestUser(p, { email: CLARA });
  });

  it('lets the admin refuse with a reason the person hears', async () => {
    const owen = await signIn(OWEN);
    const request = (
      await owen.post('/api/privacy/erasure', { email: OWEN }).expect(201)
    ).body as Mine;
    const admin = await signIn(ADMIN);
    const detail = (
      await admin.get(`/api/admin/privacy-requests/${request.id}`).expect(200)
    ).body as Detail;
    expect(detail.preview?.blockers.map((b) => b.kind)).toEqual([
      'DEAL',
      'PROPERTY',
    ]);
    await admin
      .post(`/api/admin/privacy-requests/${request.id}/refuse`, { reason: '' })
      .expect(400);
    const refused = (
      await admin
        .post(`/api/admin/privacy-requests/${request.id}/refuse`, {
          reason: 'Your flat is still under offer.',
        })
        .expect(200)
    ).body as Detail;
    expect(refused).toMatchObject({
      status: 'REFUSED',
      refusalReason: 'Your flat is still under offer.',
      preview: null,
    });
    const bell = await context.prisma.notification.findFirstOrThrow({
      where: { userId: ids.owenUser },
    });
    expect(bell).toMatchObject({
      title: 'Your request to delete your data was refused',
      body: 'Your flat is still under offer.',
    });
    const mine = (await owen.get('/api/privacy/my-requests').expect(200))
      .body as Mine[];
    expect(mine[0]).toMatchObject({ status: 'REFUSED' });
  });

  it('lets the admin record a request for someone without a login', async () => {
    await context.prisma.owner.update({
      where: { id: ids.owen },
      data: { userId: null },
    });
    const admin = await signIn(ADMIN);
    const created = (
      await admin
        .post('/api/admin/privacy-requests', {
          kind: 'ACCESS',
          ownerId: ids.owen,
        })
        .expect(201)
    ).body as Detail;
    expect(created.status).toBe('PENDING');
    await builder.build(created.id, true, null);
    const copy = await copyOf(created.id);
    expect(copy.record).toMatchObject({
      firstName: 'Owen',
      phone: '+6590000001',
    });
    expect(copy.account).toBeNull();
    expect(copy.deals[0].offers[0].madeBy).toBe('buyer');
    expect(JSON.stringify(copy)).not.toContain('Clara');
    await admin
      .get(`/api/admin/privacy-requests/${created.id}/download`)
      .expect(200);
    const list = (
      await admin.get('/api/admin/privacy-requests?kind=ACCESS').expect(200)
    ).body as { items: Detail[]; total: number };
    expect(list.total).toBe(1);
    await admin
      .post('/api/admin/privacy-requests', {
        kind: 'ERASURE',
        clientId: ids.clara,
        ownerId: ids.owen,
      })
      .expect(404);
  });

  it('is for admins and portal users only', async () => {
    const asAgent = await signIn(AGENT);
    await asAgent.get('/api/admin/privacy-requests').expect(403);
    await asAgent.post('/api/privacy/access').expect(403);
    const clara = await signIn(CLARA);
    await clara.get('/api/admin/privacy-requests').expect(403);
    await createTestUser(context.prisma, { email: 'new@example.com' });
    const unlinked = await signIn('new@example.com');
    const response = await unlinked.get('/api/privacy/my-requests').expect(404);
    expect((response.body as { code: string }).code).toBe('PRIVACY_NOT_LINKED');
  });

  it('reminds admins once before the due date, and requeues lost copies', async () => {
    const clara = await signIn(CLARA);
    const request = (
      await clara.post('/api/privacy/erasure', { email: CLARA }).expect(201)
    ).body as Mine;
    const soon = new Date(Date.now() + 24 * DAY_MS);
    expect(await maintenance.remindDueSoon(soon)).toBe(1);
    await maintenance.remindDueSoon(soon);
    const reminders = await context.prisma.notification.count({
      where: { dedupeKey: `privacy-due:${request.id}` },
    });
    expect(reminders).toBe(1);

    const access = (await clara.post('/api/privacy/access').expect(202))
      .body as Mine;
    expect(
      await maintenance.requeueStuckCopies(new Date(Date.now() + 3_600_000)),
    ).toBe(1);
    expect(queue.add).toHaveBeenCalledWith(
      'build-copy',
      expect.objectContaining({ requestId: access.id }),
      expect.anything(),
    );
    // Rows are kept 24 months.
    expect(await maintenance.deleteOldRows(new Date())).toBe(0);
  });
});
