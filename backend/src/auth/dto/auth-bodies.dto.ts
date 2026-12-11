import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/**
 * Request bodies for the public / session auth endpoints.
 *
 * These MUST stay classes (not inline TS types) so the global ValidationPipe
 * validates them: otherwise a JSON object such as {"$ne": null} reaches Mongo
 * filters as an operator (NoSQL injection).
 *
 * Password rules mirror registration (CreateUserDto): any non-empty string.
 * MaxLength guards bcrypt (which only reads the first 72 bytes) and hashing cost.
 */

const PASSWORD_MAX = 128;

/** Trim strings; leave any other type untouched so @IsString rejects it. */
const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/**
 * OTP codes may arrive as a string or a JSON number. Numbers lose leading zeros,
 * so pad them back to 6 digits. Objects/arrays are left as-is and fail @IsString.
 */
const normalizeOtpCode = ({ value }: { value: unknown }) => {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
    return String(value).padStart(6, '0');
  }
  if (typeof value === 'string') return value.replace(/\s+/g, '');
  return value;
};

export class AcceptTermsDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  version?: string;
}

export class ChangePasswordDto {
  @IsOptional()
  @IsString()
  @MaxLength(PASSWORD_MAX)
  currentPassword?: string;

  @IsString()
  @IsNotEmpty({ message: 'Enter a password' })
  @MaxLength(PASSWORD_MAX)
  newPassword: string;
}

export class SendOtpDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  phone: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Matches(/^[^<>]*$/, { message: 'Names cannot contain < or >' })
  name?: string;
}

export class ResendOtpDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  phone: string;
}

export class VerifyOtpDto {
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  phone: string;

  @Transform(normalizeOtpCode)
  @IsString()
  @Matches(/^\d{4,6}$/, { message: 'Enter the 6-digit code' })
  code: string;
}

export class ForgotPasswordDto {
  @Transform(trimString)
  @IsString()
  @IsEmail()
  @MaxLength(254)
  email: string;
}

export class ResetPasswordDto {
  @IsString()
  @Matches(/^[a-f0-9]{64}$/i, { message: 'Invalid or expired reset token' })
  token: string;

  @IsString()
  @IsNotEmpty({ message: 'Enter a password' })
  @MaxLength(PASSWORD_MAX)
  password: string;
}

export class ForgotPasswordOtpDto {
  @Transform(trimString)
  @IsString()
  @IsEmail()
  @MaxLength(254)
  email: string;
}

export class ResetPasswordOtpDto {
  @Transform(trimString)
  @IsString()
  @IsEmail()
  @MaxLength(254)
  email: string;

  @Transform(normalizeOtpCode)
  @IsString()
  @Matches(/^\d{4,6}$/, { message: 'Enter the 6-digit code' })
  code: string;

  @IsString()
  @IsNotEmpty({ message: 'Enter a password' })
  @MaxLength(PASSWORD_MAX)
  password: string;
}
