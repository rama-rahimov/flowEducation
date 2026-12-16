import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { User, UserRole, UserStatus } from '../database/entities/user.entity.js';
import { ProfilesService } from '../profiles/profiles.service.js';
import { UsersService } from '../users/users.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { PasswordService } from './password.service.js';
import { ClientMeta, SessionService } from './session.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly profiles: ProfilesService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
  ) {}

  async register(dto: RegisterDto, meta: ClientMeta) {
    const email = dto.email.trim().toLowerCase();

    if (await this.users.findByEmail(email)) {
      throw new ConflictException('Email already registered');
    }

    const passwordHash = await this.passwords.hash(dto.password);
    // Self sign-up is for teachers only (see RegisterDto); students are invited.
    const timezone = dto.timezone || 'Europe/Moscow';
    const user = await this.users.create({
      email,
      passwordHash,
      role: UserRole.TEACHER,
      status: UserStatus.ACTIVE,
      activatedAt: new Date(),
      displayName: dto.displayName,
      timezone,
    });

    await this.createProfile(user, dto.displayName, timezone);

    // Signing up signs the teacher in: that is their first login.
    return this.signIn(user, meta);
  }

  async login(dto: LoginDto, meta: ClientMeta) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.users.findByEmail(email);

    if (user?.status === UserStatus.PENDING_ACTIVATION) {
      throw new ForbiddenException({
        statusCode: 403,
        code: 'ACCOUNT_NOT_ACTIVATED',
        message:
          'This account is not activated yet. Open the activation link from the invitation email, or request a new link.',
      });
    }

    if (!user?.passwordHash || !(await this.passwords.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.status === UserStatus.BLOCKED) {
      throw new ForbiddenException({
        statusCode: 403,
        code: 'ACCOUNT_BLOCKED',
        message: 'This account is blocked. Contact your teacher or support.',
      });
    }

    return this.signIn(user, meta);
  }

  /** New access + refresh token pair for the session behind a refresh token. */
  refresh(refreshToken: string, meta: ClientMeta) {
    return this.sessions.refresh(refreshToken, meta);
  }

  async me(userId: string) {
    const user = await this.users.getByIdOrFail(userId);
    const plan =
      user.role === UserRole.TEACHER ? await this.profiles.teacherPlan(user.id) : null;
    return { ...this.publicUser(user), plan };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto, currentSessionId?: string) {
    const user = await this.users.getByIdOrFail(userId);
    const fields: Array<
      | 'firstName'
      | 'lastName'
      | 'birthDate'
      | 'gender'
      | 'location'
      | 'phone'
      | 'country'
      | 'timezone'
    > = [
      'firstName',
      'lastName',
      'birthDate',
      'gender',
      'location',
      'phone',
      'country',
      'timezone',
    ];

    for (const field of fields) {
      if (dto[field] !== undefined) {
        (user as unknown as Record<string, unknown>)[field] = dto[field] ?? null;
      }
    }

    let passwordChanged = false;
    if (dto.password) {
      // Changing the password needs the current one: a forgotten open tab must not be enough.
      if (
        !dto.currentPassword ||
        !user.passwordHash ||
        !(await this.passwords.compare(dto.currentPassword, user.passwordHash))
      ) {
        throw new BadRequestException('The current password is not correct.');
      }
      user.passwordHash = await this.passwords.hash(dto.password);
      passwordChanged = true;
    }

    if (dto.avatarUrl !== undefined) {
      const avatar = dto.avatarUrl?.trim() || null;
      if (avatar && !/^data:image\/(png|jpe?g|webp);base64,[a-z0-9+/=]+$/i.test(avatar) && !/^https:\/\//i.test(avatar)) {
        throw new BadRequestException('Choose a PNG, JPEG or WebP picture.');
      }
      user.avatarUrl = avatar;
    }

    if (dto.preferences) {
      const current = user.preferences ?? {};
      const currentNotifications = current.notifications ?? {};
      user.preferences = {
        ...current,
        ...(dto.preferences.language ? { language: dto.preferences.language } : {}),
        notifications: { ...currentNotifications, ...(dto.preferences.notifications ?? {}) },
      };
    }

    await this.users.update(user);
    if (passwordChanged) {
      // Every other device must sign in with the new password; this one stays signed in.
      await this.sessions.revokeAll(user.id, 'password_changed', currentSessionId);
    }
    return this.publicUser(user);
  }

  private async createProfile(user: User, displayName?: string, timezone?: string) {
    if (user.role === UserRole.TEACHER) {
      await this.profiles.createTeacher(user, displayName);
      return;
    }

    if (user.role === UserRole.STUDENT) {
      await this.profiles.createStudent(user, timezone);
    }
  }

  /** Records the sign-in and starts a new session (access + refresh token). */
  private async signIn(user: User, meta: ClientMeta) {
    const now = new Date();
    user.firstLoginAt ??= now;
    user.lastLoginAt = now;
    await this.users.recordLogin(user.id, now);
    const tokens = await this.sessions.start(user, meta);
    return { ...tokens, user: this.publicUser(user) };
  }

  private publicUser(user: User) {
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      displayName: user.displayName,
      firstName: user.firstName,
      lastName: user.lastName,
      birthDate: user.birthDate,
      gender: user.gender,
      location: user.location,
      phone: user.phone,
      country: user.country,
      timezone:
        user.timezone ??
        (user.role === UserRole.TEACHER ? 'Europe/Moscow' : 'Asia/Baku'),
      avatarUrl: user.avatarUrl ?? null,
      status: user.status,
      preferences: user.preferences ?? {},
      createdAt: user.createdAt,
    };
  }
}
