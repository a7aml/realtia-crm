import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { UserRole } from '../../../generated/prisma/client.js';
import { trim, trimOrNull } from '../../../common/utils/transforms.js';

// The same format admins use for agents' phones (agents module).
const PHONE = /^\+?[0-9 ()-]{6,30}$/;

/**
 * What a user may change on their own account (account.md §2). Email, role,
 * status, license and commission rates are not here and are rejected
 * (forbidNonWhitelisted).
 */
export class UpdateAccountDto {
  @ApiPropertyOptional({ example: 'Sarah', minLength: 1, maxLength: 100 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  firstName?: string;

  @ApiPropertyOptional({ example: 'Lim', minLength: 1, maxLength: 100 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  lastName?: string;

  @ApiPropertyOptional({
    example: '+65 9123 4501',
    nullable: true,
    description: 'Agents must keep a phone number; admins may clear it',
  })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @Matches(PHONE, { message: 'phone must be a valid phone number' })
  phone?: string | null;
}

export class ConfirmAvatarDto {
  @ApiProperty({ description: 'The key from the upload ticket' })
  @IsString()
  @MaxLength(500)
  storageKey!: string;
}

export class AccountAgentDto {
  @ApiProperty({ type: String, nullable: true }) licenseNumber!: string | null;
  @ApiProperty({ type: String, nullable: true, example: '2.00' })
  saleCommissionRate!: string | null;
  @ApiProperty({ type: String, nullable: true, example: '100.00' })
  rentalCommissionRate!: string | null;
}

export class AccountDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ enum: UserRole }) role!: UserRole;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
  @ApiProperty({ type: String, nullable: true }) phone!: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    description: '256 px wide; shown cropped to a circle',
  })
  avatarUrl!: string | null;
  @ApiProperty() createdAt!: string;
  @ApiProperty({ type: String, nullable: true }) lastLoginAt!: string | null;
  @ApiProperty({
    type: AccountAgentDto,
    nullable: true,
    description: 'Agents only; read only',
  })
  agent!: AccountAgentDto | null;
}
