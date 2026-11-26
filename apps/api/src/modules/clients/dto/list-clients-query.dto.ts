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
import {
  ClientIntent,
  ClientStatus,
} from '../../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import { trim } from '../../../common/utils/transforms.js';
import type { ClientSort } from '../clients.types.js';

const SORTS: ClientSort[] = ['name', 'createdAt'];

export class ListClientsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Name, email or phone contains' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: ClientStatus })
  @IsOptional()
  @IsEnum(ClientStatus)
  status?: ClientStatus;

  @ApiPropertyOptional({ enum: ClientIntent })
  @IsOptional()
  @IsEnum(ClientIntent)
  intent?: ClientIntent;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  leadSourceId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: "Admins only: one agent's clients (the agent's user id)",
  })
  @IsOptional()
  @IsUUID()
  agentId?: string;

  @ApiPropertyOptional({ enum: SORTS, default: 'name' })
  @IsIn(SORTS)
  sort: ClientSort = 'name';
}
