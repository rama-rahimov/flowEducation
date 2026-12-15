import {
  ConfigService,
} from '@nestjs/config';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  Entitlement,
  Group,
  GroupMember,
  LessonType,
} from '../database/entities/access.entity.js';
import { presence } from '../chat/presence.js';
import { CallSession, CallSessionStatus } from '../database/entities/call.entity.js';
import { Conversation, ConversationType } from '../database/entities/chat.entity.js';
import { StudentProfile, TeacherProfile } from '../database/entities/profile.entity.js';
import { User, UserRole } from '../database/entities/user.entity.js';
import { CreateClassDto } from './dto/create-class.dto.js';
import { UpdateClassDto } from './dto/update-class.dto.js';

export interface CallResponse {
  id?: string;
  state: CallSessionStatus | 'idle';
  mode: 'preview' | 'live';
  className?: string;
  teacherName?: string;
  roomName?: string | null;
  url?: string | null;
  token?: string | null;
  note?: string;
}

@Injectable()
export class CallsService {
  constructor(
    @InjectRepository(CallSession)
    private readonly sessions: Repository<CallSession>,
    @InjectRepository(Group)
    private readonly groups: Repository<Group>,
    @InjectRepository(GroupMember)
    private readonly groupMembers: Repository<GroupMember>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(TeacherProfile)
    private readonly teacherProfiles: Repository<TeacherProfile>,
    @InjectRepository(StudentProfile)
    private readonly studentProfiles: Repository<StudentProfile>,
    @InjectRepository(Conversation)
    private readonly conversations: Repository<Conversation>,
    @InjectRepository(Entitlement)
    private readonly entitlements: Repository<Entitlement>,
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
  ) {}

  async listClasses(userId: string) {
    const user = await this.userById(userId);
    let groups: Group[] = [];

    if (user.role === UserRole.TEACHER) {
      groups = await this.groups.find({
        where: { teacher: { user: { id: userId } } },
        relations: {
          teacher: { user: true },
          members: { student: { user: true } },
        },
        order: { createdAt: 'ASC' },
      });
    } else if (user.role === UserRole.STUDENT) {
      const memberships = await this.groupMembers.find({
        where: { student: { user: { id: userId } } },
        relations: {
          group: {
            teacher: { user: true },
            members: { student: { user: true } },
          },
        },
        order: { joinedAt: 'ASC' },
      });
      groups = memberships.map((membership) => membership.group);
    }

    return Promise.all(groups.map((group) => this.classSummary(group)));
  }

  /** Students the teacher may put in a class: only the ones this teacher invited. */
  async listStudents(userId: string) {
    const teacher = await this.teacherForUser(userId);

    const records = await this.entitlements.find({
      where: { teacher: { id: teacher.id } },
      relations: { student: { user: true } },
      order: { createdAt: 'ASC' },
    });
    const byId = new Map<string, User>();
    for (const record of records) {
      const user = record.student?.user;
      if (user && !byId.has(user.id)) byId.set(user.id, user);
    }
    const students = [...byId.values()];

    return students.map((student) => ({
      id: student.id,
      name: this.studentDisplayName(student),
      email: student.email,
    }));
  }

  /**
   * The teacher's own students (an access record with this teacher or a seat in
   * one of the teacher's classes) with their latest access and their classes.
   */
  async listRoster(userId: string) {
    const teacher = await this.teacherForUser(userId);
    const [records, groups] = await Promise.all([
      this.entitlements.find({
        where: { teacher: { id: teacher.id } },
        relations: { student: { user: true } },
        order: { createdAt: 'DESC' },
      }),
      this.groups.find({
        where: { teacher: { id: teacher.id } },
        relations: { members: { student: { user: true } } },
        order: { createdAt: 'ASC' },
      }),
    ]);

    type RosterRow = {
      id: string;
      name: string;
      email: string;
      /** pending_activation | active | blocked */
      accountStatus: string;
      lastLoginAt: Date | null;
      classes: { id: string; name: string }[];
      access: {
        mode: string;
        remaining: number;
        expiresAt: Date | null;
        status: string;
        frozen: boolean;
      } | null;
    };
    const rows = new Map<string, RosterRow>();
    const rowFor = (user: User) => {
      let row = rows.get(user.id);
      if (!row) {
        row = {
          id: user.id,
          name: this.studentDisplayName(user),
          email: user.email,
          accountStatus: user.status,
          lastLoginAt: user.lastLoginAt ?? null,
          classes: [],
          access: null,
        };
        rows.set(user.id, row);
      }
      return row;
    };

    for (const record of records) {
      const user = record.student?.user;
      if (!user) continue;
      const row = rowFor(user);
      // Records are newest first: the first one is the current access.
      row.access ??= {
        mode: record.mode,
        remaining: record.remaining,
        expiresAt: record.expiresAt ?? null,
        status: record.status,
        frozen: record.frozen,
      };
    }

    for (const group of groups) {
      for (const member of group.members ?? []) {
        const user = member.student?.user;
        if (user) rowFor(user).classes.push({ id: group.id, name: group.name });
      }
    }

    return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  async createClass(userId: string, dto: CreateClassDto) {
    const teacher = await this.teacherForUser(userId);
    const name = this.normalizeName(dto.name);
    await this.assertNameAvailable(name);

    const group = await this.groups.save(
      this.groups.create({
        teacher,
        name,
        lessonType: dto.lessonType,
        image: dto.image ?? null,
      }),
    );

    return this.classSummary(await this.classById(group.id));
  }

  async updateClass(userId: string, classId: string, dto: UpdateClassDto) {
    const group = await this.ownedGroup(userId, classId);

    if (
      dto.lessonType === LessonType.INDIVIDUAL &&
      (group.members?.length ?? 0) > 1
    ) {
      throw new BadRequestException(
        'An individual class can have only one student. Remove extra students first.',
      );
    }

    const changes: Partial<Group> = {};

    if (dto.name !== undefined) {
      const name = this.normalizeName(dto.name);
      await this.assertNameAvailable(name, classId);
      changes.name = name;
    }
    if (dto.lessonType !== undefined) {
      changes.lessonType = dto.lessonType;
    }
    if (dto.image !== undefined) {
      changes.image = dto.image ?? null;
    }

    if (Object.keys(changes).length) {
      await this.groups.update({ id: classId }, changes);
    }

    return this.classSummary(await this.classById(classId));
  }

  async addMember(userId: string, classId: string, studentId: string) {
    const group = await this.ownedGroup(userId, classId);

    const studentUser = await this.users.findOne({
      where: { id: studentId, role: UserRole.STUDENT },
    });
    if (!studentUser) throw new NotFoundException('Student not found');

    const student = await this.studentProfiles.findOne({
      where: { user: { id: studentId } },
    });
    if (!student) throw new NotFoundException('Student profile not found');

    // A teacher can add only a student they invited (an access record with them).
    const linked = await this.entitlements.exists({
      where: { teacher: { id: group.teacher.id }, student: { id: student.id } },
    });
    if (!linked) throw new ForbiddenException('This student is not your student');

    const existing = await this.groupMembers.findOne({
      where: { group: { id: classId }, student: { id: student.id } },
    });
    if (existing) throw new ConflictException('Student is already in this class');

    if (
      group.lessonType === LessonType.INDIVIDUAL &&
      (group.members?.length ?? 0) >= 1
    ) {
      throw new BadRequestException(
        'An individual class can have only one student',
      );
    }

    await this.groupMembers.save(this.groupMembers.create({ group, student }));

    return this.classSummary(await this.classById(classId));
  }

  /** Ids of this class's students who have the app open right now. */
  async classPresence(userId: string, classId: string) {
    const group = await this.ownedGroup(userId, classId);
    const online = (group.members ?? [])
      .map((member) => member.student.user?.id)
      .filter((id): id is string => Boolean(id) && presence.isOnline(id!));

    return { online };
  }

  async removeMember(userId: string, classId: string, studentId: string) {
    await this.ownedGroup(userId, classId);

    const member = await this.groupMembers.findOne({
      where: { group: { id: classId }, student: { user: { id: studentId } } },
    });
    if (member) {
      await this.groupMembers.delete({ id: member.id });
    }

    return this.classSummary(await this.classById(classId));
  }

  async startClassCall(userId: string, groupId: string): Promise<CallResponse> {
    const user = await this.userById(userId);
    if (user.role !== UserRole.TEACHER) {
      throw new ForbiddenException('Only a teacher can start a class call');
    }

    const group = await this.groups.findOne({
      where: { id: groupId, teacher: { user: { id: userId } } },
      relations: { teacher: { user: true } },
    });

    if (!group) throw new NotFoundException('Class not found');

    await this.sessions.update(
      { group: { id: groupId }, status: In([CallSessionStatus.CALLING, CallSessionStatus.ACTIVE]) },
      { status: CallSessionStatus.ENDED },
    );

    const enabled = this.isLiveKitEnabled();
    const roomName = enabled ? `flowedu-class-${groupId}` : undefined;

    const session = await this.sessions.save(
      this.sessions.create({
        group,
        initiatedBy: user,
        status: CallSessionStatus.CALLING,
        livekitEnabled: enabled,
        roomName,
      }),
    );

    return this.mapCall(session, group, user, enabled);
  }

  async getClassCall(userId: string, groupId: string): Promise<CallResponse> {
    const user = await this.userById(userId);
    await this.assertClassAccess(user, groupId);

    const session = await this.sessions.findOne({
      where: {
        group: { id: groupId },
        status: In([CallSessionStatus.CALLING, CallSessionStatus.ACTIVE]),
      },
      relations: { group: { teacher: { user: true } } },
      order: { createdAt: 'DESC' },
    });

    if (!session) {
      return { state: 'idle', mode: this.isLiveKitEnabled() ? 'live' : 'preview' };
    }

    return this.mapCall(session, session.group, user, this.isLiveKitEnabled());
  }

  async getIncoming(userId: string): Promise<CallResponse> {
    const user = await this.userById(userId);
    if (user.role !== UserRole.STUDENT) {
      return { state: 'idle', mode: this.isLiveKitEnabled() ? 'live' : 'preview' };
    }

    const memberships = await this.groupMembers.find({
      where: { student: { user: { id: userId } } },
      relations: { group: true },
    });
    const groupIds = memberships.map((membership) => membership.group.id);
    if (!groupIds.length) {
      return { state: 'idle', mode: this.isLiveKitEnabled() ? 'live' : 'preview' };
    }

    const session = await this.sessions.findOne({
      where: {
        group: { id: In(groupIds) },
        status: In([CallSessionStatus.CALLING, CallSessionStatus.ACTIVE]),
      },
      relations: { group: { teacher: { user: true } } },
      order: { createdAt: 'DESC' },
    });

    if (!session) {
      return { state: 'idle', mode: this.isLiveKitEnabled() ? 'live' : 'preview' };
    }

    return this.mapCall(session, session.group, user, this.isLiveKitEnabled());
  }

  async answer(userId: string, sessionId: string): Promise<CallResponse> {
    const user = await this.userById(userId);
    const session = await this.sessionForStudent(userId, sessionId);

    if (session.status !== CallSessionStatus.CALLING) {
      return this.mapCall(session, session.group, user, this.isLiveKitEnabled());
    }

    session.status = CallSessionStatus.ACTIVE;
    await this.sessions.save(session);

    return this.mapCall(session, session.group, user, this.isLiveKitEnabled());
  }

  async decline(userId: string, sessionId: string) {
    const session = await this.sessionForStudent(userId, sessionId);
    session.status = CallSessionStatus.ENDED;
    await this.sessions.save(session);
    return { state: CallSessionStatus.ENDED, mode: this.isLiveKitEnabled() ? 'live' : 'preview' };
  }

  async end(userId: string, sessionId: string) {
    const user = await this.userById(userId);
    const session = await this.sessions.findOne({
      where: { id: sessionId },
      relations: {
        initiatedBy: true,
        group: { teacher: { user: true }, members: { student: { user: true } } },
      },
    });

    if (!session) throw new NotFoundException('Call session not found');

    const isInitiator = session.initiatedBy.id === userId;
    const isGroupTeacher = user.role === UserRole.TEACHER &&
      session.group.teacher.user.id === userId;
    const isMember = user.role === UserRole.STUDENT &&
      session.group.members?.some(
        (member) => member.student.user?.id === userId,
      );

    if (!isInitiator && !isGroupTeacher && !isMember) {
      throw new ForbiddenException('Call session is not available');
    }

    session.status = CallSessionStatus.ENDED;
    await this.sessions.save(session);

    return { state: CallSessionStatus.ENDED, mode: this.isLiveKitEnabled() ? 'live' : 'preview' };
  }

  private async sessionForStudent(userId: string, sessionId: string) {
    const user = await this.userById(userId);
    if (user.role !== UserRole.STUDENT) {
      throw new ForbiddenException('Only a student can answer a class call');
    }

    const session = await this.sessions.findOne({
      where: { id: sessionId },
      relations: { group: { teacher: { user: true }, members: { student: { user: true } } } },
    });

    if (!session) throw new NotFoundException('Call session not found');

    const isMember = session.group.members?.some(
      (member) => member.student.user?.id === userId,
    );

    if (!isMember) throw new ForbiddenException('Class is not available');

    return session;
  }

  private async assertClassAccess(user: User, groupId: string) {
    if (user.role === UserRole.TEACHER) {
      const group = await this.groups.findOne({
        where: { id: groupId, teacher: { user: { id: user.id } } },
      });
      if (!group) throw new ForbiddenException('Class is not available');
      return;
    }

    const membership = await this.groupMembers.findOne({
      where: { group: { id: groupId }, student: { user: { id: user.id } } },
    });
    if (!membership) throw new ForbiddenException('Class is not available');
  }

  private async ensureGroupConversation(group: Group) {
    const existing = await this.conversations.findOne({
      where: { group: { id: group.id } },
    });

    if (existing) return existing;

    return this.conversations.save(
      this.conversations.create({
        type: ConversationType.GROUP,
        teacher: group.teacher,
        group,
      }),
    );
  }

  private isLiveKitEnabled() {
    return this.config.get<string>('LIVEKIT_ENABLED') === 'true';
  }

  private async mapCall(
    session: CallSession,
    group: Group,
    user: User,
    enabled: boolean,
  ): Promise<CallResponse> {
    const teacherName =
      group.teacher?.user?.displayName ?? group.teacher?.user?.email ?? 'Teacher';

    if (!enabled) {
      return {
        id: session.id,
        state: session.status,
        mode: 'preview',
        className: group.name,
        teacherName,
        roomName: null,
        url: null,
        token: null,
        note: 'Preview mode · LiveKit disabled',
      };
    }

    const url = this.config.get<string>('LIVEKIT_URL');
    const apiKey = this.config.get<string>('LIVEKIT_API_KEY');
    const apiSecret = this.config.get<string>('LIVEKIT_API_SECRET');

    if (!url || !apiKey || !apiSecret) {
      throw new InternalServerErrorException(
        'LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET are required',
      );
    }

    const token = await this.createToken({
      apiKey,
      apiSecret,
      identity: user.id,
      name: user.displayName ?? user.email,
      roomName: session.roomName ?? `flowedu-class-${group.id}`,
      groupId: group.id,
      role: user.role === UserRole.TEACHER ? 'teacher' : 'student',
    });

    return {
      id: session.id,
      state: session.status,
      mode: 'live',
      className: group.name,
      teacherName,
      roomName: session.roomName ?? `flowedu-class-${group.id}`,
      url,
      token,
    };
  }

  private createToken(input: {
    apiKey: string;
    apiSecret: string;
    identity: string;
    name: string;
    roomName: string;
    groupId: string;
    role: 'teacher' | 'student';
  }) {
    const now = Math.floor(Date.now() / 1000);

    return this.jwt.signAsync(
      {
        exp: now + 60 * 60,
        nbf: now - 60,
        iss: input.apiKey,
        sub: input.identity,
        name: input.name,
        metadata: JSON.stringify({ groupId: input.groupId, role: input.role }),
        video: {
          room: input.roomName,
          roomJoin: true,
          canPublish: true,
          canSubscribe: true,
          canPublishData: true,
        },
      },
      {
        secret: input.apiSecret,
        algorithm: 'HS256',
      },
    );
  }

  private async assertTeacher(userId: string) {
    const user = await this.userById(userId);
    if (user.role !== UserRole.TEACHER) {
      throw new ForbiddenException('Only a teacher can manage classes');
    }
    return user;
  }

  private async teacherForUser(userId: string) {
    await this.assertTeacher(userId);

    const teacher = await this.teacherProfiles.findOne({
      where: { user: { id: userId } },
    });
    if (!teacher) throw new NotFoundException('Teacher profile not found');

    return teacher;
  }

  private async ownedGroup(userId: string, classId: string) {
    await this.assertTeacher(userId);

    const group = await this.groups.findOne({
      where: { id: classId, teacher: { user: { id: userId } } },
      relations: { teacher: { user: true }, members: { student: { user: true } } },
    });
    if (!group) throw new NotFoundException('Class not found');

    return group;
  }

  private async classById(classId: string) {
    const group = await this.groups.findOne({
      where: { id: classId },
      relations: { teacher: { user: true }, members: { student: { user: true } } },
    });
    if (!group) throw new NotFoundException('Class not found');

    return group;
  }

  private normalizeName(name: string) {
    const normalized = name?.trim();
    if (!normalized) throw new BadRequestException('Class name is required');

    return normalized;
  }

  private async assertNameAvailable(name: string, excludeId?: string) {
    const normalized = name.trim().toLowerCase();
    const groups = await this.groups.find({ select: { id: true, name: true } });
    const duplicate = groups.some(
      (group) =>
        group.id !== excludeId &&
        group.name.trim().toLowerCase() === normalized,
    );

    if (duplicate) throw new ConflictException('Class name already exists');
  }

  private studentDisplayName(user: User) {
    const fullName = [user.firstName, user.lastName]
      .filter((part): part is string => Boolean(part))
      .join(' ')
      .trim();

    return user.displayName?.trim() || fullName || user.email.split('@')[0];
  }

  private async classSummary(group: Group) {
    const conversation = await this.ensureGroupConversation(group);
    const count = group.members?.length ?? 0;

    return {
      id: group.id,
      name: group.name,
      type: count > 1 ? 'Group class' : 'Private class',
      meta: `${count} student${count === 1 ? '' : 's'}`,
      members: (group.members ?? []).map((member) => {
        const studentUser = member.student.user;

        return {
          id: studentUser?.id ?? member.student.id,
          name: studentUser ? this.studentDisplayName(studentUser) : 'Student',
          avatar: null,
        };
      }),
      conversationId: conversation.id,
      lessonType: group.lessonType,
      image: group.image ?? null,
    };
  }

  private async userById(userId: string) {
    const user = await this.groups.manager.findOne(User, {
      where: { id: userId },
    });

    if (!user) throw new NotFoundException('User not found');
    return user;
  }
}
