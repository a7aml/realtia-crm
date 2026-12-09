import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import { Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import {
  MyPrivacyRequestDto,
  PrivacyDownloadDto,
  RequestErasureDto,
} from './dto/privacy.dto.js';
import { PrivacyService } from './privacy.service.js';

const UUID = new ParseUUIDPipe({ version: '7' });

/** A portal user's own data requests (pdpa.md §2–3). */
@ApiTags('privacy')
@Roles(UserRole.CLIENT, UserRole.OWNER)
@Controller('privacy')
export class PrivacyController {
  constructor(private readonly privacy: PrivacyService) {}

  @Get('my-requests')
  @ApiOkResponse({ type: MyPrivacyRequestDto, isArray: true })
  mine(@ReqContext() context: RequestContext): Promise<MyPrivacyRequestDto[]> {
    return this.privacy.myRequests(context.actorId);
  }

  @Post('access')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiAcceptedResponse({ type: MyPrivacyRequestDto })
  access(@ReqContext() context: RequestContext): Promise<MyPrivacyRequestDto> {
    return this.privacy.requestAccess(context);
  }

  @Get('access/:id/download')
  @ApiOkResponse({ type: PrivacyDownloadDto })
  download(
    @Param('id', UUID) id: string,
    @ReqContext() context: RequestContext,
  ): Promise<PrivacyDownloadDto> {
    return this.privacy.downloadMine(context.actorId, id);
  }

  @Post('erasure')
  @ApiCreatedResponse({ type: MyPrivacyRequestDto })
  erasure(
    @Body() input: RequestErasureDto,
    @ReqContext() context: RequestContext,
  ): Promise<MyPrivacyRequestDto> {
    return this.privacy.requestErasure(input.email, context);
  }

  @Post('erasure/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: MyPrivacyRequestDto })
  cancel(
    @Param('id', UUID) id: string,
    @ReqContext() context: RequestContext,
  ): Promise<MyPrivacyRequestDto> {
    return this.privacy.cancelMine(id, context);
  }
}
