import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AccessAgreement,
  ExternalAccessNote,
  Payment,
  Payout,
  PlanOffer,
  TeacherPlan,
  TeacherSubscription,
} from './entities/billing.entity';
import { CallSession } from './entities/call.entity';
import {
  Conversation,
  ConversationClear,
  Message,
  MessageHidden,
  MessageRead,
} from './entities/chat.entity';
import {
  CatalogItem,
  Material,
  TeacherPurchase,
  Whiteboard,
  Word,
  WordCapture,
  WordProgress,
} from './entities/content.entity';
import {
  Entitlement,
  EntitlementEvent,
  Group,
  GroupMember,
} from './entities/access.entity';
import {
  Lesson,
  LessonOccurrence,
  Participation,
} from './entities/lesson.entity';
import { MediaAsset, MediaUsage } from './entities/media.entity';
import { PasswordResetToken } from './entities/password-reset.entity';
import {
  StudentProfile,
  TeacherProfile,
} from './entities/profile.entity';
import {
  Assignment,
  ClassMaterial,
  LessonAttempt,
  AssignmentRecipient,
  StudentActivityDay,
  StudentWord,
  TeacherSchedule,
} from './entities/student.entity';
import { User } from './entities/user.entity';

const entities = [
  User,
  TeacherProfile,
  StudentProfile,
  TeacherPlan,
  TeacherSubscription,
  PlanOffer,
  Payment,
  Payout,
  AccessAgreement,
  ExternalAccessNote,
  Group,
  GroupMember,
  Entitlement,
  EntitlementEvent,
  Lesson,
  LessonOccurrence,
  Participation,
  Word,
  WordCapture,
  WordProgress,
  Material,
  CatalogItem,
  TeacherPurchase,
  Whiteboard,
  Conversation,
  Message,
  MessageRead,
  MessageHidden,
  ConversationClear,
  CallSession,
  PasswordResetToken,
  MediaAsset,
  MediaUsage,
  ClassMaterial,
  TeacherSchedule,
  Assignment,
  LessonAttempt,
  AssignmentRecipient,
  StudentWord,
  StudentActivityDay,
];

@Module({
  imports: [TypeOrmModule.forFeature(entities)],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
