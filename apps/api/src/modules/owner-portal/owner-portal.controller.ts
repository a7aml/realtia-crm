import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiConsumes,
  ApiCreatedResponse,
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
import type { UploadedFile as DocumentFile } from '../documents/documents.service.js';
import { DocumentLinkResponseDto } from '../portal/dto/portal.dto.js';
import {
  OwnerDocumentResponseDto,
  OwnerHomeDto,
  OwnerMeDto,
  OwnerPropertyCardDto,
  OwnerPropertyDto,
  OwnerUploadDto,
  OwnerViewingDto,
} from './dto/owner-portal.dto.js';
import { OwnerPortalService } from './owner-portal.service.js';

const Id = (name: string) => Param(name, new ParseUUIDPipe({ version: '7' }));

/** The signed-in owner's own pages (owner-portal.md §2–3). */
@ApiTags('owner portal')
@Roles(UserRole.OWNER)
@Controller('owner')
export class OwnerPortalController {
  constructor(private readonly portal: OwnerPortalService) {}

  @Get('me')
  @ApiOkResponse({ type: OwnerMeDto })
  me(@CurrentUser() user: AuthUser): Promise<OwnerMeDto> {
    return this.portal.me(user);
  }

  @Get('home')
  @ApiOkResponse({ type: OwnerHomeDto })
  home(@CurrentUser() user: AuthUser): Promise<OwnerHomeDto> {
    return this.portal.home(user);
  }

  @Get('properties')
  @ApiOkResponse({ type: OwnerPropertyCardDto, isArray: true })
  properties(@CurrentUser() user: AuthUser): Promise<OwnerPropertyCardDto[]> {
    return this.portal.properties(user);
  }

  @Get('properties/:id')
  @ApiOkResponse({ type: OwnerPropertyDto })
  property(
    @CurrentUser() user: AuthUser,
    @Id('id') id: string,
  ): Promise<OwnerPropertyDto> {
    return this.portal.property(user, id);
  }

  @Get('viewings')
  @ApiOkResponse({ type: OwnerViewingDto, isArray: true })
  viewings(@CurrentUser() user: AuthUser): Promise<OwnerViewingDto[]> {
    return this.portal.viewings(user);
  }

  @Get('deals/:id/contract-document')
  @ApiOkResponse({ type: DocumentLinkResponseDto })
  contractDocument(
    @CurrentUser() user: AuthUser,
    @Id('id') id: string,
    @ReqContext() context: RequestContext,
  ): Promise<DocumentLinkResponseDto> {
    return this.portal.contractDocument(user, id, context);
  }

  @Get('documents')
  @ApiOkResponse({ type: OwnerDocumentResponseDto, isArray: true })
  documents(@CurrentUser() user: AuthUser) {
    return this.portal.documents(user);
  }

  @Get('documents/:id/download')
  @ApiOkResponse({ type: DocumentLinkResponseDto })
  downloadDocument(
    @CurrentUser() user: AuthUser,
    @Id('id') id: string,
    @ReqContext() context: RequestContext,
  ): Promise<DocumentLinkResponseDto> {
    return this.portal.downloadDocument(user, id, context);
  }

  /** The file (multipart field "file"), its type and, optionally, a property. */
  @Post('documents')
  @UploadRateLimit()
  @ApiConsumes('multipart/form-data')
  @ApiCreatedResponse({ type: OwnerDocumentResponseDto })
  @UseInterceptors(
    DocumentTooLargeInterceptor,
    // No storage option: the file stays in memory (never on disk).
    FileInterceptor('file', {
      limits: { fileSize: MAX_DOCUMENT_BYTES + 1, files: 1 },
    }),
  )
  uploadDocument(
    @CurrentUser() user: AuthUser,
    @Body() body: OwnerUploadDto,
    @UploadedFile() file: DocumentFile | undefined,
    @ReqContext() context: RequestContext,
  ) {
    return this.portal.uploadDocument(user, body, file, context);
  }
}
