import { Type } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import { UserRole } from '../../database/entities/user.entity.js';

export class RegisterDto {
  @IsEmail()
  email!: string;

  @MinLength(8)
  password!: string;

  @Type(() => Number)
  @IsIn([UserRole.STUDENT, UserRole.TEACHER])
  role!: UserRole;

  @IsOptional()
  @IsString()
  displayName?: string;
}
