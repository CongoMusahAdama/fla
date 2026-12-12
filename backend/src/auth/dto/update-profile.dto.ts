import { IsString, IsOptional, IsArray, Matches } from 'class-validator';

/**
 * Explicit whitelist for vendor/customer self-service profile updates.
 * Includes KYC document URL fields so soft-onboarded vendors can submit docs.
 */
export class UpdateProfileDto {
  @IsOptional()
  @Matches(/^[^<>]*$/, { message: 'Names cannot contain < or >' })
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @Matches(/^[^<>]*$/, { message: 'Names cannot contain < or >' })
  @IsString()
  shopName?: string;

  @IsOptional()
  @IsString()
  bio?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsString()
  area?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  region?: string;

  @IsOptional()
  @IsString()
  profileImage?: string;

  @IsOptional()
  @IsString()
  bannerImage?: string;

  @IsOptional()
  @IsString()
  momoNumber?: string;

  @IsOptional()
  @IsString()
  accountName?: string;

  @IsOptional()
  @IsString()
  productTypes?: string;

  @IsOptional()
  @IsString()
  storeAccentColor?: string;

  @IsOptional()
  @IsString()
  storeThemeColor?: string;

  @IsOptional()
  @IsString()
  businessRegistration?: string;

  @IsOptional()
  @IsString()
  ghanaCardFront?: string;

  @IsOptional()
  @IsString()
  ghanaCardBack?: string;

  @IsOptional()
  @IsString()
  selfie?: string;

  @IsOptional()
  @IsArray()
  paymentMethods?: Array<{
    type?: string;
    network: string;
    accountNumber: string;
    accountName: string;
  }>;
}
