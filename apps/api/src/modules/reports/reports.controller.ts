import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
} from '@nestjs/common';
import { ApiOkResponse, ApiParam, ApiProperty, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators.js';
import { ReportQueryDto } from './dto/report-query.dto.js';
import { REPORT_TYPES, type ReportType } from './report-tables.js';
import { type ReportResult, ReportsService } from './reports.service.js';

class ReportResultDto implements ReportResult {
  @ApiProperty({ enum: REPORT_TYPES }) report!: ReportType;
  @ApiProperty({
    description:
      'The period resolved in agency time (start inclusive, end exclusive)',
  })
  period!: { start: string; end: string };
  @ApiProperty({
    description: 'Headline figures; money as {amount, currency}, rates 0–1',
    type: Object,
  })
  summary!: Record<string, unknown>;
  @ApiProperty({ description: 'Chart series', type: Object })
  charts!: Record<string, unknown>;
  @ApiProperty({
    description: 'Columns, the page of rows, and the total row count',
    type: Object,
  })
  table!: ReportResult['table'];
}

/**
 * Reports (docs/business/reports.md). Admins see every agent; an agent sees
 * only their own figures (scoped in the queries) and never the agent
 * performance report (403).
 */
@ApiTags('reports')
@Roles(UserRole.AGENT, UserRole.ADMIN)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get(':report')
  @ApiParam({ name: 'report', enum: REPORT_TYPES })
  @ApiOkResponse({ type: ReportResultDto })
  report(
    @CurrentUser() user: AuthUser,
    @Param('report') report: string,
    @Query() query: ReportQueryDto,
  ): Promise<ReportResult> {
    if (!(REPORT_TYPES as readonly string[]).includes(report)) {
      throw new NotFoundException();
    }
    return this.reports.report(user, report as ReportType, query);
  }
}
