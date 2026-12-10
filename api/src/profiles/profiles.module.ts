import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  StudentProfile,
  TeacherProfile,
} from '../database/entities/profile.entity.js';
import { ProfilesService } from './profiles.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([TeacherProfile, StudentProfile])],
  providers: [ProfilesService],
  exports: [ProfilesService],
})
export class ProfilesModule {}
