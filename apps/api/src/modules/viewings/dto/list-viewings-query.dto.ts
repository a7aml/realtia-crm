import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { ViewingStatus } from '../../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';

/** Viewings by start time; a calendar asks for the days it shows. */
export class ListViewingsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    format: 'date-time',
    description: 'Starting at or after this instant',
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @ApiPropertyOptional({
    format: 'date-time',
    description: 'Starting before this instant',
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;

  @ApiPropertyOptional({ enum: ViewingStatus })
  @IsOptional()
  @IsEnum(ViewingStatus)
  status?: ViewingStatus;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  propertyId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  clientId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: "Admins only: one agent's viewings (the agent's user id)",
  })
  @IsOptional()
  @IsUUID()
  agentId?: string;
}
