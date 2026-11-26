import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { OwnerType } from '../../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import { trim } from '../../../common/utils/transforms.js';
import type { OwnerSort } from '../owners.types.js';

const SORTS: OwnerSort[] = ['name', 'createdAt'];

export class ListOwnersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Name, email or phone contains' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: OwnerType })
  @IsOptional()
  @IsEnum(OwnerType)
  type?: OwnerType;

  @ApiPropertyOptional({
    format: 'uuid',
    description: "Admins only: owners of one agent (the agent's user id)",
  })
  @IsOptional()
  @IsUUID()
  agentId?: string;

  @ApiPropertyOptional({ enum: SORTS, default: 'name' })
  @IsIn(SORTS)
  sort: OwnerSort = 'name';
}
