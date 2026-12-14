import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AccessMode } from '../database/entities/billing.entity.js';
import {
  AccessSource,
  Entitlement,
  EntitlementStatus,
} from '../database/entities/access.entity.js';
import { StudentProfile, TeacherProfile } from '../database/entities/profile.entity.js';
import { User, UserRole, UserStatus } from '../database/entities/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { ActivationService } from './activation.service.js';
import { InviteStudentDto } from './dto/invite-student.dto.js';

@Injectable()
export class InvitationService {
  constructor(
    private readonly users: UsersService,
    private readonly activation: ActivationService,
    private readonly dataSource: DataSource,
    @InjectRepository(TeacherProfile)
    private readonly teachers: Repository<TeacherProfile>,
    @InjectRepository(Entitlement)
    private readonly entitlements: Repository<Entitlement>,
  ) {}

  /**
   * Creates the student's account right away (status pending_activation, no
   * password) linked to this teacher, and emails a 24-hour activation link.
   * Inviting the same email again resends the link instead of creating a duplicate.
   */
  async invite(teacherUserId: string, dto: InviteStudentDto) {
    const email = dto.email.trim().toLowerCase();
    const name = dto.name.trim();
    const teacher = await this.teacherFor(teacherUserId);

    const existing = await this.users.findByEmail(email);
    if (existing) {
      const ownPending =
        existing.role === UserRole.STUDENT &&
        existing.status === UserStatus.PENDING_ACTIVATION &&
        (await this.isLinked(teacher, existing.id));
      if (!ownPending) throw new ConflictException('Email already registered');

      const { expiresAt } = await this.activation.issue(existing, 'invitation', {
        teacherName: teacherName(teacher),
      });
      return this.summary(existing, 'Invitation resent', expiresAt);
    }

    // Saved only if the email went out: otherwise the transaction rolls back and
    // the teacher can simply try again.
    const result = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(User, {
          email,
          passwordHash: null,
          status: UserStatus.PENDING_ACTIVATION,
          role: UserRole.STUDENT,
          displayName: name,
          timezone: dto.timezone,
        }),
      );
      const student = await manager.save(
        manager.create(StudentProfile, { user: created, timezone: dto.timezone }),
      );
      await manager.save(
        manager.create(Entitlement, {
          student,
          teacher,
          mode: AccessMode.LESSONS,
          remaining: 0,
          status: EntitlementStatus.OFFERED,
          accessSource: AccessSource.TEACHER_MANUAL,
        }),
      );
      const { expiresAt } = await this.activation.issue(
        created,
        'invitation',
        { teacherName: teacherName(teacher) },
        manager,
      );
      return { created, expiresAt };
    });

    return this.summary(result.created, 'Invited', result.expiresAt);
  }

  /** "Resend invitation" from the teacher's student list. */
  async resend(teacherUserId: string, studentUserId: string) {
    const teacher = await this.teacherFor(teacherUserId);
    const student = await this.users.findById(studentUserId);
    if (!student || student.role !== UserRole.STUDENT || !(await this.isLinked(teacher, student.id))) {
      throw new NotFoundException('Student not found');
    }
    if (student.status === UserStatus.ACTIVE) {
      throw new ConflictException('This student has already activated the account.');
    }
    if (student.status !== UserStatus.PENDING_ACTIVATION) {
      throw new ConflictException('This account is blocked.');
    }
    const { expiresAt } = await this.activation.issue(student, 'resend', {
      teacherName: teacherName(teacher),
    });
    return this.summary(student, 'Invitation resent', expiresAt);
  }

  private async teacherFor(teacherUserId: string) {
    const teacher = await this.teachers.findOne({
      where: { user: { id: teacherUserId } },
      relations: { user: true },
    });
    if (!teacher) throw new ForbiddenException('Only teachers can invite students');
    return teacher;
  }

  private async isLinked(teacher: TeacherProfile, studentUserId: string) {
    return this.entitlements.exists({
      where: { teacher: { id: teacher.id }, student: { user: { id: studentUserId } } },
    });
  }

  private summary(user: User, status: string, activationExpiresAt: Date) {
    return {
      id: user.id,
      name: user.displayName ?? '',
      email: user.email,
      timezone: user.timezone ?? null,
      status,
      accountStatus: UserStatus.PENDING_ACTIVATION,
      activationExpiresAt,
    };
  }
}

function teacherName(teacher: TeacherProfile) {
  return teacher.user?.displayName?.trim() || 'Your teacher';
}
