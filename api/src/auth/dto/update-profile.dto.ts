import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { IsTimeZone } from '../timezones.js';

export class NotificationPreferencesDto {
  @IsOptional()
  @IsBoolean()
  browser?: boolean;

  @IsOptional()
  @IsBoolean()
  sound?: boolean;
}

export class PreferencesDto {
  @IsOptional()
  @IsIn(['az', 'ru', 'en'])
  language?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => NotificationPreferencesDto)
  notifications?: NotificationPreferencesDto;
}

export class UpdateProfileDto {
  @IsOptional()
  @MinLength(8)
  password?: string;

  /** Required with `password`: the password the user has now. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  currentPassword?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  firstName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  lastName?: string | null;

  @IsOptional()
  @IsDateString()
  birthDate?: string | null;

  @IsOptional()
  @IsIn(['female', 'male'])
  gender?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  location?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  country?: string | null;

  @IsOptional()
  @IsTimeZone()
  timezone?: string | null;

  /** A data URL of a small image (resized in the browser) or null to remove the photo. */
  @IsOptional()
  @IsString()
  @MaxLength(700000)
  avatarUrl?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => PreferencesDto)
  preferences?: PreferencesDto;
}
