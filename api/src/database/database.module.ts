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
} from './entities/billing.entity.js';
import { ActivationToken, UserSession } from './entities/auth.entity.js';
import { CallSession } from './entities/call.entity.js';
import {
  Conversation,
  ConversationClear,
  Message,
  MessageHidden,
  MessageRead,
} from './entities/chat.entity.js';
import {
  CatalogItem,
  Material,
  TeacherPurchase,
  Whiteboard,
  Word,
  WordCapture,
  WordProgress,
} from './entities/content.entity.js';
import {
  Entitlement,
  EntitlementEvent,
  Group,
  GroupMember,
} from './entities/access.entity.js';
import {
  Lesson,
  LessonOccurrence,
  Participation,
} from './entities/lesson.entity.js';
import { MediaAsset, MediaUsage } from './entities/media.entity.js';
import { PasswordResetToken } from './entities/password-reset.entity.js';
import {
  StudentProfile,
  TeacherProfile,
} from './entities/profile.entity.js';
import {
  Assignment,
  ClassMaterial,
  LessonAttempt,
  AssignmentRecipient,
  StudentActivityDay,
  StudentWord,
  TeacherSchedule,
} from './entities/student.entity.js';
import { User } from './entities/user.entity.js';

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
  ActivationToken,
  UserSession,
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
