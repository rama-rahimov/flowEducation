import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Entitlement } from '../database/entities/access.entity.js';
import { ActivationToken, UserSession } from '../database/entities/auth.entity.js';
import { User } from '../database/entities/user.entity.js';
import { PasswordResetToken } from '../database/entities/password-reset.entity.js';
import {
  StudentProfile,
  TeacherProfile,
} from '../database/entities/profile.entity.js';
import { MailModule } from '../mail/mail.module.js';
import { ProfilesModule } from '../profiles/profiles.module.js';
import { UsersModule } from '../users/users.module.js';
import { ActivationService } from './activation.service.js';
import { AdminUsersController } from './admin-users.controller.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { InvitationService } from './invitation.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { PasswordResetService } from './password-reset.service.js';
import { PasswordService } from './password.service.js';
import { RateLimitGuard } from './rate-limit.guard.js';
import { RolesGuard } from './roles.guard.js';
import { ACCESS_TOKEN_TTL_SECONDS, SessionService } from './session.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TeacherProfile,
      StudentProfile,
      Entitlement,
      PasswordResetToken,
      ActivationToken,
      UserSession,
      User,
    ]),
    UsersModule,
    ProfilesModule,
    MailModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        // Access tokens: 15 minutes (see SessionService); refresh tokens live in user_sessions.
        signOptions: { expiresIn: ACCESS_TOKEN_TTL_SECONDS },
      }),
    }),
  ],
  controllers: [AuthController, AdminUsersController],
  providers: [
    AuthService,
    InvitationService,
    PasswordResetService,
    PasswordService,
    JwtAuthGuard,
    RolesGuard,
    RateLimitGuard,
    SessionService,
    ActivationService,
  ],
  exports: [AuthService, JwtAuthGuard, SessionService],
})
export class AuthModule {}
