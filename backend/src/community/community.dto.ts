import { ArrayMaxSize, IsArray, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export const COMMUNITY_MAX_IMAGES = 4;

export class CreateCommunityPostDto {
  /** Required: a post can be text alone or text with photos, never photos alone. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  text: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(COMMUNITY_MAX_IMAGES)
  @IsString({ each: true })
  images?: string[];
}

export class CreateCommunityCommentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  text: string;

  /** Guests only. Signed-in users use their account name. */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  name?: string;

  /** Guests only. Kept private; used to stop anonymous spam. */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  /** When replying: the comment being replied to. */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  parentId?: string;

  /** Guests only: the browser id, so the guest can be told about replies. Never shown. */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  deviceId?: string;
}

export class LikeCommunityPostDto {
  /** Guests only: a random id the browser keeps, so one phone = one like. */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  deviceId?: string;
}
