import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Material, Whiteboard } from '../database/entities/content.entity.js';
import {
  Assignment,
  ClassMaterial,
  LessonAttempt,
  AssignmentRecipient,
  StudentActivityDay,
  StudentWord,
  TeacherSchedule,
} from '../database/entities/student.entity.js';
import { ClassMaterialsService } from './class-materials.service.js';
import { LearningService } from './learning.service.js';
import { ScheduleService } from './schedule.service.js';
import { StudentAccessService } from './student-access.service.js';
import {
  ClassMaterialsController,
  StudentController,
  TeacherAssignmentsController,
  TeacherScheduleController,
} from './student.controller.js';
import { StudentService } from './student.service.js';
import { WordsService } from './words.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Material,
      Whiteboard,
      ClassMaterial,
      TeacherSchedule,
      Assignment,
      LessonAttempt,
      AssignmentRecipient,
      StudentWord,
      StudentActivityDay,
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
      }),
    }),
  ],
  controllers: [StudentController, TeacherScheduleController, ClassMaterialsController, TeacherAssignmentsController],
  providers: [StudentAccessService, ScheduleService, ClassMaterialsService, LearningService, WordsService, StudentService],
})
export class StudentModule {}
