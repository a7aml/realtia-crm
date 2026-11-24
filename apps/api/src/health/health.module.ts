import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { PrismaModule } from '../prisma/prisma.module.js';
import { HealthController } from './health.controller.js';

// On SIGTERM, health answers 503 for this long so the platform stops routing first.
const GRACEFUL_SHUTDOWN_TIMEOUT_MS = 1000;

@Module({
  imports: [
    TerminusModule.forRoot({
      gracefulShutdownTimeoutMs: GRACEFUL_SHUTDOWN_TIMEOUT_MS,
    }),
    PrismaModule,
  ],
  controllers: [HealthController],
})
export class HealthModule {}
