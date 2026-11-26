import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ListingType, PropertyType } from '../../../generated/prisma/client.js';
import { trim, trimOrNull } from '../../../common/utils/transforms.js';

/** Up to 12 digits and 2 decimals, above zero; kept as a string (money). */
const PRICE = /^(?!0+(\.0+)?$)\d{1,12}(\.\d{1,2})?$/;
const SIZE = /^(?!0+(\.0+)?$)\d{1,6}(\.\d{1,2})?$/;
const CURRENCY = /^[A-Z]{3}$/;
const COUNTRY = /^[A-Z]{2}$/;
const MAX_ROOMS = 50;
const MAX_FEATURES = 30;

const upper = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

/** Numbers sent as JSON numbers or strings both arrive as a decimal string. */
const decimalString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'number' ? String(value) : trimOrNull({ value });

const cleanFeatures = ({ value }: { value: unknown }): unknown =>
  Array.isArray(value)
    ? [
        ...new Set(
          value.map((item: unknown) =>
            typeof item === 'string' ? item.trim() : item,
          ),
        ),
      ].filter((item) => item !== '')
    : value;

/**
 * Fields an agent may set. Status, agent, publish date and photos are not
 * here, so they are rejected (forbidNonWhitelisted): the server sets them.
 */
export class PropertyFieldsDto {
  @ApiProperty({ format: 'uuid', description: "One of the agent's owners" })
  @IsUUID()
  ownerId!: string;

  @ApiProperty({ example: 'Bright 3-bed condo near Orchard MRT' })
  @Transform(trim)
  @IsString()
  @Length(1, 200)
  title!: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 10_000 })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  description?: string | null;

  @ApiProperty({ enum: ListingType })
  @IsEnum(ListingType)
  listingType!: ListingType;

  @ApiProperty({ enum: PropertyType })
  @IsEnum(PropertyType)
  propertyType!: PropertyType;

  @ApiProperty({
    example: '1850000.00',
    description: 'Above zero. Sale: full price; rent: per month.',
  })
  @Transform(decimalString)
  @IsString()
  @Matches(PRICE, { message: 'price must be above 0 with at most 2 decimals' })
  price!: string;

  @ApiPropertyOptional({ example: 'SGD', default: 'SGD' })
  @Transform(upper)
  @IsOptional()
  @Matches(CURRENCY, { message: 'currency must be a 3-letter code' })
  currency?: string;

  @ApiProperty({ example: '1 Orchard Boulevard, #12-03' })
  @Transform(trim)
  @IsString()
  @Length(1, 255)
  addressLine!: string;

  @ApiProperty({ example: 'Singapore' })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  city!: string;

  @ApiPropertyOptional({ example: 'Orchard', nullable: true })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  district?: string | null;

  @ApiPropertyOptional({ example: '248649', nullable: true })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(20)
  postalCode?: string | null;

  @ApiProperty({ example: 'SG' })
  @Transform(upper)
  @Matches(COUNTRY, { message: 'country must be a 2-letter code' })
  country!: string;

  @ApiPropertyOptional({ example: '1.304833', nullable: true })
  @Transform(decimalString)
  @IsOptional()
  @IsLatitude()
  latitude?: string | null;

  @ApiPropertyOptional({ example: '103.831833', nullable: true })
  @Transform(decimalString)
  @IsOptional()
  @IsLongitude()
  longitude?: string | null;

  @ApiPropertyOptional({ nullable: true, minimum: 0, maximum: MAX_ROOMS })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_ROOMS)
  bedrooms?: number | null;

  @ApiPropertyOptional({ nullable: true, minimum: 0, maximum: MAX_ROOMS })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_ROOMS)
  bathrooms?: number | null;

  @ApiPropertyOptional({ example: '120.50', nullable: true })
  @Transform(decimalString)
  @IsOptional()
  @Matches(SIZE, { message: 'sizeSqm must be above 0 with at most 2 decimals' })
  sizeSqm?: string | null;

  @ApiPropertyOptional({ nullable: true, minimum: 1800, maximum: 2100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1800)
  @Max(2100)
  yearBuilt?: number | null;

  @ApiPropertyOptional({ type: [String], example: ['Pool', 'Gym'] })
  @Transform(cleanFeatures)
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_FEATURES)
  @IsString({ each: true })
  @Length(1, 50, { each: true })
  features?: string[];
}

export class CreatePropertyDto extends PropertyFieldsDto {}

export class UpdatePropertyDto extends PartialType(PropertyFieldsDto) {}
