import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { Entitlement, Group, GroupMember } from '../database/entities/access.entity.js';
import {
  Conversation,
  ConversationClear,
  Message,
  MessageHidden,
  MessageRead,
} from '../database/entities/chat.entity.js';
import { StudentProfile, TeacherProfile } from '../database/entities/profile.entity.js';
import { User } from '../database/entities/user.entity.js';
import { ChatController } from './chat.controller.js';
import { ChatGateway } from './chat.gateway.js';
import { ChatService } from './chat.service.js';

@Module({
  imports: [
    AuthModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
      }),
    }),
    TypeOrmModule.forFeature([
      User,
      TeacherProfile,
      StudentProfile,
      Group,
      GroupMember,
      Entitlement,
      Conversation,
      Message,
      MessageRead,
      MessageHidden,
      ConversationClear,
    ]),
  ],
  controllers: [ChatController],
  providers: [ChatService, ChatGateway],
})
export class ChatModule {}
