import {
  OwnerType,
  PropertyStatus,
  UserRole,
} from '../src/generated/prisma/client.js';
import { MediaQueueService } from '../src/common/storage/media-queue.service.js';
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

const ADMIN_EMAIL = 'admin@example.com';
const AGENT_A_EMAIL = 'agent.a@example.com';
const AGENT_B_EMAIL = 'agent.b@example.com';
const CLIENT_EMAIL = 'client@example.com';
const UNKNOWN_ID = '0190a0b0-0000-7000-8000-000000000000';

interface PropertyBody {
  id: string;
  status: PropertyStatus;
  isMine: boolean;
  publishedAt: string | null;
  owner: { id: string } | null;
  agent: { id: string } | null;
  photos: { id: string; isCover: boolean; urls: { large: string } }[];
  nextStatuses: PropertyStatus[];
}

type Method = 'get' | 'post' | 'patch' | 'delete';
type Endpoint = [Method, string, object?];

const listing = (ownerId: string, overrides: object = {}) => ({
  ownerId,
  title: 'Bright condo near Orchard MRT',
  listingType: 'SALE',
  propertyType: 'CONDO',
  price: '1850000',
  addressLine: '1 Orchard Boulevard, #12-03',
  city: 'Singapore',
  district: 'Orchard',
  country: 'sg',
  bedrooms: 3,
  bathrooms: 2,
  sizeSqm: 110.5,
  features: ['Pool', ' Gym ', 'Pool'],
  ...overrides,
});

const label = ([method, path]: Endpoint) => `${method} ${path}`;

describe('Properties (e2e)', () => {
  let context: TestContext;
  let agentA: TestAgent;
  let agentB: TestAgent;
  let ownerA: string;
  let ownerB: string;
  const storage = new FakeStorage();
  const enqueueAssetDeletion = vi.fn();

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
    await createTestUser(context.prisma, {
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
    });
    await createTestUser(context.prisma, { email: CLIENT_EMAIL });
    agentA = await createTestAgent(context.prisma, AGENT_A_EMAIL);
    agentB = await createTestAgent(context.prisma, AGENT_B_EMAIL);
    ownerA = await createOwner(agentA, '+6591110001');
    ownerB = await createOwner(agentB, '+6591110002');
  });

  async function createOwner(agent: TestAgent, phone: string) {
    const owner = await context.prisma.owner.create({
      data: {
        type: OwnerType.BOTH,
        firstName: 'Owner',
        lastName: phone.slice(-4),
        phone,
        assignedAgentId: agent.profileId,
      },
    });
    return owner.id;
  }

  async function signIn(email: string): Promise<TestBrowser> {
    const browser = await new TestBrowser(context.server).init();
    const path =
      email === ADMIN_EMAIL ? '/api/auth/admin/sign-in' : '/api/auth/sign-in';
    await browser.signIn(email, TEST_PASSWORD, path).expect(200);
    return browser;
  }

  function call(browser: TestBrowser, [method, path, body]: Endpoint) {
    return method === 'get' || method === 'delete'
      ? browser[method](path)
      : browser[method](path, body);
  }

  async function createListing(
    agent: TestBrowser,
    ownerId: string,
    overrides: object = {},
  ): Promise<PropertyBody> {
    const response = await agent.post(
      '/api/properties',
      listing(ownerId, overrides),
    );
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    return response.body as PropertyBody;
  }

  /** The browser's upload flow: signature → direct upload → confirm. */
  async function addPhoto(agent: TestBrowser, id: string) {
    const ticket = await agent.post(
      `/api/properties/${id}/photos/upload-signature`,
    );
    expect(ticket.status).toBe(200);
    const storageKey = (ticket.body as { storageKey: string }).storageKey;
    storage.upload(storageKey);
    return agent.post(`/api/properties/${id}/photos`, { storageKey });
  }

  async function publishedListing(agent: TestBrowser, ownerId: string) {
    const created = await createListing(agent, ownerId);
    expect((await addPhoto(agent, created.id)).status).toBe(200);
    const published = await agent.post(`/api/properties/${created.id}/status`, {
      status: 'AVAILABLE',
    });
    expect(published.status).toBe(200);
    return published.body as PropertyBody;
  }

  const endpoints = (id: string, photoId = UNKNOWN_ID): Endpoint[] => [
    ['get', '/api/properties'],
    ['get', '/api/properties/districts'],
    ['get', `/api/properties/${id}`],
    ['post', '/api/properties', listing(UNKNOWN_ID)],
    ['patch', `/api/properties/${id}`, { title: 'Changed' }],
    ['post', `/api/properties/${id}/status`, { status: 'WITHDRAWN' }],
    ['delete', `/api/properties/${id}`],
    ['post', `/api/properties/${id}/photos/upload-signature`],
    ['post', `/api/properties/${id}/photos`, { storageKey: 'x' }],
    ['patch', `/api/properties/${id}/photos/order`, { photoIds: [photoId] }],
    ['post', `/api/properties/${id}/photos/${photoId}/cover`],
    ['delete', `/api/properties/${id}/photos/${photoId}`],
  ];
  const READS = 3;

  describe('access', () => {
    it('answers 401 everywhere without a session and 403 for clients', async () => {
      const anonymous = await new TestBrowser(context.server).init();
      const client = await signIn(CLIENT_EMAIL);
      for (const endpoint of endpoints(UNKNOWN_ID)) {
        expect((await call(anonymous, endpoint)).status, label(endpoint)).toBe(
          401,
        );
        expect((await call(client, endpoint)).status, label(endpoint)).toBe(
          403,
        );
      }
    });

    it('lets an admin read every listing, with the owner, but never write', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const draft = await createListing(agent, ownerA);
      const admin = await signIn(ADMIN_EMAIL);

      const detail = await admin.get(`/api/properties/${draft.id}`);
      expect(detail.status).toBe(200);
      expect(detail.body.owner.id).toBe(ownerA);
      expect(detail.body.nextStatuses).toEqual([]);

      for (const endpoint of endpoints(draft.id).slice(READS)) {
        const response = await call(admin, endpoint);
        expect(response.status, label(endpoint)).toBe(403);
        expect(response.body.code).toBe('AUTH_FORBIDDEN');
      }
    });

    it("hides another agent's draft entirely", async () => {
      const draft = await createListing(await signIn(AGENT_A_EMAIL), ownerA);
      const other = await signIn(AGENT_B_EMAIL);

      expect((await other.get(`/api/properties/${draft.id}`)).status).toBe(404);
      const all = await other.get('/api/properties').query({ listing: 'all' });
      expect(all.body.total).toBe(0);
    });

    it("shows another agent's live listing without the owner, read only", async () => {
      const live = await publishedListing(await signIn(AGENT_A_EMAIL), ownerA);
      const other = await signIn(AGENT_B_EMAIL);

      const detail = await other.get(`/api/properties/${live.id}`);
      expect(detail.status).toBe(200);
      expect(detail.body.owner).toBeNull();
      expect(detail.body.isMine).toBe(false);
      expect(detail.body.agent.id).toBe(agentA.userId);
      expect(JSON.stringify(detail.body)).not.toContain('+6591110001');

      const photoId = (detail.body as PropertyBody).photos[0].id;
      for (const endpoint of endpoints(live.id, photoId).slice(READS + 1)) {
        const response = await call(other, endpoint);
        expect(response.status, label(endpoint)).toBe(404);
      }
      const mine = await other.get('/api/properties');
      const all = await other.get('/api/properties').query({ listing: 'all' });
      expect(mine.body.total).toBe(0);
      expect(all.body.total).toBe(1);
    });
  });

  describe('create and edit', () => {
    it("creates a draft for one of the agent's owners", async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const created = await createListing(agent, ownerA);
      const row = await context.prisma.property.findUniqueOrThrow({
        where: { id: created.id },
      });
      expect(created.status).toBe('DRAFT');
      expect(created.isMine).toBe(true);
      expect(row.agentId).toBe(agentA.profileId);
      expect(row.currency).toBe('SGD');
      expect(row.country).toBe('SG');
      expect(row.features).toEqual(['Pool', 'Gym']);
      expect(row.sizeSqm?.toFixed(2)).toBe('110.50');
    });

    it("refuses another agent's or a deleted owner", async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const other = await agent.post('/api/properties', listing(ownerB));
      expect(other.status).toBe(400);
      expect(other.body.code).toBe('PROPERTY_OWNER_INVALID');

      await context.prisma.owner.update({
        where: { id: ownerA },
        data: { deletedAt: new Date() },
      });
      const deleted = await agent.post('/api/properties', listing(ownerA));
      expect(deleted.body.code).toBe('PROPERTY_OWNER_INVALID');
    });

    it('refuses fields the server sets and bad values', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      for (const bad of [
        { status: 'AVAILABLE' },
        { agentId: agentB.profileId },
        { price: '0' },
        { price: '-5' },
        { price: 1.234 },
        { bedrooms: -1 },
        { latitude: 95 },
      ]) {
        const response = await agent.post(
          '/api/properties',
          listing(ownerA, bad),
        );
        expect(response.status, JSON.stringify(bad)).toBe(400);
      }
    });

    it('keeps sold listings read-only', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const created = await createListing(agent, ownerA);
      await context.prisma.property.update({
        where: { id: created.id },
        data: { status: PropertyStatus.SOLD },
      });
      const response = await agent.patch(`/api/properties/${created.id}`, {
        title: 'New',
      });
      expect(response.status).toBe(409);
      expect(response.body.code).toBe('PROPERTY_READ_ONLY');
    });

    it('keeps a live listing publishable after an edit', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const live = await publishedListing(agent, ownerA);
      const response = await agent.patch(`/api/properties/${live.id}`, {
        district: '',
      });
      expect(response.status).toBe(409);
      expect(response.body.code).toBe('PROPERTY_NOT_PUBLISHABLE');
    });
  });

  describe('status', () => {
    it('follows the listing through its life', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const created = await createListing(agent, ownerA);
      const move = (status: string) =>
        agent.post(`/api/properties/${created.id}/status`, { status });

      const early = await move('AVAILABLE');
      expect(early.status).toBe(409);
      expect(early.body.code).toBe('PROPERTY_NOT_PUBLISHABLE');
      expect(early.body.details).toEqual([
        { field: 'photos', message: 'Add at least one photo.' },
      ]);

      expect((await addPhoto(agent, created.id)).status).toBe(200);
      const published = await move('AVAILABLE');
      expect(published.status).toBe(200);
      expect(published.body.publishedAt).not.toBeNull();
      expect(published.body.nextStatuses).toEqual(['RESERVED', 'WITHDRAWN']);

      expect((await move('RESERVED')).status).toBe(200);
      expect((await move('UNDER_OFFER')).status).toBe(200);
      const sold = await move('SOLD');
      expect(sold.status).toBe(409);
      expect(sold.body.code).toBe('PROPERTY_INVALID_STATUS_TRANSITION');
      expect((await move('WITHDRAWN')).status).toBe(200);
      expect((await move('DRAFT')).status).toBe(200);
      expect((await move('RESERVED')).status).toBe(409);
    });
  });

  describe('photos', () => {
    it('makes the first photo the cover and confirms a photo only once', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const created = await createListing(agent, ownerA);
      const first = (await addPhoto(agent, created.id)).body as PropertyBody;
      expect(first.photos).toHaveLength(1);
      expect(first.photos[0].isCover).toBe(true);
      expect(first.photos[0].urls.large).toContain('https://img.test/');

      const ticket = await agent.post(
        `/api/properties/${created.id}/photos/upload-signature`,
      );
      const storageKey = (ticket.body as { storageKey: string }).storageKey;
      storage.upload(storageKey);
      const confirm = () =>
        agent.post(`/api/properties/${created.id}/photos`, { storageKey });
      const [one, two] = await Promise.all([confirm(), confirm()]);
      expect([one.status, two.status]).toEqual([200, 200]);
      expect(
        await context.prisma.propertyImage.count({
          where: { propertyId: created.id },
        }),
      ).toBe(2);
      expect(enqueueAssetDeletion).not.toHaveBeenCalled();
    });

    it('refuses a file from another folder, a missing upload and a bad file', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const created = await createListing(agent, ownerA);
      const foreign = storage.createImageUpload('properties/other').storageKey;
      storage.upload(foreign);
      const confirm = (storageKey: string) =>
        agent.post(`/api/properties/${created.id}/photos`, { storageKey });

      expect((await confirm(foreign)).body.code).toBe(
        'STORAGE_UPLOAD_NOT_FOUND',
      );
      const ticket = storage.createImageUpload(`properties/${created.id}`);
      expect((await confirm(ticket.storageKey)).body.code).toBe(
        'STORAGE_UPLOAD_NOT_FOUND',
      );
      storage.upload(ticket.storageKey, { bytes: 11 * 1024 * 1024 });
      expect((await confirm(ticket.storageKey)).body.code).toBe(
        'STORAGE_FILE_TOO_LARGE',
      );
      expect(enqueueAssetDeletion).toHaveBeenCalledWith(
        ticket.storageKey,
        expect.any(String),
      );
    });

    it('stops at 20 photos, even when two arrive at once', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const created = await createListing(agent, ownerA);
      await context.prisma.propertyImage.createMany({
        data: Array.from({ length: 19 }, (_, index) => ({
          propertyId: created.id,
          storageKey: `realtia/test/properties/${created.id}/seed-${index}`,
          url: 'https://img.test/x',
          sortOrder: index,
          isCover: index === 0,
        })),
      });
      const keys = [1, 2].map(
        () => storage.createImageUpload(`properties/${created.id}`).storageKey,
      );
      keys.forEach((key) => storage.upload(key));

      const responses = await Promise.all(
        keys.map((storageKey) =>
          agent.post(`/api/properties/${created.id}/photos`, { storageKey }),
        ),
      );

      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 409,
      ]);
      expect(
        responses.find((response) => response.status === 409)?.body.code,
      ).toBe('PROPERTY_PHOTO_LIMIT');
      expect(enqueueAssetDeletion).toHaveBeenCalledTimes(1);
      expect(
        await context.prisma.propertyImage.count({
          where: { propertyId: created.id },
        }),
      ).toBe(20);
    });

    it('reorders, moves the cover and keeps the last photo of a live listing', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const live = await publishedListing(agent, ownerA);
      const onlyPhoto = live.photos[0].id;

      const last = await agent.delete(
        `/api/properties/${live.id}/photos/${onlyPhoto}`,
      );
      expect(last.status).toBe(409);
      expect(last.body.code).toBe('PROPERTY_PHOTO_REQUIRED');

      const two = (await addPhoto(agent, live.id)).body as PropertyBody;
      const second = two.photos[1].id;
      const reordered = await agent.patch(
        `/api/properties/${live.id}/photos/order`,
        { photoIds: [second, onlyPhoto] },
      );
      expect(
        (reordered.body as PropertyBody).photos.map((photo) => photo.id),
      ).toEqual([second, onlyPhoto]);
      const partial = await agent.patch(
        `/api/properties/${live.id}/photos/order`,
        { photoIds: [second] },
      );
      expect(partial.body.code).toBe('PROPERTY_PHOTO_ORDER_INVALID');

      const removed = await agent.delete(
        `/api/properties/${live.id}/photos/${onlyPhoto}`,
      );
      expect(removed.status).toBe(200);
      expect((removed.body as PropertyBody).photos).toEqual([
        expect.objectContaining({ id: second, isCover: true }),
      ]);
      expect(enqueueAssetDeletion).toHaveBeenCalledTimes(1);
    });
  });

  describe('delete', () => {
    it('deletes drafts without viewings only', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      const draft = await createListing(agent, ownerA);
      const live = await publishedListing(agent, ownerA);

      expect((await agent.delete(`/api/properties/${live.id}`)).body.code).toBe(
        'PROPERTY_CANNOT_DELETE',
      );
      const client = await context.prisma.client.create({
        data: {
          leadSourceId: await testLeadSourceId(context.prisma),
          firstName: 'C',
          lastName: 'Lient',
          intent: 'BUY',
          phone: '+6591110009',
          assignedAgentId: agentA.profileId,
        },
      });
      await context.prisma.viewing.create({
        data: {
          propertyId: draft.id,
          clientId: client.id,
          agentId: agentA.profileId,
          scheduledAt: new Date(Date.now() + 86_400_000),
        },
      });
      expect(
        (await agent.delete(`/api/properties/${draft.id}`)).body.code,
      ).toBe('PROPERTY_CANNOT_DELETE');

      await context.prisma.viewing.deleteMany();
      expect((await agent.delete(`/api/properties/${draft.id}`)).status).toBe(
        204,
      );
      expect((await agent.get(`/api/properties/${draft.id}`)).status).toBe(404);
    });
  });

  describe('list', () => {
    it('filters by price, district, bedrooms and status', async () => {
      const agent = await signIn(AGENT_A_EMAIL);
      await createListing(agent, ownerA);
      await createListing(agent, ownerA, {
        title: 'Tampines family flat',
        price: '650000',
        district: 'Tampines',
        bedrooms: 4,
      });
      const count = async (query: object) =>
        (await agent.get('/api/properties').query(query)).body.total as number;

      expect(await count({})).toBe(2);
      expect(await count({ maxPrice: '700000' })).toBe(1);
      expect(await count({ minPrice: '700000', maxPrice: '2000000' })).toBe(1);
      expect(await count({ district: 'tampines' })).toBe(1);
      expect(await count({ minBedrooms: 4 })).toBe(1);
      expect(await count({ status: 'AVAILABLE' })).toBe(0);
      expect(await count({ search: 'family' })).toBe(1);
      const districts = await agent.get('/api/properties/districts');
      expect(districts.body.districts).toEqual(['Orchard', 'Tampines']);
    });

    it('filters by agent for admins only', async () => {
      await createListing(await signIn(AGENT_A_EMAIL), ownerA);
      const agentBBrowser = await signIn(AGENT_B_EMAIL);
      await createListing(agentBBrowser, ownerB, { district: 'Bishan' });
      const admin = await signIn(ADMIN_EMAIL);

      expect((await admin.get('/api/properties')).body.total).toBe(2);
      const ofA = await admin
        .get('/api/properties')
        .query({ agentId: agentA.userId });
      expect(ofA.body.total).toBe(1);
      expect(ofA.body.items[0].agent.id).toBe(agentA.userId);
      const sneaky = await agentBBrowser
        .get('/api/properties')
        .query({ agentId: agentA.userId, listing: 'all' });
      expect(sneaky.body.total).toBe(1);
      const theirDistricts = await agentBBrowser.get(
        '/api/properties/districts',
      );
      expect(theirDistricts.body.districts).toEqual(['Bishan']);
    });
  });

  it('writes an audit row for every change', async () => {
    const agent = await signIn(AGENT_A_EMAIL);
    const live = await publishedListing(agent, ownerA);
    await agent.post(`/api/properties/${live.id}/status`, {
      status: 'WITHDRAWN',
    });

    const logs = await context.prisma.auditLog.findMany({
      where: { entityType: 'Property', entityId: live.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(logs.map((log) => log.action)).toEqual([
      'property.created',
      'property.photo_added',
      'property.status_changed',
      'property.status_changed',
    ]);
    expect(logs.every((log) => log.actorId === agentA.userId)).toBe(true);
  });
});
