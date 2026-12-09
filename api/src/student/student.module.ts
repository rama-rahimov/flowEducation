import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Material, Whiteboard } from '../database/entities/content.entity';
import {
  Assignment,
  ClassMaterial,
  LessonAttempt,
  AssignmentRecipient,
  StudentActivityDay,
  StudentWord,
  TeacherSchedule,
} from '../database/entities/student.entity';
import { ClassMaterialsService } from './class-materials.service';
import { LearningService } from './learning.service';
import { ScheduleService } from './schedule.service';
import { StudentAccessService } from './student-access.service';
import {
  ClassMaterialsController,
  StudentController,
  TeacherAssignmentsController,
  TeacherScheduleController,
} from './student.controller';
import { StudentService } from './student.service';
import { WordsService } from './words.service';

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
