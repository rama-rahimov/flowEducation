import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { validate } from './config/env.validation.js';
import { connectionOptions, shouldSynchronize } from './database/db-options.js';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './auth/auth.module.js';
import { HealthModule } from './health/health.module.js';
import { UsersModule } from './users/users.module.js';
import { ChatModule } from './chat/chat.module.js';
import { CallsModule } from './calls/calls.module.js';
import { MediaModule } from './media/media.module.js';
import { MaterialsModule } from './materials/materials.module.js';
import { StudentModule } from './student/student.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../.env', '.env'],
      validate,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const synchronize = shouldSynchronize(dbEnv(config));
        return {
          ...connectionOptions(dbEnv(config)),
          autoLoadEntities: true,
          synchronize,
          // Without synchronize (Render, production) pending migrations are
          // applied on startup, so a deploy brings the schema up to date.
          migrations: [join(import.meta.dirname, 'database', 'migrations', '*.js')],
          migrationsRun: !synchronize,
          logging: false,
        };
      },
    }),
    DatabaseModule,
    HealthModule,
    UsersModule,
    AuthModule,
    ChatModule,
    CallsModule,
    MediaModule,
    MaterialsModule,
    StudentModule,
  ],
})
export class AppModule {}

function dbEnv(config: ConfigService): Record<string, string | undefined> {
  const keys = [
    'DATABASE_URL',
    'DATABASE_SSL',
    'DATABASE_SYNCHRONIZE',
    'DATABASE_HOST',
    'DATABASE_PORT',
    'DATABASE_USER',
    'DATABASE_PASSWORD',
    'DATABASE_NAME',
    'NODE_ENV',
  ];
  return Object.fromEntries(keys.map((k) => [k, config.get(k)?.toString()]));
}
