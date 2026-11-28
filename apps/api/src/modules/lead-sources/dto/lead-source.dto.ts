import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
import type { PeriodPreset } from '../../../common/time/agency-period.js';
import { trim } from '../../../common/utils/transforms.js';

/** lead-sources.md §1: trimmed, 1–100 characters. */
export class LeadSourceNameDto {
  @ApiProperty({ minLength: 1, maxLength: 100, example: 'PropertyGuru' })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  name!: string;
}

export class LeadSourceOrderDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    description: 'Every source id, once, in the new order',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsUUID('7', { each: true })
  ids!: string[];
}

const PRESETS: PeriodPreset[] = [
  'this-month',
  'last-month',
  'this-quarter',
  'this-year',
  'custom',
];
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class LeadSourceStatsQueryDto {
  @ApiPropertyOptional({ enum: PRESETS, default: 'this-month' })
  @IsOptional()
  @IsIn(PRESETS)
  period: PeriodPreset = 'this-month';

  @ApiPropertyOptional({ example: '2026-11-01' })
  @IsOptional()
  @Matches(LOCAL_DATE, { message: 'from must be a date (YYYY-MM-DD)' })
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30' })
  @IsOptional()
  @Matches(LOCAL_DATE, { message: 'to must be a date (YYYY-MM-DD)' })
  to?: string;
}

export class LeadSourceDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({
    description: 'Inactive sources are not offered for new choices',
  })
  isActive!: boolean;
  @ApiProperty() sortOrder!: number;
  @ApiProperty({
    description: '"Other": cannot be renamed, deactivated or deleted',
  })
  isSystem!: boolean;
}

export class LeadSourceListDto {
  @ApiProperty({ type: [LeadSourceDto] }) items!: LeadSourceDto[];
}

export class LeadSourceStatsDto extends LeadSourceDto {
  @ApiProperty({ description: 'Clients created in the period' })
  clients!: number;
  @ApiProperty({ description: 'Deals won in the period' }) wonDeals!: number;
  @ApiPropertyOptional({
    nullable: true,
    type: Number,
    description:
      'Won deals ÷ clients, 0–1 (null without clients); can exceed 1',
  })
  conversionRate!: number | null;
  @ApiProperty({ description: 'Clients using it, all time (delete needs 0)' })
  totalClients!: number;
}

export class LeadSourceStatsListDto {
  @ApiProperty({ type: [LeadSourceStatsDto] }) items!: LeadSourceStatsDto[];
}
