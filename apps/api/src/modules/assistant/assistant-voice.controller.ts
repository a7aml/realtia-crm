import {
  type CallHandler,
  Controller,
  type ExecutionContext,
  HttpCode,
  HttpStatus,
  Injectable,
  type NestInterceptor,
  PayloadTooLargeException,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { catchError, type Observable, throwError } from 'rxjs';
import { UserRole } from '../../generated/prisma/client.js';
import { Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import { AssistantVoiceRateLimitGuard } from './assistant-rate-limit.guard.js';
import { assistantErrors } from './assistant.errors.js';
import {
  AssistantVoiceService,
  MAX_AUDIO_BYTES,
} from './assistant-voice.service.js';
import { TranscriptionDto } from './dto/assistant.dto.js';

/** The upload parser stops an oversized clip first; answer it in our words. */
@Injectable()
class AudioTooLargeInterceptor implements NestInterceptor {
  intercept(_: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next
      .handle()
      .pipe(
        catchError((error: unknown) =>
          throwError(() =>
            error instanceof PayloadTooLargeException
              ? assistantErrors.audioTooLarge()
              : error,
          ),
        ),
      );
  }
}

/** Voice input for the assistant's input box (ai-assistant.md §5). */
@ApiTags('assistant')
@Roles(UserRole.AGENT)
@Controller('assistant/transcriptions')
export class AssistantVoiceController {
  constructor(private readonly voice: AssistantVoiceService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @UseGuards(AssistantVoiceRateLimitGuard)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['audio'],
      properties: { audio: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOkResponse({ type: TranscriptionDto })
  @UseInterceptors(
    AudioTooLargeInterceptor,
    // No storage option: the clip stays in memory and is never written.
    FileInterceptor('audio', {
      limits: { fileSize: MAX_AUDIO_BYTES + 1, files: 1 },
    }),
  )
  transcribe(
    @UploadedFile() audio: { buffer: Buffer } | undefined,
    @ReqContext() context: RequestContext,
  ): Promise<TranscriptionDto> {
    return this.voice.transcribe(audio?.buffer, context.requestId);
  }
}
