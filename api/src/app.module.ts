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
      useFactory: (config: ConfigService) => ({
        ...connectionOptions(dbEnv(config)),
        autoLoadEntities: true,
        synchronize: shouldSynchronize(dbEnv(config)),
        logging: false,
      }),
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
