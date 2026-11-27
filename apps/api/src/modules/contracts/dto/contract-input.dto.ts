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
import {
  ContractStatus,
  ContractType,
} from '../../../generated/prisma/client.js';
import {
  CURRENCY,
  decimalString,
  POSITIVE_AMOUNT,
  upperCode,
} from '../../../common/utils/money-input.js';
import { trimOrNull } from '../../../common/utils/transforms.js';

const TERMS_MAX = 10_000;
const REASON_MAX = 500;

/** An ISO date-time with its offset ("…+08:00" or "…Z"). */
const ISO_WITH_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;
const toInstant = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' && ISO_WITH_OFFSET.test(value)
    ? new Date(value)
    : value;
const DATE_MESSAGE = 'must be a date-time with its time zone';

class ContractFieldsDto {
  @ApiPropertyOptional({
    example: '1880000.00',
    description: 'Defaults to the accepted offer; rent per month',
  })
  @Transform(decimalString)
  @IsOptional()
  @Matches(POSITIVE_AMOUNT, {
    message: 'price must be above 0 with at most 2 decimals',
  })
  price?: string;

  @ApiPropertyOptional({ nullable: true, example: '94000.00' })
  @Transform(decimalString)
  @IsOptional()
  @Matches(POSITIVE_AMOUNT, {
    message: 'deposit must be above 0 with at most 2 decimals',
  })
  deposit?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    example: '2027-11-30T00:00:00+08:00',
    description: 'Required for a rental; after the start date',
  })
  @Transform(toInstant)
  @IsOptional()
  @IsDate({ message: `endDate ${DATE_MESSAGE}` })
  endDate?: Date | null;

  @ApiPropertyOptional({ nullable: true, maxLength: TERMS_MAX })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(TERMS_MAX)
  terms?: string | null;
}

export class CreateContractDto extends ContractFieldsDto {
  @ApiProperty({
    enum: ContractType,
    description: 'SALE or RENTAL, as the deal',
  })
  @IsEnum(ContractType)
  type!: ContractType;

  @ApiProperty({ example: '2026-12-15T00:00:00+08:00' })
  @Transform(toInstant)
  @IsDate({ message: `startDate ${DATE_MESSAGE}` })
  startDate!: Date;

  @ApiPropertyOptional({
    example: 'SGD',
    description: "Must equal the deal's currency (the default)",
  })
  @Transform(upperCode)
  @IsOptional()
  @Matches(CURRENCY, { message: 'currency must be a 3-letter code' })
  currency?: string;
}

/** Drafts only (contracts.md §3). */
export class UpdateContractDto extends ContractFieldsDto {
  @ApiPropertyOptional({ example: '2026-12-15T00:00:00+08:00' })
  @Transform(toInstant)
  @IsOptional()
  @IsDate({ message: `startDate ${DATE_MESSAGE}` })
  startDate?: Date;
}

export class ChangeContractStatusDto {
  @ApiProperty({ enum: ContractStatus })
  @IsEnum(ContractStatus)
  status!: ContractStatus;

  @ApiPropertyOptional({
    example: '2026-11-27T15:00:00+08:00',
    description: 'Required for SIGNED; not in the future',
  })
  @Transform(toInstant)
  @IsOptional()
  @IsDate({ message: `signedAt ${DATE_MESSAGE}` })
  signedAt?: Date;

  @ApiPropertyOptional({
    nullable: true,
    maxLength: REASON_MAX,
    description: 'Required for TERMINATED',
  })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(REASON_MAX)
  terminationReason?: string | null;
}
