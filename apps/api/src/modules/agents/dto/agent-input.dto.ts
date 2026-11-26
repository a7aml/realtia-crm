import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../../../common/security/password-policy.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Empty string clears an optional text field. */
const trimOrNull = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

const PHONE = /^\+?[0-9 ()-]{6,30}$/;

/**
 * Fields an admin may set on an agent. Role, status, mustChangePassword and
 * passwordHash are not here and are rejected (forbidNonWhitelisted).
 */
export class AgentProfileFields {
  @ApiProperty({ example: 'Sarah' })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  firstName!: string;

  @ApiProperty({ example: 'Lim' })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  lastName!: string;

  @ApiProperty({ example: 'sarah.lim@realtia.test' })
  @Transform(trim)
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @ApiProperty({ example: '+65 9123 4501' })
  @Transform(trim)
  @IsString()
  @Matches(PHONE, { message: 'phone must be a valid phone number' })
  phone!: string;

  @ApiPropertyOptional({ example: 'R012345A', nullable: true })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @Length(1, 50)
  licenseNumber?: string | null;

  @ApiProperty({ example: 2.5, description: 'Percent, 0–100, 2 decimals' })
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100)
  commissionRate!: number;
}

export class CreateAgentDto extends AgentProfileFields {
  @ApiPropertyOptional({
    description: 'Leave out to have a strong password generated. Shown once.',
  })
  @IsOptional()
  @IsString()
  @Length(PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH)
  temporaryPassword?: string;
}

export class UpdateAgentDto extends PartialType(AgentProfileFields) {}

export class ResetAgentPasswordDto {
  @ApiPropertyOptional({
    description: 'Leave out to have a strong password generated. Shown once.',
  })
  @IsOptional()
  @IsString()
  @Length(PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH)
  temporaryPassword?: string;
}
