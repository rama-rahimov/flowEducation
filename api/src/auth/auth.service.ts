import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { User, UserRole } from '../database/entities/user.entity.js';
import { ProfilesService } from '../profiles/profiles.service.js';
import { UsersService } from '../users/users.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { PasswordService } from './password.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly profiles: ProfilesService,
    private readonly passwords: PasswordService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();

    if (await this.users.findByEmail(email)) {
      throw new ConflictException('Email already registered');
    }

    const passwordHash = await this.passwords.hash(dto.password);
    // Self sign-up is for teachers only (see RegisterDto); students are invited.
    const timezone = 'Europe/Moscow';
    const user = await this.users.create({
      email,
      passwordHash,
      role: UserRole.TEACHER,
      displayName: dto.displayName,
      timezone,
    });

    await this.createProfile(user, dto.displayName, timezone);

    return this.authResponse(user);
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.users.findByEmail(email);

    if (!user || !(await this.passwords.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.authResponse(user);
  }

  async me(userId: string) {
    const user = await this.users.getByIdOrFail(userId);
    const plan =
      user.role === UserRole.TEACHER ? await this.profiles.teacherPlan(user.id) : null;
    return { ...this.publicUser(user), plan };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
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

    if (dto.password) {
      // Changing the password needs the current one: a forgotten open tab must not be enough.
      if (!dto.currentPassword || !(await this.passwords.compare(dto.currentPassword, user.passwordHash))) {
        throw new BadRequestException('The current password is not correct.');
      }
      user.passwordHash = await this.passwords.hash(dto.password);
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

  private async authResponse(user: User) {
    return {
      accessToken: await this.jwt.signAsync({
        sub: user.id,
        email: user.email,
        role: user.role,
      }),
      user: this.publicUser(user),
    };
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
      preferences: user.preferences ?? {},
      createdAt: user.createdAt,
    };
  }
}
