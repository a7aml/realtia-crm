import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { UserStatus } from '../../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import { trim } from '../../../common/utils/transforms.js';
import type { AgentSort } from '../agents.types.js';

const LISTABLE_STATUSES = [UserStatus.ACTIVE, UserStatus.SUSPENDED] as const;
const SORTS: AgentSort[] = ['name', 'createdAt', 'wonValue'];

export class ListAgentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Name, email or phone contains' })
  @Transform(trim)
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
}
