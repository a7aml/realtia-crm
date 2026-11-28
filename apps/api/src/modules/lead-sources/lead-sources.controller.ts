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
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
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
  LeadSourceDto,
  LeadSourceListDto,
  LeadSourceNameDto,
  LeadSourceOrderDto,
  LeadSourceStatsListDto,
  LeadSourceStatsQueryDto,
} from './dto/lead-source.dto.js';
import { LeadSourcesService } from './lead-sources.service.js';

const SourceId = () => Param('id', new ParseUUIDPipe({ version: '7' }));

/**
 * Lead sources (docs/business/lead-sources.md). Everyone signed in as an
 * agent or admin reads them; only admins write (agents get 403).
 */
@ApiTags('lead sources')
@Roles(UserRole.AGENT, UserRole.ADMIN)
@Controller('lead-sources')
export class LeadSourcesController {
  constructor(private readonly sources: LeadSourcesService) {}

  /** Every source in dropdown order, with its active flag. */
  @Get()
  @ApiOkResponse({ type: LeadSourceListDto })
  async list(): Promise<LeadSourceListDto> {
    return { items: await this.sources.list() };
  }

  /** The admin list: clients, won deals and conversion for the period. */
  @Get('admin')
  @Roles(UserRole.ADMIN)
  @ApiOkResponse({ type: LeadSourceStatsListDto })
  async stats(
    @Query() query: LeadSourceStatsQueryDto,
  ): Promise<LeadSourceStatsListDto> {
    return { items: await this.sources.stats(query) };
  }

  @Post()
  @Roles(UserRole.ADMIN)
  @ApiCreatedResponse({ type: LeadSourceDto })
  create(
    @Body() body: LeadSourceNameDto,
    @ReqContext() context: RequestContext,
  ): Promise<LeadSourceDto> {
    return this.sources.create(body.name, context);
  }

  /** Declared before ":id" routes so "order" is never read as an id. */
  @Put('order')
  @Roles(UserRole.ADMIN)
  @ApiOkResponse({ type: LeadSourceListDto })
  async reorder(
    @Body() body: LeadSourceOrderDto,
    @ReqContext() context: RequestContext,
  ): Promise<LeadSourceListDto> {
    return { items: await this.sources.reorder(body.ids, context) };
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  @ApiOkResponse({ type: LeadSourceDto })
  rename(
    @SourceId() id: string,
    @Body() body: LeadSourceNameDto,
    @ReqContext() context: RequestContext,
  ): Promise<LeadSourceDto> {
    return this.sources.rename(id, body.name, context);
  }

  @Post(':id/deactivate')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: LeadSourceDto })
  deactivate(
    @SourceId() id: string,
    @ReqContext() context: RequestContext,
  ): Promise<LeadSourceDto> {
    return this.sources.setActive(id, false, context);
  }

  @Post(':id/reactivate')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: LeadSourceDto })
  reactivate(
    @SourceId() id: string,
    @ReqContext() context: RequestContext,
  ): Promise<LeadSourceDto> {
    return this.sources.setActive(id, true, context);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  remove(
    @SourceId() id: string,
    @ReqContext() context: RequestContext,
  ): Promise<void> {
    return this.sources.delete(id, context);
  }
}
