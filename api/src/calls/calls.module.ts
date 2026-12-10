import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Entitlement, Group, GroupMember } from '../database/entities/access.entity.js';
import { CallSession } from '../database/entities/call.entity.js';
import { Conversation } from '../database/entities/chat.entity.js';
import { StudentProfile, TeacherProfile } from '../database/entities/profile.entity.js';
import { User } from '../database/entities/user.entity.js';
import { ClassesController, CallsController } from './calls.controller.js';
import { CallsService } from './calls.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      TeacherProfile,
      StudentProfile,
      Group,
      GroupMember,
      CallSession,
      Conversation,
      Entitlement,
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: '7d' },
      }),
    }),
  ],
  controllers: [ClassesController, CallsController],
  providers: [CallsService],
})
export class CallsModule {}
