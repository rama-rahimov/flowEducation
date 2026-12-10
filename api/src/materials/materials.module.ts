import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Material, Whiteboard } from '../database/entities/content.entity.js';
import { TeacherProfile } from '../database/entities/profile.entity.js';
import { MediaModule } from '../media/media.module.js';
import { BoardsService } from './boards.service.js';
import { AdminMaterialsController, BoardsController, MaterialsController } from './materials.controller.js';
import { MaterialsService } from './materials.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Material, Whiteboard, TeacherProfile]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
      }),
    }),
    MediaModule,
  ],
  controllers: [MaterialsController, AdminMaterialsController, BoardsController],
  providers: [MaterialsService, BoardsService],
})
export class MaterialsModule {}
