import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  StudentProfile,
  SubscriptionStatus,
  TeacherProfile,
} from '../database/entities/profile.entity.js';
import { User } from '../database/entities/user.entity.js';

@Injectable()
export class ProfilesService {
  constructor(
    @InjectRepository(TeacherProfile)
    private readonly teachers: Repository<TeacherProfile>,
    @InjectRepository(StudentProfile)
    private readonly students: Repository<StudentProfile>,
  ) {}

  createTeacher(user: User, displayName?: string) {
    const base = this.slugify(displayName ?? user.email.split('@')[0]);
    const slug = `${base}-${Math.random().toString(16).slice(2, 8)}`;
    const trialEndsAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);

    return this.teachers.save(
      this.teachers.create({
        user,
        slug,
        trialEndsAt,
        subscriptionStatus: SubscriptionStatus.TRIAL,
      }),
    );
  }

  /** The teacher's subscription: trial end and status, or null without a profile. */
  async teacherPlan(userId: string) {
    const teacher = await this.teachers.findOne({ where: { user: { id: userId } } });
    if (!teacher) return null;
    return {
      status: teacher.subscriptionStatus,
      trialEndsAt: teacher.trialEndsAt ?? null,
    };
  }

  createStudent(user: User, timezone = 'Asia/Baku') {
    return this.students.save(
      this.students.create({ user, timezone }),
    );
  }

  private slugify(value: string) {
    return (
      value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'teacher'
    );
  }
}
