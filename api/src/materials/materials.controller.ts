import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard, RequestWithUser } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { UserRole } from '../database/entities/user.entity.js';
import { BoardsService } from './boards.service.js';
import {
  CopyCatalogMaterialDto,
  CreateBoardDto,
  CreateMaterialDto,
  ImportBoardsDto,
  ImportMaterialsDto,
  UpdateBoardDto,
  UpdateMaterialDto,
} from './dto/material.dto.js';
import { Actor, MaterialsService } from './materials.service.js';

function actorOf(request: RequestWithUser): Actor {
  return { id: request.user!.sub, role: request.user!.role };
}

/** A teacher's own materials, and the shared catalog as teachers see it. */
@Controller('materials')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.TEACHER, UserRole.ADMIN)
export class MaterialsController {
  constructor(private readonly materials: MaterialsService) {}

  @Get()
  list(@Req() request: RequestWithUser) {
    return this.materials.listMine(actorOf(request));
  }

  @Post()
  create(@Req() request: RequestWithUser, @Body() dto: CreateMaterialDto) {
    return this.materials.create(actorOf(request), dto);
  }

  @Post('import')
  importLegacy(@Req() request: RequestWithUser, @Body() dto: ImportMaterialsDto) {
    return this.materials.importLegacy(actorOf(request), dto.items);
  }

  @Get('catalog')
  async catalog(@Req() request: RequestWithUser) {
    const [items, copied] = await Promise.all([
      this.materials.listCatalog(),
      this.materials.copiedSourceIds(actorOf(request)),
    ]);
    return items.map((item) => ({ ...item, added: copied.includes(item.id) }));
  }

  @Post('catalog/:id/copy')
  copy(@Req() request: RequestWithUser, @Param('id') id: string, @Body() dto: CopyCatalogMaterialDto) {
    return this.materials.copyFromCatalog(actorOf(request), id, dto.title);
  }

  @Get(':id')
  get(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.materials.get(actorOf(request), id);
  }

  @Patch(':id')
  update(@Req() request: RequestWithUser, @Param('id') id: string, @Body() dto: UpdateMaterialDto) {
    return this.materials.update(actorOf(request), id, dto);
  }

  @Post(':id/publish')
  publish(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.materials.publish(actorOf(request), id);
  }

  @Delete(':id')
  remove(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.materials.remove(actorOf(request), id);
  }
}

/** Admin Panel: catalog materials. Every route is admin-only on the server. */
@Controller('admin/materials')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminMaterialsController {
  constructor(private readonly materials: MaterialsService) {}

  @Get()
  list() {
    return this.materials.adminList();
  }

  @Post()
  create(@Req() request: RequestWithUser, @Body() dto: CreateMaterialDto) {
    return this.materials.adminCreate(actorOf(request), dto);
  }

  @Get(':id')
  get(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.materials.get(actorOf(request), id);
  }

  @Patch(':id')
  update(@Req() request: RequestWithUser, @Param('id') id: string, @Body() dto: UpdateMaterialDto) {
    return this.materials.update(actorOf(request), id, dto);
  }

  @Post(':id/publish')
  publish(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.materials.publish(actorOf(request), id);
  }

  @Post(':id/unpublish')
  unpublish(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.materials.adminUnpublish(actorOf(request), id);
  }

  @Delete(':id')
  remove(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.materials.remove(actorOf(request), id);
  }
}

@Controller('boards')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.TEACHER, UserRole.ADMIN)
export class BoardsController {
  constructor(private readonly boards: BoardsService) {}

  @Get()
  list(@Req() request: RequestWithUser) {
    return this.boards.list(request.user!.sub);
  }

  @Post()
  create(@Req() request: RequestWithUser, @Body() dto: CreateBoardDto) {
    return this.boards.create(request.user!.sub, dto);
  }

  @Post('import')
  importLegacy(@Req() request: RequestWithUser, @Body() dto: ImportBoardsDto) {
    return this.boards.importLegacy(request.user!.sub, dto.items);
  }

  @Get(':id')
  get(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.boards.get(request.user!.sub, id);
  }

  @Patch(':id')
  update(@Req() request: RequestWithUser, @Param('id') id: string, @Body() dto: UpdateBoardDto) {
    return this.boards.update(request.user!.sub, id, dto);
  }

  @Delete(':id')
  remove(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.boards.remove(request.user!.sub, id);
  }
}
