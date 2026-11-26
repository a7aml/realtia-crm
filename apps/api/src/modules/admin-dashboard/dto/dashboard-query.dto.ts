import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID, Matches } from 'class-validator';
import type { PeriodPreset } from '../../../common/time/agency-period.js';

const PRESETS: PeriodPreset[] = [
  'this-month',
  'last-month',
  'this-quarter',
  'this-year',
  'custom',
];
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Filters shared by every dashboard section (docs/business/admin.md §4). */
export class DashboardQueryDto {
  @ApiPropertyOptional({ enum: PRESETS, default: 'this-month' })
  @IsIn(PRESETS)
  period: PeriodPreset = 'this-month';

  @ApiPropertyOptional({
    example: '2026-11-01',
    description: 'Custom range start (agency time)',
  })
  @IsOptional()
  @Matches(LOCAL_DATE, { message: 'from must be a date (YYYY-MM-DD)' })
  from?: string;

  @ApiPropertyOptional({
    example: '2026-11-30',
    description: 'Custom range end, inclusive',
  })
  @IsOptional()
  @Matches(LOCAL_DATE, { message: 'to must be a date (YYYY-MM-DD)' })
  to?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'One agent (user id); all agents if omitted',
  })
  @IsOptional()
  @IsUUID()
  agentId?: string;
}
