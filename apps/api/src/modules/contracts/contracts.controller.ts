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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiProperty,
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
import { DealDetailDto } from '../deals/dto/deal-responses.dto.js';
import {
  ChangeContractStatusDto,
  CreateContractDto,
  UpdateContractDto,
} from './dto/contract-input.dto.js';
import {
  ContractsService,
  type DocumentLink,
  type UploadedFile as ContractFile,
} from './contracts.service.js';

const DealId = () => Param('dealId', new ParseUUIDPipe({ version: '7' }));

class DocumentLinkDto implements DocumentLink {
  @ApiProperty({ description: 'Signed download link; works for 5 minutes' })
  url!: string;
  @ApiProperty({ format: 'date-time' }) expiresAt!: string;
}

/**
 * The contract of a deal (docs/business/contracts.md). It is read with the
 * deal; the deal agent writes. The signed PDF is downloaded by the deal
 * agent or an admin only, through a short-lived signed link.
 */
@ApiTags('contracts')
@Roles(UserRole.AGENT, UserRole.ADMIN)
@Controller('deals/:dealId/contract')
export class ContractsController {
  constructor(private readonly contracts: ContractsService) {}

  @Post()
  @Roles(UserRole.AGENT)
  @ApiCreatedResponse({ type: DealDetailDto })
  create(
    @CurrentUser() user: AuthUser,
    @DealId() dealId: string,
    @Body() body: CreateContractDto,
    @ReqContext() context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.contracts.create(user, dealId, body, context);
  }

  @Patch()
  @Roles(UserRole.AGENT)
  @ApiOkResponse({ type: DealDetailDto })
  update(
    @CurrentUser() user: AuthUser,
    @DealId() dealId: string,
    @Body() body: UpdateContractDto,
    @ReqContext() context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.contracts.update(user, dealId, body, context);
  }

  @Delete()
  @Roles(UserRole.AGENT)
  @ApiOkResponse({ type: DealDetailDto })
  remove(
    @CurrentUser() user: AuthUser,
    @DealId() dealId: string,
    @ReqContext() context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.contracts.remove(user, dealId, context);
  }

  @Post('status')
  @Roles(UserRole.AGENT)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: DealDetailDto })
  changeStatus(
    @CurrentUser() user: AuthUser,
    @DealId() dealId: string,
    @Body() body: ChangeContractStatusDto,
    @ReqContext() context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.contracts.changeStatus(user, dealId, body, context);
  }

  /** The signed PDF (multipart field "file"), checked from its bytes. */
  @Post('document')
  @Roles(UserRole.AGENT)
  @UploadRateLimit()
  @HttpCode(HttpStatus.OK)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOkResponse({ type: DealDetailDto })
  @UseInterceptors(
    DocumentTooLargeInterceptor,
    // No storage option: the file stays in memory (never on disk).
    FileInterceptor('file', {
      // One byte over the limit, so the check answers STORAGE_FILE_TOO_LARGE.
      limits: { fileSize: MAX_DOCUMENT_BYTES + 1, files: 1 },
    }),
  )
  uploadDocument(
    @CurrentUser() user: AuthUser,
    @DealId() dealId: string,
    @UploadedFile() file: ContractFile | undefined,
    @ReqContext() context: RequestContext,
  ): Promise<DealDetailDto> {
    return this.contracts.uploadDocument(user, dealId, file, context);
  }

  @Get('document')
  @ApiOkResponse({ type: DocumentLinkDto })
  documentLink(
    @CurrentUser() user: AuthUser,
    @DealId() dealId: string,
    @ReqContext() context: RequestContext,
  ): Promise<DocumentLink> {
    return this.contracts.documentLink(user, dealId, context);
  }
}
