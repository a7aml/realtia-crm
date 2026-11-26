import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { OwnerType } from '../../../generated/prisma/client.js';
import { normalizeEmail } from '../../../common/utils/normalize-email.js';
import { normalizePhone } from '../../../common/utils/phone.js';
import { trim, trimOrNull } from '../../../common/utils/transforms.js';

const E164 = /^\+[1-9]\d{6,14}$/;
const MAX_NOTES_LENGTH = 5_000;

/** Empty clears; otherwise stored trimmed and lower-case. */
const toEmail = ({ value }: { value: unknown }): unknown => {
  const cleaned = trimOrNull({ value });
  return typeof cleaned === 'string' ? normalizeEmail(cleaned) : cleaned;
};

/**
 * Empty clears; a valid number becomes E.164 (no country code = +65).
 * An invalid one is kept as typed so the E.164 check below rejects it.
 */
const toPhone = ({ value }: { value: unknown }): unknown => {
  const cleaned = trimOrNull({ value });
  return typeof cleaned === 'string'
    ? (normalizePhone(cleaned) ?? cleaned)
    : cleaned;
};

/**
 * Fields an agent may set. The assigned agent, ids and dates are not here,
 * so they are rejected (forbidNonWhitelisted): the server sets them.
 */
export class OwnerFieldsDto {
  @ApiProperty({ enum: OwnerType })
  @IsEnum(OwnerType)
  type!: OwnerType;

  @ApiProperty({ example: 'Wei Ming' })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  firstName!: string;

  @ApiProperty({ example: 'Tan' })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  lastName!: string;

  @ApiPropertyOptional({
    example: 'weiming.tan@example.com',
    nullable: true,
    description: 'Email or phone is required',
  })
  @Transform(toEmail)
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string | null;

  @ApiPropertyOptional({
    example: '+65 9123 4567',
    nullable: true,
    description: 'Stored in E.164; without a country code it is read as +65',
  })
  @Transform(toPhone)
  @IsOptional()
  @IsString()
  @Matches(E164, { message: 'phone must be a valid phone number' })
  phone?: string | null;

  @ApiPropertyOptional({ nullable: true, maxLength: MAX_NOTES_LENGTH })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(MAX_NOTES_LENGTH)
  notes?: string | null;
}

export class CreateOwnerDto extends OwnerFieldsDto {}

export class UpdateOwnerDto extends PartialType(OwnerFieldsDto) {}
