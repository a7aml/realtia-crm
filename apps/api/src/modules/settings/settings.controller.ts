import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import { Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import { AgencySettingsService } from './agency-settings.service.js';
import {
  AgencyDto,
  SettingsDto,
  UpdateSettingsDto,
} from './dto/settings.dto.js';

/** Agency settings, edited by admins (agency-settings.md §1). */
@ApiTags('admin: settings')
@Roles(UserRole.ADMIN)
@Controller('admin/settings')
export class SettingsController {
  constructor(private readonly settings: AgencySettingsService) {}

  @Get()
  @ApiOkResponse({ type: SettingsDto })
  get(): Promise<SettingsDto> {
    return this.settings.forAdmin();
  }

  @Put()
  @ApiOkResponse({ type: SettingsDto })
  update(
    @Body() input: UpdateSettingsDto,
    @ReqContext() context: RequestContext,
  ): Promise<SettingsDto> {
    return this.settings.update(input, context);
  }
}

/** What every staff member needs: the agency's name (top bar). */
@ApiTags('agency')
@Roles(UserRole.ADMIN, UserRole.AGENT)
@Controller('agency')
export class AgencyController {
  constructor(private readonly settings: AgencySettingsService) {}

  @Get()
  @ApiOkResponse({ type: AgencyDto })
  async get(): Promise<AgencyDto> {
    const { name, branchName } = await this.settings.current();
    return { name, branchName };
  }
}
