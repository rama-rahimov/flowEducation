import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Entitlement, Group, GroupMember } from '../database/entities/access.entity';
import {
  Conversation,
  ConversationClear,
  Message,
  MessageHidden,
  MessageRead,
} from '../database/entities/chat.entity';
import { StudentProfile, TeacherProfile } from '../database/entities/profile.entity';
import { User } from '../database/entities/user.entity';
import { ChatController } from './chat.controller';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';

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
