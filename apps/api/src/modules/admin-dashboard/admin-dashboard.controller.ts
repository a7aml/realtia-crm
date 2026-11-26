import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import { Roles } from '../../common/auth/auth.decorators.js';
import { AdminDashboardService } from './admin-dashboard.service.js';
import { DashboardQueryDto } from './dto/dashboard-query.dto.js';
import {
  CommissionsDto,
  DashboardKpisDto,
  LeadSourcesDto,
  PipelineByStageDto,
  RecentActivityDto,
  RevenueTrendDto,
  TopAgentsDto,
} from './dto/dashboard-responses.dto.js';

/**
 * One endpoint per dashboard section: each loads, fails and retries on its
 * own in the UI, runs in parallel, and is cached separately per filter set.
 */
@ApiTags('admin: dashboard')
@Roles(UserRole.ADMIN)
@Controller('admin/dashboard')
export class AdminDashboardController {
  constructor(private readonly dashboard: AdminDashboardService) {}

  @Get('kpis')
  @ApiOkResponse({ type: DashboardKpisDto })
  kpis(@Query() query: DashboardQueryDto): Promise<DashboardKpisDto> {
    return this.dashboard.kpis(query);
  }

  @Get('pipeline')
  @ApiOkResponse({ type: PipelineByStageDto })
  pipeline(@Query() query: DashboardQueryDto): Promise<PipelineByStageDto> {
    return this.dashboard.pipeline(query);
  }

  @Get('revenue-trend')
  @ApiOkResponse({ type: RevenueTrendDto })
  revenueTrend(@Query() query: DashboardQueryDto): Promise<RevenueTrendDto> {
    return this.dashboard.revenueTrend(query);
  }

  @Get('top-agents')
  @ApiOkResponse({ type: TopAgentsDto })
  topAgents(@Query() query: DashboardQueryDto): Promise<TopAgentsDto> {
    return this.dashboard.topAgents(query);
  }

  @Get('lead-sources')
  @ApiOkResponse({ type: LeadSourcesDto })
  leadSources(@Query() query: DashboardQueryDto): Promise<LeadSourcesDto> {
    return this.dashboard.leadSources(query);
  }

  @Get('commissions')
  @ApiOkResponse({ type: CommissionsDto })
  commissions(@Query() query: DashboardQueryDto): Promise<CommissionsDto> {
    return this.dashboard.commissions(query);
  }

  /** The last 10 audit log entries (not filtered, not cached). */
  @Get('activity')
  @ApiOkResponse({ type: RecentActivityDto })
  activity(): Promise<RecentActivityDto> {
    return this.dashboard.recentActivity();
  }
}
