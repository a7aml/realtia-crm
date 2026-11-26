import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { UserStatus } from '../../../generated/prisma/client.js';
import type { AgentSort, SortOrder } from '../agents.types.js';

export const MAX_PAGE_SIZE = 100;
const LISTABLE_STATUSES = [UserStatus.ACTIVE, UserStatus.SUSPENDED] as const;
const SORTS: AgentSort[] = ['name', 'createdAt', 'wonValue'];
const ORDERS: SortOrder[] = ['asc', 'desc'];

export class ListAgentsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: MAX_PAGE_SIZE })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize = 20;

  @ApiPropertyOptional({ description: 'Name, email or phone contains' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: LISTABLE_STATUSES })
  @IsOptional()
  @IsIn(LISTABLE_STATUSES)
  status?: (typeof LISTABLE_STATUSES)[number];

  @ApiPropertyOptional({ enum: SORTS, default: 'name' })
  @IsIn(SORTS)
  sort: AgentSort = 'name';

  @ApiPropertyOptional({ enum: ORDERS, default: 'asc' })
  @IsIn(ORDERS)
  order: SortOrder = 'asc';
}
