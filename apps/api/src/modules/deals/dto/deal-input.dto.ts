import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import {
  DealLostReason,
  DealStage,
  ListingType,
} from '../../../generated/prisma/client.js';
import {
  CURRENCY,
  decimalString,
  POSITIVE_AMOUNT,
  upperCode,
} from '../../../common/utils/money-input.js';
import { trimOrNull } from '../../../common/utils/transforms.js';

const NOTE_MAX = 500;

/** Every deal write carries the version it was read at (deals.md §3). */
class VersionedDto {
  @ApiProperty({ minimum: 0, description: 'The version the deal was read at' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  version!: number;
}

export class CreateDealDto {
  @ApiProperty({ format: 'uuid', description: "One of the agent's clients" })
  @IsUUID()
  clientId!: string;

  @ApiProperty({ format: 'uuid', description: 'An own or shared listing' })
  @IsUUID()
  propertyId!: string;

  @ApiProperty({
    enum: ListingType,
    description: "Must match the listing's type",
  })
  @IsEnum(ListingType)
  dealType!: ListingType;

  @ApiPropertyOptional({
    example: '1250000.00',
    description: "Defaults to the listing's price",
  })
  @Transform(decimalString)
  @IsOptional()
  @Matches(POSITIVE_AMOUNT, {
    message: 'expectedValue must be above 0 with at most 2 decimals',
  })
  expectedValue?: string;

  @ApiPropertyOptional({
    example: 'SGD',
    description: "Defaults to the listing's currency",
  })
  @Transform(upperCode)
  @IsOptional()
  @Matches(CURRENCY, { message: 'currency must be a 3-letter code' })
  currency?: string;
}

export class UpdateDealDto extends VersionedDto {
  @ApiProperty({ example: '1250000.00' })
  @Transform(decimalString)
  @Matches(POSITIVE_AMOUNT, {
    message: 'expectedValue must be above 0 with at most 2 decimals',
  })
  expectedValue!: string;
}

export class MoveDealDto extends VersionedDto {
  @ApiProperty({
    enum: DealStage,
    description: 'One step forward (requirement met) or one step back',
  })
  @IsEnum(DealStage)
  stage!: DealStage;

  @ApiPropertyOptional({
    nullable: true,
    maxLength: NOTE_MAX,
    description: 'Required when going back a step',
  })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(NOTE_MAX)
  note?: string | null;
}

export class LoseDealDto extends VersionedDto {
  @ApiProperty({ enum: DealLostReason })
  @IsEnum(DealLostReason)
  reason!: DealLostReason;

  @ApiPropertyOptional({
    nullable: true,
    maxLength: NOTE_MAX,
    description: 'Required when the reason is OTHER',
  })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(NOTE_MAX)
  note?: string | null;
}

export class ReopenDealDto extends VersionedDto {}
