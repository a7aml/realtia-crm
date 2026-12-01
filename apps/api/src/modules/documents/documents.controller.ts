import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import { UploadRateLimit } from '../../common/rate-limit/upload-rate-limit.decorator.js';
import { DocumentTooLargeInterceptor } from '../../common/storage/document-too-large.interceptor.js';
import { MAX_DOCUMENT_BYTES } from '../../common/storage/storage.constants.js';
import {
  DocumentDto,
  DocumentLinkDto,
  DocumentPageDto,
  DocumentPersonDto,
  ListDocumentsQueryDto,
  UpdateDocumentDto,
  UploadDocumentDto,
} from './dto/document.dto.js';
import {
  DocumentsService,
  type UploadedFile as DocumentFile,
} from './documents.service.js';
import { RECORD_TYPES } from './documents.types.js';
import { DocumentType } from '../../generated/prisma/client.js';

const DocumentId = () => Param('id', new ParseUUIDPipe({ version: '7' }));

/**
 * Files attached to clients, owners, properties and deals
 * (docs/business/documents.md). Staff only; who may do what is §2.
 */
@ApiTags('documents')
@Roles(UserRole.AGENT, UserRole.ADMIN)
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  @ApiOkResponse({ type: DocumentPageDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListDocumentsQueryDto,
  ): Promise<DocumentPageDto> {
    return this.documents.list(user, query);
  }

  /** The "uploaded by" filter's options. */
  @Get('uploaders')
  @ApiOkResponse({ type: DocumentPersonDto, isArray: true })
  uploaders(@CurrentUser() user: AuthUser): Promise<DocumentPersonDto[]> {
    return this.documents.uploaders(user);
  }

  /** The file (multipart field "file"), checked from its bytes. */
  @Post()
  @UploadRateLimit()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'type', 'recordType', 'recordId'],
      properties: {
        file: { type: 'string', format: 'binary' },
        type: { type: 'string', enum: Object.values(DocumentType) },
        recordType: { type: 'string', enum: [...RECORD_TYPES] },
        recordId: { type: 'string', format: 'uuid' },
      },
    },
  })
  @ApiCreatedResponse({ type: DocumentDto })
  @UseInterceptors(
    DocumentTooLargeInterceptor,
    // No storage option: the file stays in memory (never on disk).
    FileInterceptor('file', {
      // One byte over the limit, so the check answers STORAGE_FILE_TOO_LARGE.
      limits: { fileSize: MAX_DOCUMENT_BYTES + 1, files: 1 },
    }),
  )
  upload(
    @CurrentUser() user: AuthUser,
    @Body() body: UploadDocumentDto,
    @UploadedFile() file: DocumentFile | undefined,
    @ReqContext() context: RequestContext,
  ): Promise<DocumentDto> {
    return this.documents.upload(user, body, file, context);
  }

  @Get(':id/download')
  @ApiOkResponse({ type: DocumentLinkDto })
  download(
    @CurrentUser() user: AuthUser,
    @DocumentId() id: string,
    @ReqContext() context: RequestContext,
  ): Promise<DocumentLinkDto> {
    return this.documents.download(user, id, context);
  }

  @Patch(':id')
  @ApiOkResponse({ type: DocumentDto })
  update(
    @CurrentUser() user: AuthUser,
    @DocumentId() id: string,
    @Body() body: UpdateDocumentDto,
    @ReqContext() context: RequestContext,
  ): Promise<DocumentDto> {
    return this.documents.update(user, id, body, context);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  remove(
    @CurrentUser() user: AuthUser,
    @DocumentId() id: string,
    @ReqContext() context: RequestContext,
  ): Promise<void> {
    return this.documents.remove(user, id, context);
  }

  @Post(':id/restore')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: DocumentDto })
  restore(
    @CurrentUser() user: AuthUser,
    @DocumentId() id: string,
    @ReqContext() context: RequestContext,
  ): Promise<DocumentDto> {
    return this.documents.restore(user, id, context);
  }
}
