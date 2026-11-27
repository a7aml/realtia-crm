import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { DealStage, ListingType } from '../../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import { AMOUNT, decimalString } from '../../../common/utils/money-input.js';
import { trim } from '../../../common/utils/transforms.js';
import { DEAL_VIEWS, type DealView } from '../deals.types.js';

/** Filters shared by the board and the list (deals.md §5). */
export class DealFiltersDto {
  @ApiPropertyOptional({
    enum: DEAL_VIEWS,
    default: 'mine',
    description:
      "Agents: their own deals, or other agents' deals on their listings (read only)",
  })
  @IsOptional()
  @IsIn(DEAL_VIEWS)
  view: DealView = 'mine';

  @ApiPropertyOptional({ enum: ListingType })
  @IsOptional()
  @IsEnum(ListingType)
  dealType?: ListingType;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  propertyId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  clientId?: string;

  @ApiPropertyOptional({ example: '500000' })
  @Transform(decimalString)
  @IsOptional()
  @Matches(AMOUNT, { message: 'minValue must be an amount' })
  minValue?: string;

  @ApiPropertyOptional({ example: '2000000' })
  @Transform(decimalString)
  @IsOptional()
  @Matches(AMOUNT, { message: 'maxValue must be an amount' })
  maxValue?: string;

  @ApiPropertyOptional({ format: 'date-time', description: 'Created from' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @ApiPropertyOptional({ format: 'date-time', description: 'Created before' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;

  @ApiPropertyOptional({
    format: 'uuid',
    description: "Admins only: one agent's deals (the agent's user id)",
  })
  @IsOptional()
  @IsUUID()
  agentId?: string;

  @ApiPropertyOptional({ description: 'Client name or listing title contains' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class BoardQueryDto extends DealFiltersDto {}

/** The list: the same filters, plus a stage, paged. */
export class ListDealsQueryDto extends IntersectionType(
  PaginationQueryDto,
  DealFiltersDto,
) {
  @ApiPropertyOptional({ enum: DealStage })
  @IsOptional()
  @IsEnum(DealStage)
  stage?: DealStage;
}
