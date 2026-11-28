import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  ClientIntent,
  ClientStatus,
} from '../../../generated/prisma/client.js';
import {
  E164_PATTERN,
  toEmail,
  toPhone,
} from '../../../common/utils/contact-transforms.js';
import { trim, trimOrNull } from '../../../common/utils/transforms.js';

const MAX_NOTES_LENGTH = 5_000;

/**
 * Fields an agent may set. Status, assigned agent and the portal link are
 * not here, so they are rejected (forbidNonWhitelisted).
 */
export class ClientFieldsDto {
  @ApiProperty({ example: 'Mei Ling' })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  firstName!: string;

  @ApiProperty({ example: 'Wong' })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  lastName!: string;

  @ApiPropertyOptional({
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
  @Matches(E164_PATTERN, { message: 'phone must be a valid phone number' })
  phone?: string | null;

  @ApiProperty({ enum: ClientIntent })
  @IsEnum(ClientIntent)
  intent!: ClientIntent;

  @ApiProperty({
    format: 'uuid',
    description: 'Required (lead-sources.md §3); "Other" is always available',
  })
  @IsUUID()
  leadSourceId!: string;

  @ApiPropertyOptional({ nullable: true, maxLength: MAX_NOTES_LENGTH })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(MAX_NOTES_LENGTH)
  notes?: string | null;
}

export class CreateClientDto extends ClientFieldsDto {}

export class UpdateClientDto extends PartialType(ClientFieldsDto) {}

const SETTABLE_STATUSES = Object.values(ClientStatus);

export class ChangeClientStatusDto {
  @ApiProperty({ enum: ClientStatus })
  @IsIn(SETTABLE_STATUSES)
  status!: ClientStatus;

  @ApiPropertyOptional({
    nullable: true,
    maxLength: 500,
    description: 'Required when the status is LOST',
  })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  lostReason?: string | null;
}
