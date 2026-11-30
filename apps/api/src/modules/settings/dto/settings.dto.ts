import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { trim, trimOrNull } from '../../../common/utils/transforms.js';

/**
 * The whole settings form, saved at once (agency-settings.md §4). Currency
 * and time zone are not here: they stay in configuration and are refused.
 */
export class UpdateSettingsDto {
  @ApiProperty({ description: 'The version the form was loaded with' })
  @IsInt()
  @Min(1)
  version!: number;

  @ApiProperty({ example: 'Realtia Demo Realty', minLength: 2, maxLength: 100 })
  @Transform(trim)
  @IsString()
  @Length(2, 100)
  name!: string;

  @ApiPropertyOptional({
    example: 'Orchard Branch',
    nullable: true,
    maxLength: 100,
  })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  branchName!: string | null;

  @ApiProperty({
    example: 2,
    description: 'Percent of the sale price, 0–100, 2 decimals',
  })
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100)
  defaultSaleCommissionRate!: number;

  @ApiProperty({
    example: 100,
    description: "Percent of the monthly rent, 0–100 (100 = one month's rent)",
  })
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100)
  defaultRentalCommissionRate!: number;

  @ApiProperty({ example: 14, minimum: 1, maximum: 90 })
  @IsInt()
  @Min(1)
  @Max(90)
  stuckDealDays!: number;
}

export class AgencyDto {
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) branchName!: string | null;
}

export class SettingsDto extends AgencyDto {
  @ApiProperty({ example: '2.00' }) defaultSaleCommissionRate!: string;
  @ApiProperty({ example: '100.00' }) defaultRentalCommissionRate!: string;
  @ApiProperty() stuckDealDays!: number;
  @ApiProperty({ description: 'Read only, from configuration' })
  currency!: string;
  @ApiProperty({ description: 'Read only, from configuration' })
  timeZone!: string;
  @ApiProperty() version!: number;
  @ApiProperty() updatedAt!: string;
  @ApiProperty({ type: String, nullable: true }) updatedByName!: string | null;
}
