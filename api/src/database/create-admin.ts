// Создаёт администратора (role = 3) сразу активным, с паролем.
// Через сайт админа завести нельзя, поэтому только этим скриптом.
// Запуск: npm run admin:create --workspace api -- --email <email> --name <имя> --password <пароль>
// БД берётся из .env (DATABASE_URL или DATABASE_HOST/...).
// Повторный запуск для того же email не создаёт дубль: он задаёт новый пароль
// и имя и активирует аккаунт. Email другой роли не трогается.
import { parseArgs } from 'node:util';
import * as bcrypt from 'bcryptjs';
import dataSource from './data-source.js';
import { User, UserRole, UserStatus } from './entities/user.entity.js';

const { values } = parseArgs({
  options: {
    email: { type: 'string' },
    name: { type: 'string' },
    password: { type: 'string' },
  },
});

const email = values.email?.trim().toLowerCase();
const name = values.name?.trim();
const password = values.password ?? process.env.ADMIN_PASSWORD;

if (!email || !name || !password) {
  console.error('Нужны --email, --name и --password (или ADMIN_PASSWORD).');
  process.exit(1);
}
if (password.length < 8) {
  console.error('Пароль должен быть не короче 8 символов.');
  process.exit(1);
}

await dataSource.initialize();
try {
  const passwordHash = await bcrypt.hash(password, 10);
  const now = new Date();
  const repo = dataSource.getRepository(User);
  const existing = await repo.findOne({ where: { email } });

  if (existing) {
    if (existing.role !== UserRole.ADMIN) {
      throw new Error(`${email} уже зарегистрирован, но не как администратор.`);
    }
    existing.passwordHash = passwordHash;
    existing.displayName = name;
    existing.status = UserStatus.ACTIVE;
    existing.activatedAt ??= now;
    await repo.save(existing);
    console.log(`Администратор ${email} уже был: пароль и имя обновлены, аккаунт активен.`);
  } else {
    await repo.save(
      repo.create({
        email,
        passwordHash,
        status: UserStatus.ACTIVE,
        activatedAt: now,
        role: UserRole.ADMIN,
        displayName: name,
      }),
    );
    console.log(`Администратор ${email} создан.`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await dataSource.destroy();
}
