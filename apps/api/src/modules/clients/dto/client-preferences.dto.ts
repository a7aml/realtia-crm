import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { ListingType, PropertyType } from '../../../generated/prisma/client.js';

const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/;
const SIZE = /^(?!0+(\.0+)?$)\d{1,6}(\.\d{1,2})?$/;
const CURRENCY = /^[A-Z]{3}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ITEMS = 30;
const MAX_ROOMS = 50;

const decimalString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'number' ? String(value) : value === '' ? null : value;

const cleanList = ({ value }: { value: unknown }): unknown =>
  Array.isArray(value)
    ? [
        ...new Set(
          value.map((item: unknown) =>
            typeof item === 'string' ? item.trim() : item,
          ),
        ),
      ].filter((item) => item !== '')
    : value;

const upper = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

/**
 * The whole preference set (clients.md §5); fields left out are cleared.
 * Ranges (min ≤ max) are checked in the service.
 */
export class ClientPreferencesDto {
  @ApiPropertyOptional({ enum: ListingType, nullable: true })
  @IsOptional()
  @IsEnum(ListingType)
  listingType?: ListingType | null;

  @ApiPropertyOptional({ example: '800000', nullable: true })
  @Transform(decimalString)
  @IsOptional()
  @Matches(AMOUNT, { message: 'minBudget must be an amount' })
  minBudget?: string | null;

  @ApiPropertyOptional({ example: '1500000', nullable: true })
  @Transform(decimalString)
  @IsOptional()
  @Matches(AMOUNT, { message: 'maxBudget must be an amount' })
  maxBudget?: string | null;

  @ApiPropertyOptional({ example: 'SGD', default: 'SGD', nullable: true })
  @Transform(upper)
  @IsOptional()
  @Matches(CURRENCY, { message: 'currency must be a 3-letter code' })
  currency?: string | null;

  @ApiPropertyOptional({ enum: PropertyType, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(Object.keys(PropertyType).length)
  @IsEnum(PropertyType, { each: true })
  propertyTypes?: PropertyType[];

  @ApiPropertyOptional({ type: [String], example: ['Orchard', 'Novena'] })
  @Transform(cleanList)
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ITEMS)
  @IsString({ each: true })
  @Length(1, 100, { each: true })
  areas?: string[];

  @ApiPropertyOptional({ nullable: true, minimum: 0, maximum: MAX_ROOMS })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_ROOMS)
  minBedrooms?: number | null;

  @ApiPropertyOptional({ nullable: true, minimum: 0, maximum: MAX_ROOMS })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_ROOMS)
  maxBedrooms?: number | null;

  @ApiPropertyOptional({ nullable: true, minimum: 0, maximum: MAX_ROOMS })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_ROOMS)
  minBathrooms?: number | null;

  @ApiPropertyOptional({ example: '70', nullable: true })
  @Transform(decimalString)
  @IsOptional()
  @Matches(SIZE, { message: 'minSizeSqm must be above 0' })
  minSizeSqm?: string | null;

  @ApiPropertyOptional({ example: '120', nullable: true })
  @Transform(decimalString)
  @IsOptional()
  @Matches(SIZE, { message: 'maxSizeSqm must be above 0' })
  maxSizeSqm?: string | null;

  @ApiPropertyOptional({
    type: [String],
    example: ['Near MRT', 'Pet friendly'],
  })
  @Transform(cleanList)
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ITEMS)
  @IsString({ each: true })
  @Length(1, 100, { each: true })
  mustHaves?: string[];

  @ApiPropertyOptional({ example: '2027-03-01', nullable: true })
  @IsOptional()
  @Matches(DAY, { message: 'moveInDate must be a day (YYYY-MM-DD)' })
  @IsISO8601({ strict: true })
  moveInDate?: string | null;
}
