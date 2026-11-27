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
import { trim, trimOrNull } from '../../../common/utils/transforms.js';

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

  @ApiProperty({
    example: 2,
    description: 'Percent of the sale price, 0–100, 2 decimals',
  })
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100)
  saleCommissionRate!: number;

  @ApiProperty({
    example: 100,
    description: "Percent of the monthly rent, 0–100 (100 = one month's rent)",
  })
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100)
  rentalCommissionRate!: number;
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
