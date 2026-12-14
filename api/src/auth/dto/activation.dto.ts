import { IsEmail, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';

export class ActivationTokenDto {
  @IsString()
  @MinLength(20)
  @MaxLength(200)
  token!: string;
}

export class ActivateAccountDto extends ActivationTokenDto {
  @IsString()
  @MinLength(8, { message: 'The password must be at least 8 characters long.' })
  @MaxLength(128)
  password!: string;
}

/** Either the old link's token (activation page) or the email (sign-in page). */
export class ResendActivationDto {
  @ValidateIf((dto: ResendActivationDto) => !dto.email)
  @IsString()
  @MinLength(20)
  @MaxLength(200)
  token?: string;

  @ValidateIf((dto: ResendActivationDto) => !dto.token)
  @IsEmail({}, { message: 'Enter a valid email.' })
  email?: string;
}
