import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  StudentProfile,
  TeacherProfile,
} from '../database/entities/profile.entity';
import { ProfilesService } from './profiles.service';

@Module({
  imports: [TypeOrmModule.forFeature([TeacherProfile, StudentProfile])],
  providers: [ProfilesService],
  exports: [ProfilesService],
})
export class ProfilesModule {}
