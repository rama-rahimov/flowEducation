import {
  IsEmail,
  IsIn,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { SUPPORTED_TIMEZONES } from '../timezones.js';

export class InviteStudentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsEmail()
  email!: string;

  @IsIn(SUPPORTED_TIMEZONES)
  timezone!: string;
}
