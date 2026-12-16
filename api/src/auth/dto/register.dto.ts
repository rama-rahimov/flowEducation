import { Type } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import { UserRole } from '../../database/entities/user.entity.js';
import { IsTimeZone } from '../timezones.js';

export class RegisterDto {
  @IsEmail()
  email!: string;

  @MinLength(8)
  password!: string;

  /**
   * Only teachers sign up themselves. Students get their account from the teacher who
   * invites them (POST /auth/invite), so they are always linked to a teacher.
   */
  @IsOptional()
  @Type(() => Number)
  @IsIn([UserRole.TEACHER], { message: 'Students cannot sign up themselves: your teacher creates your account and sends the password by email.' })
  role?: UserRole;

  @IsOptional()
  @IsString()
  displayName?: string;

  /** The browser's time zone at sign-up; Europe/Moscow if missing. */
  @IsOptional()
  @IsTimeZone()
  timezone?: string;
}
