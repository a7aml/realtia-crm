import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsString, Length, MaxLength } from 'class-validator';
import { UserRole } from '../../../generated/prisma/client.js';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../../../common/security/password-policy.js';

/**
 * Roles anyone may sign up as. Agents and admins are never self-registered
 * (security rules §1): the role is never trusted beyond this list.
 */
export const SELF_SIGN_UP_ROLES = [UserRole.CLIENT, UserRole.OWNER] as const;
export type SelfSignUpRole = (typeof SELF_SIGN_UP_ROLES)[number];

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class SignUpDto {
  @Transform(trim)
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @Length(PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH)
  password!: string;

  @Transform(trim)
  @IsString()
  @Length(1, 100)
  firstName!: string;

  @Transform(trim)
  @IsString()
  @Length(1, 100)
  lastName!: string;

  @IsIn(SELF_SIGN_UP_ROLES)
  role!: SelfSignUpRole;
}
