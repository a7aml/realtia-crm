import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { CommissionCancelReason } from '../../../generated/prisma/client.js';
import { AMOUNT, decimalString } from '../../../common/utils/money-input.js';
import { trim, trimOrNull } from '../../../common/utils/transforms.js';

/** Most commissions one bulk action changes. */
export const MAX_BULK = 100;
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Bulk approve (commissions.md §4): all-or-nothing. */
export class CommissionIdsDto {
  @ApiProperty({ type: [String], format: 'uuid', maxItems: MAX_BULK })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_BULK)
  @ArrayUnique()
  @IsUUID('7', { each: true })
  ids!: string[];
}

/** Mark as paid: one date and one reference for every selected commission. */
export class PayCommissionsDto extends CommissionIdsDto {
  @ApiProperty({
    example: '2026-11-27',
    description: 'The payment date (agency time), not in the future',
  })
  @Matches(LOCAL_DATE, { message: 'paidAt must be a date (YYYY-MM-DD)' })
  paidAt!: string;

  @ApiProperty({ maxLength: 100, example: 'PAY-2026-11-014' })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  paymentReference!: string;
}

export class AdjustCommissionDto {
  @ApiProperty({
    example: '12500.00',
    description: 'The new amount, 0 or more',
  })
  @Transform(decimalString)
  @Matches(AMOUNT, {
    message: 'amount must be 0 or more with at most 2 decimals',
  })
  amount!: string;

  @ApiProperty({ maxLength: 500 })
  @Transform(trim)
  @IsString()
  @Length(1, 500)
  reason!: string;
}

export class CancelCommissionDto {
  @ApiProperty({ enum: CommissionCancelReason })
  @IsEnum(CommissionCancelReason)
  reason!: CommissionCancelReason;

  @ApiPropertyOptional({
    nullable: true,
    maxLength: 500,
    description: 'Required when the reason is OTHER',
  })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;
}
