import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { PeriodPreset } from '../../../common/time/agency-period.js';

export const REPORT_PERIODS: PeriodPreset[] = [
  'this-month',
  'last-month',
  'this-quarter',
  'this-year',
  'custom',
];
export const DEAL_TYPES = ['SALE', 'RENT'] as const;
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Filters every report takes (reports.md §1); also stored on exports. */
export class ReportFiltersDto {
  @ApiPropertyOptional({ enum: REPORT_PERIODS, default: 'this-month' })
  @IsOptional()
  @IsIn(REPORT_PERIODS)
  period: PeriodPreset = 'this-month';

  @ApiPropertyOptional({ example: '2026-11-01', description: 'Custom start' })
  @IsOptional()
  @Matches(LOCAL_DATE, { message: 'from must be a date (YYYY-MM-DD)' })
  from?: string;

  @ApiPropertyOptional({
    example: '2026-11-30',
    description: 'Custom end, inclusive',
  })
  @IsOptional()
  @Matches(LOCAL_DATE, { message: 'to must be a date (YYYY-MM-DD)' })
  to?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Admins only: one agent (user id). Ignored for agents.',
  })
  @IsOptional()
  @IsUUID()
  agentId?: string;

  @ApiPropertyOptional({ enum: DEAL_TYPES })
  @IsOptional()
  @IsIn(DEAL_TYPES)
  dealType?: (typeof DEAL_TYPES)[number];
}

/** The table under a report: page and sort (keys from each report's allowlist). */
export class ReportQueryDto extends ReportFiltersDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;

  @ApiPropertyOptional({ description: "One of the report table's sort keys" })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  sort?: string;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  order: 'asc' | 'desc' = 'desc';
}
