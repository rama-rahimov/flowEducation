import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { UserRole } from '../database/entities/user.entity.js';
import { ActivationService } from './activation.service.js';
import { AuthService } from './auth.service.js';
import {
  ActivateAccountDto,
  ActivationTokenDto,
  ResendActivationDto,
} from './dto/activation.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { InviteStudentDto } from './dto/invite-student.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { LogoutDto, RefreshTokenDto } from './dto/refresh-token.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { InvitationService } from './invitation.service.js';
import { JwtAuthGuard, RequestWithUser } from './jwt-auth.guard.js';
import { PasswordResetService } from './password-reset.service.js';
import { clientAddress, RateLimit, RateLimitGuard } from './rate-limit.guard.js';
import { Roles } from './roles.decorator.js';
import { RolesGuard } from './roles.guard.js';
import { ClientMeta, SessionService } from './session.service.js';

const MINUTE = 60 * 1000;

@Controller('auth')
@UseGuards(RateLimitGuard)
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly invitations: InvitationService,
    private readonly passwordReset: PasswordResetService,
    private readonly activation: ActivationService,
    private readonly sessions: SessionService,
  ) {}

  @Post('register')
  @RateLimit({ key: 'register', perClient: 10, windowMs: 60 * MINUTE })
  register(@Body() dto: RegisterDto, @Req() request: Request) {
    return this.auth.register(dto, clientMeta(request));
  }

  @Post('login')
  @HttpCode(200)
  @RateLimit({ key: 'login', perClient: 20, windowMs: 5 * MINUTE })
  login(@Body() dto: LoginDto, @Req() request: Request) {
    return this.auth.login(dto, clientMeta(request));
  }

  /** Access token expired: trade the refresh token for a new pair (rotation). */
  @Post('refresh')
  @HttpCode(200)
  @RateLimit({ key: 'refresh', perClient: 120, windowMs: 5 * MINUTE })
  refresh(@Body() dto: RefreshTokenDto, @Req() request: Request) {
    return this.auth.refresh(dto.refreshToken, clientMeta(request));
  }

  /** Signs out this device: its refresh token stops working. */
  @Post('logout')
  @HttpCode(200)
  async logout(@Body() dto: LogoutDto) {
    await this.sessions.logout(dto.refreshToken);
    return { ok: true };
  }

  /** Signs out every device of the user, this one included. */
  @UseGuards(JwtAuthGuard)
  @Post('logout-all')
  @HttpCode(200)
  async logoutAll(@Req() request: RequestWithUser) {
    const revoked = await this.sessions.revokeAll(request.user!.sub, 'logout_all');
    return { ok: true, revoked };
  }

  @UseGuards(JwtAuthGuard)
  @Get('sessions')
  listSessions(@Req() request: RequestWithUser) {
    return this.sessions.list(request.user!.sub, request.user!.sid);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('sessions/:id')
  async revokeSession(@Req() request: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.sessions.revokeOne(request.user!.sub, id);
    return { ok: true };
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() request: RequestWithUser) {
    return this.auth.me(request.user!.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('me')
  updateMe(@Req() request: RequestWithUser, @Body() dto: UpdateProfileDto) {
    return this.auth.updateProfile(request.user!.sub, dto, request.user!.sid);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  @Post('invite')
  @RateLimit({ key: 'invite', perClient: 60, windowMs: 60 * MINUTE })
  inviteStudent(@Req() request: RequestWithUser, @Body() dto: InviteStudentDto) {
    return this.invitations.invite(request.user!.sub, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  @Post('invite/:studentId/resend')
  @HttpCode(200)
  @RateLimit({ key: 'invite-resend', perClient: 30, windowMs: 60 * MINUTE })
  resendInvitation(
    @Req() request: RequestWithUser,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ) {
    return this.invitations.resend(request.user!.sub, studentId);
  }

  /** The activation page checks its link before showing the password form. */
  @Post('activation/check')
  @HttpCode(200)
  @RateLimit({ key: 'activation-check', perClient: 30, windowMs: 5 * MINUTE })
  checkActivation(@Body() dto: ActivationTokenDto) {
    return this.activation.check(dto.token);
  }

  @Post('activate')
  @HttpCode(200)
  @RateLimit({ key: 'activate', perClient: 10, windowMs: 5 * MINUTE })
  async activate(@Body() dto: ActivateAccountDto) {
    const { email } = await this.activation.activate(dto.token, dto.password);
    return { message: 'Your account is active. Sign in with your email and new password.', email };
  }

  @Post('activation/resend')
  @HttpCode(200)
  @RateLimit({ key: 'activation-resend', perClient: 5, total: 300, windowMs: 15 * MINUTE })
  resendActivation(@Body() dto: ResendActivationDto) {
    return this.activation.resendPublic(dto);
  }

  @Post('forgot-password')
  @HttpCode(200)
  @RateLimit({ key: 'forgot-password', perClient: 5, total: 300, windowMs: 15 * MINUTE })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.passwordReset.requestReset(dto);
  }

  @Post('reset-password')
  @HttpCode(200)
  @RateLimit({ key: 'reset-password', perClient: 10, windowMs: 15 * MINUTE })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.passwordReset.resetPassword(dto);
  }
}

function clientMeta(request: Request): ClientMeta {
  const agent = request.headers['user-agent'];
  return { userAgent: typeof agent === 'string' ? agent : null, ip: clientAddress(request) };
}
