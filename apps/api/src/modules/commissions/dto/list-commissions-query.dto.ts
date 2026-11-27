import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional, IsUUID, Matches } from 'class-validator';
import {
  CommissionBasis,
  CommissionStatus,
} from '../../../generated/prisma/client.js';
import {
  PaginationQueryDto,
  SORT_ORDERS,
  type SortOrder,
} from '../../../common/pagination/pagination-query.dto.js';
import { COMMISSION_SORTS, type CommissionSort } from '../commissions.types.js';

export const COMMISSION_PERIODS = [
  'all',
  'this-month',
  'last-month',
  'this-quarter',
  'this-year',
  'custom',
] as const;
export type CommissionPeriod = (typeof COMMISSION_PERIODS)[number];
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Filters shared by the totals and the table (commissions.md §5). */
export class CommissionFiltersDto {
  @ApiPropertyOptional({
    enum: COMMISSION_PERIODS,
    default: 'all',
    description: 'By won date, in agency time (Asia/Singapore)',
  })
  @IsOptional()
  @IsIn(COMMISSION_PERIODS)
  period: CommissionPeriod = 'all';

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
    enum: CommissionBasis,
    description: 'Type: SALE or RENTAL',
  })
  @IsOptional()
  @IsEnum(CommissionBasis)
  basis?: CommissionBasis;

  @ApiPropertyOptional({
    format: 'uuid',
    description: "Admins only: one agent's commissions (the agent user id)",
  })
  @IsOptional()
  @IsUUID()
  agentId?: string;
}

export class ListCommissionsQueryDto extends IntersectionType(
  PaginationQueryDto,
  CommissionFiltersDto,
) {
  @ApiPropertyOptional({ enum: CommissionStatus })
  @IsOptional()
  @IsEnum(CommissionStatus)
  status?: CommissionStatus;

  @ApiPropertyOptional({ enum: COMMISSION_SORTS, default: 'wonAt' })
  @IsOptional()
  @IsIn(COMMISSION_SORTS)
  sort: CommissionSort = 'wonAt';

  @ApiPropertyOptional({ enum: SORT_ORDERS, default: 'desc' })
  @IsOptional()
  @IsIn(SORT_ORDERS)
  order: SortOrder = 'desc';
}
