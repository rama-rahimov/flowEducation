import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AccessMode } from '../database/entities/billing.entity.js';
import {
  AccessSource,
  Entitlement,
  EntitlementStatus,
} from '../database/entities/access.entity.js';
import { TeacherProfile } from '../database/entities/profile.entity.js';
import { User, UserRole } from '../database/entities/user.entity.js';
import { MAIL_SENDER, MailSender } from '../mail/mail-sender.js';
import { ProfilesService } from '../profiles/profiles.service.js';
import { UsersService } from '../users/users.service.js';
import { InviteStudentDto } from './dto/invite-student.dto.js';
import { PasswordService } from './password.service.js';

@Injectable()
export class InvitationService {
  constructor(
    private readonly users: UsersService,
    private readonly profiles: ProfilesService,
    private readonly passwords: PasswordService,
    private readonly config: ConfigService,
    @Inject(MAIL_SENDER) private readonly mail: MailSender,
    @InjectRepository(TeacherProfile)
    private readonly teachers: Repository<TeacherProfile>,
    @InjectRepository(Entitlement)
    private readonly entitlements: Repository<Entitlement>,
  ) {}

  async invite(teacherUserId: string, dto: InviteStudentDto) {
    const email = dto.email.trim().toLowerCase();
    const name = dto.name.trim();

    if (await this.users.findByEmail(email)) {
      throw new ConflictException('Email already registered');
    }

    const teacher = await this.teachers.findOne({
      where: { user: { id: teacherUserId } },
    });

    if (!teacher) {
      throw new ForbiddenException('Only teachers can invite students');
    }

    const password = this.passwords.generate();
    const passwordHash = await this.passwords.hash(password);

    const user: User = await this.users.create({
      email,
      passwordHash,
      role: UserRole.STUDENT,
      displayName: name,
      timezone: dto.timezone,
    });

    const student = await this.profiles.createStudent(user, dto.timezone);

    await this.entitlements.save(
      this.entitlements.create({
        student,
        teacher,
        mode: AccessMode.LESSONS,
        remaining: 0,
        status: EntitlementStatus.OFFERED,
        accessSource: AccessSource.TEACHER_MANUAL,
      }),
    );

    const loginUrl = `${this.config.get<string>('WEB_ORIGIN') ?? 'http://localhost:3000'}/login`;

    await this.mail.send({
      to: email,
      subject: 'You are invited to FlowEdu',
      text: [
        `Hello ${name},`,
        '',
        'A teacher has invited you to FlowEdu.',
        `Email: ${email}`,
        `Password: ${password}`,
        '',
        `Sign in here: ${loginUrl}`,
        'You can change this password later in your profile.',
        '',
        'FlowEdu',
      ].join('\n'),
    });

    return {
      id: user.id,
      name,
      email,
      timezone: dto.timezone,
      status: 'Invited',
    };
  }
}
