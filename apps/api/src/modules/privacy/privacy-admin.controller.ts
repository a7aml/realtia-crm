import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import { Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import {
  ApproveErasureDto,
  CreatePrivacyRequestDto,
  ListPrivacyRequestsQueryDto,
  PrivacyDownloadDto,
  PrivacyRequestDetailDto,
  PrivacyRequestPageDto,
  RefuseRequestDto,
} from './dto/privacy.dto.js';
import { PrivacyErasureService } from './privacy-erasure.service.js';
import { PrivacyService } from './privacy.service.js';

const UUID = new ParseUUIDPipe({ version: '7' });

/** The admin handles personal data requests (pdpa.md §4). */
@ApiTags('admin: privacy requests')
@Roles(UserRole.ADMIN)
@Controller('admin/privacy-requests')
export class PrivacyAdminController {
  constructor(
    private readonly privacy: PrivacyService,
    private readonly erasure: PrivacyErasureService,
  ) {}

  @Get()
  @ApiOkResponse({ type: PrivacyRequestPageDto })
  list(
    @Query() query: ListPrivacyRequestsQueryDto,
  ): Promise<PrivacyRequestPageDto> {
    return this.privacy.list(query);
  }

  @Post()
  @ApiCreatedResponse({ type: PrivacyRequestDetailDto })
  create(
    @Body() input: CreatePrivacyRequestDto,
    @ReqContext() context: RequestContext,
  ): Promise<PrivacyRequestDetailDto> {
    return this.privacy.createForRecord(input, context);
  }

  @Get(':id')
  @ApiOkResponse({ type: PrivacyRequestDetailDto })
  detail(@Param('id', UUID) id: string): Promise<PrivacyRequestDetailDto> {
    return this.privacy.detail(id);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: PrivacyRequestDetailDto })
  async approve(
    @Param('id', UUID) id: string,
    @Body() input: ApproveErasureDto,
    @ReqContext() context: RequestContext,
  ): Promise<PrivacyRequestDetailDto> {
    await this.erasure.approve(id, input.name, context);
    return this.privacy.detail(id);
  }

  @Post(':id/refuse')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: PrivacyRequestDetailDto })
  refuse(
    @Param('id', UUID) id: string,
    @Body() input: RefuseRequestDto,
    @ReqContext() context: RequestContext,
  ): Promise<PrivacyRequestDetailDto> {
    return this.privacy.refuse(id, input.reason, context);
  }

  @Get(':id/download')
  @ApiOkResponse({ type: PrivacyDownloadDto })
  download(@Param('id', UUID) id: string): Promise<PrivacyDownloadDto> {
    return this.privacy.download(id);
  }
}
