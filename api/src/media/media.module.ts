import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MediaAsset, MediaUsage } from '../database/entities/media.entity.js';
import { AiImageService } from './ai-image.service.js';
import { ImageSearchService } from './image-search.service.js';
import { MediaConfig } from './media.config.js';
import { MediaController } from './media.controller.js';
import { MediaService } from './media.service.js';
import { StorageService } from './storage.service.js';
import { YoutubeService } from './youtube.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([MediaAsset, MediaUsage]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
      }),
    }),
  ],
  controllers: [MediaController],
  providers: [MediaConfig, StorageService, MediaService, ImageSearchService, AiImageService, YoutubeService],
  exports: [MediaService],
})
export class MediaModule {}
