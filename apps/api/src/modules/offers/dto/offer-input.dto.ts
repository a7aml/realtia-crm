import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { OfferParty } from '../../../generated/prisma/client.js';
import {
  CURRENCY,
  decimalString,
  POSITIVE_AMOUNT,
  upperCode,
} from '../../../common/utils/money-input.js';
import { trimOrNull } from '../../../common/utils/transforms.js';

const CONDITIONS_MAX = 2000;

/** An ISO date-time with its offset ("…+08:00" or "…Z"). */
const ISO_WITH_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const toInstant = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' && ISO_WITH_OFFSET.test(value)
    ? new Date(value)
    : value;

/** What every offer carries; the party is the other side's on a counter. */
export class CounterOfferDto {
  @ApiProperty({
    example: '980000.00',
    description: 'Above 0; the monthly rent for a rent deal',
  })
  @Transform(decimalString)
  @Matches(POSITIVE_AMOUNT, {
    message: 'amount must be above 0 with at most 2 decimals',
  })
  amount!: string;

  @ApiPropertyOptional({ nullable: true, maxLength: CONDITIONS_MAX })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(CONDITIONS_MAX)
  conditions?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    example: '2026-12-05T18:00:00+08:00',
    description: 'In the future, with its offset',
  })
  @Transform(toInstant)
  @IsOptional()
  @IsDate({ message: 'expiresAt must be a date-time with its time zone' })
  expiresAt?: Date | null;
}

export class CreateOfferDto extends CounterOfferDto {
  @ApiProperty({ enum: OfferParty, description: 'Who made the offer' })
  @IsEnum(OfferParty)
  madeBy!: OfferParty;

  @ApiPropertyOptional({
    example: 'SGD',
    description: "Must equal the deal's currency (the default)",
  })
  @Transform(upperCode)
  @IsOptional()
  @Matches(CURRENCY, { message: 'currency must be a 3-letter code' })
  currency?: string;
}
