import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MediaAsset, MediaUsage } from '../database/entities/media.entity';
import { AiImageService } from './ai-image.service';
import { ImageSearchService } from './image-search.service';
import { MediaConfig } from './media.config';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';
import { StorageService } from './storage.service';
import { YoutubeService } from './youtube.service';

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
