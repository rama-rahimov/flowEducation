import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  PayloadTooLargeException,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { extname } from 'node:path';
import type { Response } from 'express';
import { JwtAuthGuard, RequestWithUser } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { MediaSource, MediaType } from '../database/entities/media.entity.js';
import { UserRole } from '../database/entities/user.entity.js';
import { AiImageService } from './ai-image.service.js';
import {
  CreateYoutubeDto,
  GenerateImageDto,
  ImportSearchImageDto,
  SyncUsageDto,
  UpdateMediaDto,
  YoutubeResolveDto,
} from './dto/media.dto.js';
import { ImageSearchService } from './image-search.service.js';
import { MediaService, UPLOAD_TMP_DIR } from './media.service.js';
import { YoutubeService } from './youtube.service.js';

// multer ships with @nestjs/platform-express.
const multer: any = createRequire(import.meta.url)('multer');

interface UploadedTempFile {
  path: string;
  size: number;
  originalname: string;
}

@Controller('media')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.TEACHER, UserRole.ADMIN)
export class MediaController {
  constructor(
    private readonly media: MediaService,
    private readonly search: ImageSearchService,
    private readonly ai: AiImageService,
    private readonly youtube: YoutubeService,
  ) {}

  @Get('config')
  config() {
    return this.media.publicConfig({ providers: this.search.providers() }, this.ai.enabled);
  }

  @Get()
  list(
    @Req() request: RequestWithUser,
    @Query('type') type?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
  ) {
    return this.media.list(request.user!.sub, { type, q, page: Number(page) || 1 });
  }

  /** Multipart upload: field "file", plus optional "title" and "saveToLibrary". ?type=image|video */
  @Post('upload')
  async upload(@Req() request: RequestWithUser, @Res({ passthrough: true }) response: Response, @Query('type') typeParam?: string) {
    const type = typeParam === MediaType.VIDEO ? MediaType.VIDEO : typeParam === MediaType.IMAGE ? MediaType.IMAGE : null;
    if (!type) throw new BadRequestException('Specify ?type=image or ?type=video.');
    const maxBytes = this.media.maxBytesFor(type);

    const file = await new Promise<UploadedTempFile | undefined>((resolve, reject) => {
      const handler = multer({
        storage: multer.diskStorage({
          destination: UPLOAD_TMP_DIR,
          filename: (_req: unknown, _file: unknown, cb: (error: Error | null, name: string) => void) => cb(null, `${randomUUID()}.upload`),
        }),
        limits: { fileSize: maxBytes, files: 1, fields: 10, fieldSize: 4096 },
      }).single('file');
      handler(request, response, (error: any) => {
        if (!error) return resolve((request as any).file);
        if (error.code === 'LIMIT_FILE_SIZE') {
          return reject(new PayloadTooLargeException(`The file is too large. Maximum: ${Math.round(maxBytes / 1024 / 1024)} MB.`));
        }
        return reject(new BadRequestException(error.message ?? 'Upload failed'));
      });
    });
    if (!file) throw new BadRequestException('Choose a file to upload.');

    const body = (request as any).body ?? {};
    const fallbackTitle = String(file.originalname ?? '').replace(extname(String(file.originalname ?? '')), '');
    return this.media.ingestFile(
      request.user!.sub,
      file.path,
      type,
      { source: MediaSource.UPLOAD, title: body.title || fallbackTitle },
      body.saveToLibrary === 'true' || body.saveToLibrary === '1',
    );
  }

  @Get('search/images')
  searchImages(@Query('q') q: string, @Query('provider') provider?: string, @Query('page') page?: string) {
    return this.search.search(q, provider, Number(page) || 1);
  }

  /** Copies a chosen search result into storage, keeping its author and license. */
  @Post('search/import')
  async importImage(@Req() request: RequestWithUser, @Body() dto: ImportSearchImageDto) {
    const item = await this.search.resolveForImport(dto.provider, dto.externalId);
    let data: Buffer;
    try {
      data = await this.media.downloadImage(item.downloadUrl);
    } catch (error) {
      if (!item.fallbackUrl) throw error;
      data = await this.media.downloadImage(item.fallbackUrl);
    }
    return this.media.ingestBuffer(
      request.user!.sub,
      data,
      MediaType.IMAGE,
      {
        source: MediaSource.SEARCH,
        title: dto.title || item.title,
        provider: item.provider,
        externalId: item.externalId,
        sourceUrl: item.sourceUrl,
        author: item.author,
        authorUrl: item.authorUrl,
        license: item.license,
        licenseUrl: item.licenseUrl,
        attribution: item.attribution,
        width: item.width,
        height: item.height,
      },
      Boolean(dto.saveToLibrary),
    );
  }

  /** Generates images and stores them as candidates (not in the library until the teacher saves one). */
  @Post('ai/generate')
  async generate(@Req() request: RequestWithUser, @Body() dto: GenerateImageDto) {
    const userId = request.user!.sub;
    const images = await this.ai.generate(userId, dto.prompt, dto.count ?? 1, dto.size ?? '1024x1024');
    const title = dto.prompt.trim().slice(0, 80);
    const items = [];
    for (const image of images) {
      items.push(
        await this.media.ingestBuffer(
          userId,
          image.data,
          MediaType.IMAGE,
          {
            source: MediaSource.AI,
            title,
            provider: 'openai',
            prompt: dto.prompt,
            attribution: 'AI-generated image',
            license: 'AI-generated',
          },
          false,
        ),
      );
    }
    return { items };
  }

  @Post('youtube/resolve')
  resolveYoutube(@Body() dto: YoutubeResolveDto) {
    return this.youtube.resolve(dto.url);
  }

  @Post('youtube')
  async addYoutube(@Req() request: RequestWithUser, @Body() dto: CreateYoutubeDto) {
    const info = await this.youtube.resolve(dto.url);
    return this.media.createYoutube(request.user!.sub, info, dto.title, Boolean(dto.saveToLibrary));
  }

  /** Tells the server which media one material uses, so used files are never deleted. */
  @Put('usage/:materialId')
  syncUsage(@Req() request: RequestWithUser, @Param('materialId') materialId: string, @Body() dto: SyncUsageDto) {
    return this.media.syncUsage(request.user!.sub, materialId, dto.mediaIds);
  }

  @Delete('usage/:materialId')
  releaseMaterial(@Req() request: RequestWithUser, @Param('materialId') materialId: string) {
    return this.media.releaseMaterial(request.user!.sub, materialId);
  }

  /** The file itself. Any signed-in user (students too) can view media used in lessons. */
  @Get(':id/file')
  @Roles()
  async file(@Param('id', ParseUUIDPipe) id: string, @Req() request: RequestWithUser, @Res() response: Response) {
    await this.media.serveFile(id, request, response);
  }

  @Get(':id')
  async get(@Req() request: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.media.dto(await this.media.getOwned(request.user!.sub, id));
  }

  @Patch(':id')
  update(@Req() request: RequestWithUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateMediaDto) {
    return this.media.update(request.user!.sub, id, dto);
  }

  /** Removes from the Media Library only; materials using it keep working. */
  @Delete(':id/library')
  removeFromLibrary(@Req() request: RequestWithUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.media.removeFromLibrary(request.user!.sub, id);
  }
}
