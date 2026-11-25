import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { CSRF_HEADER } from './common/auth/auth-cookies.js';
import { REQUEST_ID_HEADER } from './common/logger/request-id.js';
import { setupSwagger } from './common/swagger/setup-swagger.js';
import { AppConfigService } from './config/app-config.service.js';

const CORS_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];
const CORS_HEADERS = ['Content-Type', CSRF_HEADER, REQUEST_ID_HEADER];

/**
 * Applies HTTP-level setup shared by main.ts and e2e tests, so tests run
 * against the same configuration as production.
 */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get(AppConfigService);

  app.useLogger(app.get(Logger));
  app.use(helmet());
  app.use(cookieParser());
  app.set('trust proxy', config.trustProxy);
  app.useBodyParser('json', { limit: config.bodyLimit });
  app.useBodyParser('urlencoded', { limit: config.bodyLimit, extended: true });
  app.enableCors({
    origin: config.corsOrigins,
    credentials: true,
    methods: CORS_METHODS,
    allowedHeaders: CORS_HEADERS,
    exposedHeaders: [REQUEST_ID_HEADER],
  });
  app.enableShutdownHooks();

  if (!config.isProduction) {
    setupSwagger(app, config.appVersion);
  }
}
