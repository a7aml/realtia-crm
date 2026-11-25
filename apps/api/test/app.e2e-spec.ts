import request from 'supertest';
import { createTestApp, type TestContext } from './support/test-app.js';

describe('App (e2e)', () => {
  let context: TestContext;

  beforeAll(async () => {
    context = await createTestApp();
  });

  afterAll(async () => {
    await context.app.close();
  });

  it('GET /health/live answers 200 with a request id', async () => {
    const response = await request(context.server)
      .get('/health/live')
      .expect(200);

    expect(response.body.status).toBe('ok');
    expect(response.headers['x-request-id']).toBeDefined();
  });

  it('GET /health/ready checks the database and Redis', async () => {
    const response = await request(context.server)
      .get('/health/ready')
      .expect(200);

    expect(response.body.info).toMatchObject({
      database: { status: 'up' },
      redis: { status: 'up' },
    });
  });

  it.each(['/api/does-not-exist', '/does-not-exist'])(
    'returns the standard error shape for an unknown route (%s)',
    async (path) => {
      const response = await request(context.server)
        .get(path)
        .set('X-Request-Id', 'e2e-req-1')
        .expect(404);

      expect(response.body).toMatchObject({
        statusCode: 404,
        code: 'COMMON_NOT_FOUND',
        requestId: 'e2e-req-1',
        details: [],
      });
    },
  );

  it('sends security headers and hides the framework', async () => {
    const response = await request(context.server).get('/health/live');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });
});
