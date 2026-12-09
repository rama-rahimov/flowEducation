import { join } from 'node:path';
import * as bcrypt from 'bcryptjs';
import { config as loadEnv } from 'dotenv';
import { DataSource } from 'typeorm';
import { AccessMode } from './entities/billing.entity';
import {
  AccessSource,
  EntitlementStatus,
  Group,
  GroupMember,
  Entitlement,
} from './entities/access.entity';
import { Conversation, ConversationType, Message } from './entities/chat.entity';
import { StudentProfile, TeacherProfile, SubscriptionStatus } from './entities/profile.entity';
import { User, UserRole } from './entities/user.entity';

loadEnv();

const dataSource = new DataSource({
  type: 'postgres',
  host: process.env.DATABASE_HOST ?? 'localhost',
  port: Number(process.env.DATABASE_PORT ?? 5433),
  username: process.env.DATABASE_USER ?? 'flowedu',
  password: process.env.DATABASE_PASSWORD ?? 'flowedu',
  database: process.env.DATABASE_NAME ?? 'flowedu',
  entities: [join(__dirname, '**', '*.entity.js')],
  synchronize: false,
});

async function ensureUser(email: string, role: UserRole, displayName: string) {
  const users = dataSource.getRepository(User);
  let user = await users.findOne({ where: { email } });

  if (!user) {
    user = await users.save(
      users.create({
        email,
        passwordHash: await bcrypt.hash('password123', 10),
        role,
        displayName,
      }),
    );
  }

  return user;
}

async function main() {
  await dataSource.initialize();

  const teacherUser = await ensureUser(
    'verify_teacher@example.com',
    UserRole.TEACHER,
    'Elena Smirnova',
  );
  const annaUser = await ensureUser('anna@example.com', UserRole.STUDENT, 'Anna Koval');
  const markUser = await ensureUser('mark@example.com', UserRole.STUDENT, 'Mark Turner');
  // Development administrator for the Admin Panel (catalog materials).
  await ensureUser('admin@example.com', UserRole.ADMIN, 'FlowEdu Admin');

  const teacherProfiles = dataSource.getRepository(TeacherProfile);
  const studentProfiles = dataSource.getRepository(StudentProfile);

  let teacher = await teacherProfiles.findOne({
    where: { user: { id: teacherUser.id } },
  });

  if (!teacher) {
    teacher = await teacherProfiles.save(
      teacherProfiles.create({
        user: teacherUser,
        slug: 'elena-smirnova-demo',
        trialEndsAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
        subscriptionStatus: SubscriptionStatus.TRIAL,
      }),
    );
  }

  const tutor = teacher!;

  async function ensureStudent(user: User) {
    const existing = await studentProfiles.findOne({
      where: { user: { id: user.id } },
    });

    if (existing) return existing;

    return studentProfiles.save(
      studentProfiles.create({
        user,
        timezone: 'Asia/Baku',
      }),
    );
  }

  const anna = await ensureStudent(annaUser);
  const mark = await ensureStudent(markUser);

  const entitlements = dataSource.getRepository(Entitlement);
  for (const [student, mode, remaining] of [
    [anna, AccessMode.LESSONS, 12],
    [mark, AccessMode.DAYS, 3],
  ] as const) {
    const existing = await entitlements.findOne({
      where: {
        student: { id: student.id },
        teacher: { id: tutor.id },
      },
    });

    if (!existing) {
      await entitlements.save(
        entitlements.create({
          student,
          teacher: tutor,
          mode,
          remaining,
          expiresAt: mode === AccessMode.DAYS ? new Date(Date.now() + 3 * 24 * 60 * 60 * 1000) : undefined,
          status: EntitlementStatus.ACTIVE,
          accessSource: AccessSource.TEACHER_MANUAL,
        }),
      );
    }
  }

  const groups = dataSource.getRepository(Group);
  let group = await groups.findOne({
    where: { teacher: { id: tutor.id }, name: 'Group "A2"' },
  });

  if (!group) {
    group = await groups.save(
      groups.create({
        teacher: tutor,
        name: 'Group "A2"',
      }),
    );
  }

  const lessonGroup = group!;
  const groupMembers = dataSource.getRepository(GroupMember);
  for (const student of [anna, mark]) {
    const existing = await groupMembers.findOne({
      where: { group: { id: lessonGroup.id }, student: { id: student.id } },
    });

    if (!existing) {
      await groupMembers.save(groupMembers.create({ group: lessonGroup, student }));
    }
  }

  const conversations = dataSource.getRepository(Conversation);

  async function ensureDirect(student: StudentProfile): Promise<Conversation> {
    const existing = await conversations.findOne({
      where: {
        type: ConversationType.DIRECT,
        teacher: { id: tutor.id },
        student: { id: student.id },
      },
    });

    if (existing) return existing;

    return (await conversations.save(
      conversations.create({
        type: ConversationType.DIRECT,
        teacher: tutor,
        student,
      }),
    )) as Conversation;
  }

  const annaDirect = await ensureDirect(anna);
  const markDirect = await ensureDirect(mark);

  let groupConversation = await conversations.findOne({
    where: { group: { id: lessonGroup.id } },
  });

  if (!groupConversation) {
    groupConversation = (await conversations.save(
      conversations.create({
        type: ConversationType.GROUP,
        teacher: tutor,
        group: lessonGroup,
      }),
    )) as Conversation;
  }

  const classConversation = groupConversation!;

  const messages = dataSource.getRepository(Message);
  const seeds: Array<[Conversation, User, string]> = [
    [annaDirect, annaUser, 'Good evening! Is the lesson at 18:00?'],
    [annaDirect, teacherUser, 'Yes, see you there.'],
    [markDirect, markUser, 'Can we move Tuesday to 19:00?'],
    [classConversation, annaUser, 'Good evening! Ready for the lesson.'],
    [classConversation, teacherUser, 'We will start in a few minutes.'],
  ];

  for (const [conversation, sender, body] of seeds) {
    const existing = await messages.findOne({
      where: { conversation: { id: conversation.id }, body },
    });

    if (!existing) {
      await messages.save(messages.create({ conversation, sender, body }));
    }
  }

  console.log('Demo data ready: teacher, 2 students, 1 group, 3 conversations, messages.');
  await dataSource.destroy();
}

void main().catch(async (error) => {
  console.error(error);
  await dataSource.destroy().catch(() => undefined);
  process.exitCode = 1;
});
