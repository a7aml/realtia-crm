import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import { Roles } from '../../common/auth/auth.decorators.js';
import { LeadSourcesService } from './lead-sources.service.js';

class LeadSourceDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({
    description: 'Inactive sources are not offered for new choices',
  })
  isActive!: boolean;
}

class LeadSourceListDto {
  @ApiProperty({ type: [LeadSourceDto] }) items!: LeadSourceDto[];
}

@ApiTags('lead sources')
@Roles(UserRole.AGENT, UserRole.ADMIN)
@Controller('lead-sources')
export class LeadSourcesController {
  constructor(private readonly sources: LeadSourcesService) {}

  @Get()
  @ApiOkResponse({ type: LeadSourceListDto })
  async list(): Promise<LeadSourceListDto> {
    return { items: await this.sources.list() };
  }
}
