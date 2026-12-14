import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AccessMode } from '../database/entities/billing.entity.js';
import {
  AccessSource,
  Entitlement,
  EntitlementStatus,
} from '../database/entities/access.entity.js';
import { StudentProfile, TeacherProfile } from '../database/entities/profile.entity.js';
import { User, UserRole } from '../database/entities/user.entity.js';
import { MAIL_SENDER, MailSender } from '../mail/mail-sender.js';
import { renderMail } from '../mail/mail-template.js';
import { UsersService } from '../users/users.service.js';
import { InviteStudentDto } from './dto/invite-student.dto.js';
import { PasswordService } from './password.service.js';

@Injectable()
export class InvitationService {
  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    @Inject(MAIL_SENDER) private readonly mail: MailSender,
    @InjectRepository(TeacherProfile)
    private readonly teachers: Repository<TeacherProfile>,
  ) {}

  async invite(teacherUserId: string, dto: InviteStudentDto) {
    const email = dto.email.trim().toLowerCase();
    const name = dto.name.trim();

    if (await this.users.findByEmail(email)) {
      throw new ConflictException('Email already registered');
    }

    const teacher = await this.teachers.findOne({
      where: { user: { id: teacherUserId } },
      relations: { user: true },
    });

    if (!teacher) {
      throw new ForbiddenException('Only teachers can invite students');
    }

    const password = this.passwords.generate();
    const passwordHash = await this.passwords.hash(password);

    // The account is saved only if the email with the password was sent: otherwise
    // the transaction rolls back and the teacher can simply try again.
    const user = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(User, {
          email,
          passwordHash,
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

      await this.mail.send({
        to: email,
        subject: `${teacherName(teacher)} invited you to FlowEdu`,
        ...this.invitationMail(name, email, password, teacherName(teacher)),
      });
      return created;
    });

    return {
      id: user.id,
      name,
      email,
      timezone: dto.timezone,
      status: 'Invited',
    };
  }

  private invitationMail(name: string, email: string, password: string, teacher: string) {
    const origin = (this.config.get<string>('WEB_ORIGIN') ?? 'http://localhost:3000').replace(/\/+$/, '');
    return renderMail({
      title: 'Your student account is ready',
      greeting: `Hello ${name},`,
      paragraphs: [
        `${teacher} invited you to FlowEdu, where you will find your lessons, words, homework and schedule.`,
        'Sign in to your student cabinet with these details:',
      ],
      details: [
        { label: 'Email', value: email },
        { label: 'Password', value: password },
      ],
      button: { label: 'Sign in to FlowEdu', url: `${origin}/login?as=student` },
      footer: [
        'You can change the password after signing in, in Settings.',
        'If you did not expect this email, you can ignore it.',
      ],
    });
  }
}

function teacherName(teacher: TeacherProfile) {
  return teacher.user?.displayName?.trim() || 'Your teacher';
}
