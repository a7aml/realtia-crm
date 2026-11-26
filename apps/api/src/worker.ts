import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { WorkerModule } from './worker.module.js';

/**
 * Worker entry point: consumes the queues, serves no HTTP. Runs as its own
 * process (`npm run start:worker`) so it scales apart from the API.
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  // On SIGTERM, workers finish their current job and close Redis cleanly.
  app.enableShutdownHooks();
}

await bootstrap();
