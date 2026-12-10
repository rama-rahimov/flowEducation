import type { DataSourceOptions } from 'typeorm';

type Env = Record<string, string | undefined>;

/**
 * Параметры подключения к PostgreSQL.
 * Если задан DATABASE_URL (например, External URL базы на Render), используется он
 * и SSL включается автоматически (отключить: DATABASE_SSL=false).
 * Иначе — DATABASE_HOST/PORT/USER/PASSWORD/NAME (локальный docker).
 */
export function connectionOptions(env: Env = process.env): DataSourceOptions {
  const url = env.DATABASE_URL?.trim();
  const sslFlag = env.DATABASE_SSL?.trim().toLowerCase();
  const ssl = sslFlag ? sslFlag === 'true' : Boolean(url);

  const base = url
    ? { url }
    : {
        host: env.DATABASE_HOST ?? 'localhost',
        port: Number(env.DATABASE_PORT ?? 5433),
        username: env.DATABASE_USER ?? 'flowedu',
        password: env.DATABASE_PASSWORD ?? 'flowedu',
        database: env.DATABASE_NAME ?? 'flowedu',
      };

  return {
    type: 'postgres',
    ...base,
    ssl: ssl ? { rejectUnauthorized: false } : false,
  } as DataSourceOptions;
}

/**
 * synchronize включается только для локальной БД вне production.
 * Для удалённой БД (DATABASE_URL) схема меняется миграциями.
 * Явно переопределяется через DATABASE_SYNCHRONIZE=true|false.
 */
export function shouldSynchronize(env: Env = process.env): boolean {
  const flag = env.DATABASE_SYNCHRONIZE?.trim().toLowerCase();
  if (flag) return flag === 'true';
  return env.NODE_ENV !== 'production' && !env.DATABASE_URL?.trim();
}
