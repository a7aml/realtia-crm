import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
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
import {
  ListingType,
  PropertyStatus,
  PropertyType,
} from '../../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import { trim } from '../../../common/utils/transforms.js';
import type { ListingScope, PropertySort } from '../properties.types.js';

const SORTS: PropertySort[] = ['createdAt', 'price'];
const SCOPES: ListingScope[] = ['mine', 'all'];
const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/;

export class ListPropertiesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Title contains' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: PropertyStatus })
  @IsOptional()
  @IsEnum(PropertyStatus)
  status?: PropertyStatus;

  @ApiPropertyOptional({ enum: ListingType })
  @IsOptional()
  @IsEnum(ListingType)
  listingType?: ListingType;

  @ApiPropertyOptional({ enum: PropertyType })
  @IsOptional()
  @IsEnum(PropertyType)
  propertyType?: PropertyType;

  @ApiPropertyOptional({ example: '500000' })
  @IsOptional()
  @Matches(AMOUNT, { message: 'minPrice must be an amount' })
  minPrice?: string;

  @ApiPropertyOptional({ example: '2000000' })
  @IsOptional()
  @Matches(AMOUNT, { message: 'maxPrice must be an amount' })
  maxPrice?: string;

  @ApiPropertyOptional({ example: 'Orchard', description: 'Exact district' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  district?: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(50)
  minBedrooms?: number;

  @ApiPropertyOptional({
    enum: SCOPES,
    default: 'mine',
    description:
      "Agents: their own listings, or also other agents' available ones. Ignored for admins.",
  })
  @IsIn(SCOPES)
  listing: ListingScope = 'mine';

  @ApiPropertyOptional({
    format: 'uuid',
    description: "Admins only: one agent's listings (the agent's user id)",
  })
  @IsOptional()
  @IsUUID()
  agentId?: string;

  @ApiPropertyOptional({ enum: SORTS, default: 'createdAt' })
  @IsIn(SORTS)
  sort: PropertySort = 'createdAt';
}
