import { Global, Module } from '@nestjs/common';
import { AiService } from './ai.service.js';
import { HttpAiService } from './http-ai.service.js';

/**
 * The internal AI service for the API and the worker. Swapping it means
 * changing `useClass` here only; the assistant injects `AiService`.
 */
@Global()
@Module({
  providers: [{ provide: AiService, useClass: HttpAiService }],
  exports: [AiService],
})
export class AiModule {}
