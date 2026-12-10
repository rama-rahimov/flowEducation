// DataSource для TypeORM CLI (миграции). Запуск: npm run migration:* --workspace api
import 'reflect-metadata';
import { join } from 'node:path';
import { config as loadEnv } from 'dotenv';
import { DataSource } from 'typeorm';
import { connectionOptions } from './db-options.js';

loadEnv({ path: join(import.meta.dirname, '..', '..', '..', '.env') });
loadEnv();

const dataSource = new DataSource({
  ...connectionOptions(),
  entities: [join(import.meta.dirname, 'entities', '*.entity.js')],
  migrations: [join(import.meta.dirname, 'migrations', '*.js')],
  synchronize: false,
});

export default dataSource;
