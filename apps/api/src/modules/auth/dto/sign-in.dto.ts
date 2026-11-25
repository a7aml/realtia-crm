import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';
import { PASSWORD_MAX_LENGTH } from '../../../common/security/password-policy.js';

export class SignInDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsEmail()
  @MaxLength(255)
  email!: string;

  // No strength rules here: only sign-up enforces the password policy.
  @IsString()
  @Length(1, PASSWORD_MAX_LENGTH)
  password!: string;
}
