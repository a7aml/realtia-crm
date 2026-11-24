import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

describe('App (e2e)', () => {
  let app: NestExpressApplication;
  let server: App;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({
      bufferLogs: true,
    });
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health/live answers 200 with a request id', async () => {
    const response = await request(server).get('/health/live').expect(200);

    expect(response.body.status).toBe('ok');
    expect(response.headers['x-request-id']).toBeDefined();
  });

  it('returns the standard error shape for an unknown route', async () => {
    const response = await request(server)
      .get('/does-not-exist')
      .set('X-Request-Id', 'e2e-req-1')
      .expect(404);

    expect(response.body).toMatchObject({
      statusCode: 404,
      code: 'COMMON_NOT_FOUND',
      requestId: 'e2e-req-1',
      details: [],
    });
  });

  it('sends security headers and hides the framework', async () => {
    const response = await request(server).get('/health/live');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });
});
