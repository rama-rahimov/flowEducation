// Создаёт ученика сразу активным, с паролем, как будто его пригласил учитель:
// пользователь + профиль студента + связь с учителем (entitlement).
// Нужен, пока письма с приглашением не отправляются.
// Запуск: npm run student:create --workspace api -- --teacher <email> --email <email> --name <имя> --password <пароль>
// Повторный запуск для того же email не создаёт дубль: он задаёт пароль,
// активирует аккаунт и добавляет связь с учителем, если её не было.
import { parseArgs } from 'node:util';
import * as bcrypt from 'bcryptjs';
import dataSource from './data-source.js';
import {
  AccessSource,
  Entitlement,
  EntitlementStatus,
} from './entities/access.entity.js';
import { AccessMode } from './entities/billing.entity.js';
import { StudentProfile, TeacherProfile } from './entities/profile.entity.js';
import { User, UserRole, UserStatus } from './entities/user.entity.js';

const { values } = parseArgs({
  options: {
    teacher: { type: 'string' },
    email: { type: 'string' },
    name: { type: 'string' },
    password: { type: 'string' },
  },
});

const teacherEmail = values.teacher?.trim().toLowerCase();
const email = values.email?.trim().toLowerCase();
const name = values.name?.trim();
const password = values.password ?? process.env.STUDENT_PASSWORD;

if (!teacherEmail || !email || !name || !password) {
  console.error('Нужны --teacher, --email, --name и --password (или STUDENT_PASSWORD).');
  process.exit(1);
}
if (password.length < 8) {
  console.error('Пароль должен быть не короче 8 символов.');
  process.exit(1);
}

await dataSource.initialize();
try {
  const summary = await dataSource.transaction(async (manager) => {
    const teacher = await manager.findOne(TeacherProfile, {
      where: { user: { email: teacherEmail } },
      relations: { user: true },
    });
    if (!teacher) throw new Error(`Учитель ${teacherEmail} не найден.`);

    const passwordHash = await bcrypt.hash(password, 10);
    const now = new Date();
    let user = await manager.findOne(User, { where: { email } });
    let action: string;

    if (user) {
      if (user.role !== UserRole.STUDENT) {
        throw new Error(`${email} уже зарегистрирован, но не как ученик.`);
      }
      user.passwordHash = passwordHash;
      user.status = UserStatus.ACTIVE;
      user.activatedAt ??= now;
      user = await manager.save(user);
      action = 'уже был, пароль задан, аккаунт активен';
    } else {
      user = await manager.save(
        manager.create(User, {
          email,
          passwordHash,
          status: UserStatus.ACTIVE,
          activatedAt: now,
          role: UserRole.STUDENT,
          displayName: name,
          timezone: teacher.user.timezone,
        }),
      );
      action = 'создан';
    }

    let student = await manager.findOne(StudentProfile, { where: { user: { id: user.id } } });
    student ??= await manager.save(
      manager.create(StudentProfile, { user, timezone: user.timezone }),
    );

    const linked = await manager.exists(Entitlement, {
      where: { teacher: { id: teacher.id }, student: { id: student.id } },
    });
    if (!linked) {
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
    }
    return `Ученик ${email} ${action}; связь с учителем ${teacherEmail} ${linked ? 'уже была' : 'добавлена'}.`;
  });
  console.log(summary);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await dataSource.destroy();
}
