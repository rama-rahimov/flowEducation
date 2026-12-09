import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Group, GroupMember } from '../database/entities/access.entity';
import { CallSession } from '../database/entities/call.entity';
import { Conversation } from '../database/entities/chat.entity';
import { StudentProfile, TeacherProfile } from '../database/entities/profile.entity';
import { User } from '../database/entities/user.entity';
import { ClassesController, CallsController } from './calls.controller';
import { CallsService } from './calls.service';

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
