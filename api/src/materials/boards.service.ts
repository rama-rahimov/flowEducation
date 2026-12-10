import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { titleKeyOf, Whiteboard } from '../database/entities/content.entity.js';
import { TeacherProfile } from '../database/entities/profile.entity.js';
import { CreateBoardDto, LegacyBoardDto, UpdateBoardDto } from './dto/material.dto.js';
import { cleanCoverUrl, isUniqueViolation, requireTitle } from './material-utils.js';

const EMPTY_TITLE = 'Please enter board name.';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function elementsOf(board: Whiteboard) {
  const elements = board.data?.elements;
  return Array.isArray(elements) ? elements : [];
}

/** Boards belong to one user. They are only ever created by an explicit request. */
@Injectable()
export class BoardsService {
  constructor(
    @InjectRepository(Whiteboard) private readonly boards: Repository<Whiteboard>,
    @InjectRepository(TeacherProfile) private readonly teachers: Repository<TeacherProfile>,
  ) {}

  summary(board: Whiteboard) {
    return {
      id: board.id,
      title: board.title,
      image: board.coverUrl ?? null,
      coverUrl: board.coverUrl ?? null,
      elementCount: elementsOf(board).length,
      createdAt: board.createdAt,
      updatedAt: board.updatedAt,
    };
  }

  private async owned(ownerId: string, id: string) {
    const board = UUID_PATTERN.test(id) ? await this.boards.findOne({ where: { id, ownerId } }) : null;
    if (!board) throw new NotFoundException('Board not found');
    return board;
  }

  private async assertTitleFree(ownerId: string, title: string, exceptId?: string) {
    const clash = await this.boards.findOne({
      where: { ownerId, titleKey: titleKeyOf(title), ...(exceptId ? { id: Not(exceptId) } : {}) },
      select: { id: true },
    });
    if (clash) throw new ConflictException('A board with this name already exists.');
  }

  private async save(board: Whiteboard) {
    try {
      return await this.boards.save(board);
    } catch (error) {
      if (isUniqueViolation(error, 'UQ_whiteboards_owner_title')) {
        throw new ConflictException('A board with this name already exists.');
      }
      throw error;
    }
  }

  async list(ownerId: string) {
    const items = await this.boards.find({ where: { ownerId }, order: { createdAt: 'ASC' } });
    return items.map((item) => this.summary(item));
  }

  async get(ownerId: string, id: string) {
    const board = await this.owned(ownerId, id);
    return { ...this.summary(board), elements: elementsOf(board) };
  }

  async create(ownerId: string, dto: CreateBoardDto) {
    const title = requireTitle(dto.title, EMPTY_TITLE);
    await this.assertTitleFree(ownerId, title);
    const profile = await this.teachers.findOne({ where: { user: { id: ownerId } }, select: { id: true } });
    const board = this.boards.create({
      ownerId,
      teacher: profile ? ({ id: profile.id } as TeacherProfile) : null,
      title,
      titleKey: titleKeyOf(title),
      coverUrl: cleanCoverUrl(dto.coverUrl),
      data: { elements: [] },
    });
    return this.summary((await this.save(board))!);
  }

  async update(ownerId: string, id: string, dto: UpdateBoardDto) {
    const board = await this.owned(ownerId, id);
    if (dto.title !== undefined) {
      const title = requireTitle(dto.title, EMPTY_TITLE);
      await this.assertTitleFree(ownerId, title, board.id);
      board.title = title;
      board.titleKey = titleKeyOf(title);
    }
    if (dto.coverUrl !== undefined) board.coverUrl = cleanCoverUrl(dto.coverUrl);
    if (dto.elements !== undefined) board.data = { ...(board.data ?? {}), elements: dto.elements };
    const saved = (await this.save(board))!;
    return { ...this.summary(saved), elements: elementsOf(saved) };
  }

  async remove(ownerId: string, id: string) {
    const board = await this.owned(ownerId, id);
    await this.boards.delete({ id: board.id });
    return { id: board.id, deleted: true };
  }

  /** One-time move of boards that used to live in the browser. Idempotent per owner and legacy id. */
  async importLegacy(ownerId: string, items: LegacyBoardDto[]) {
    const result: { legacyId: string; id: string; title: string }[] = [];
    for (const item of items) {
      const existing = await this.boards.findOne({ where: { ownerId, legacyId: item.legacyId } });
      if (existing) {
        result.push({ legacyId: item.legacyId, id: existing.id, title: existing.title });
        continue;
      }
      const wanted = String(item.title ?? '').trim().replace(/\s+/g, ' ').slice(0, 190) || 'Board';
      let title = wanted;
      for (let n = 2; n < 100; n += 1) {
        const clash = await this.boards.findOne({ where: { ownerId, titleKey: titleKeyOf(title) }, select: { id: true } });
        if (!clash) break;
        title = `${wanted} (${n})`;
      }
      let coverUrl: string | null = null;
      try {
        coverUrl = cleanCoverUrl(item.coverUrl);
      } catch {
        coverUrl = null;
      }
      const board = this.boards.create({
        ownerId,
        title,
        titleKey: titleKeyOf(title),
        coverUrl,
        data: { elements: Array.isArray(item.elements) ? item.elements : [] },
        legacyId: item.legacyId,
      });
      const saved = (await this.save(board))!;
      result.push({ legacyId: item.legacyId, id: saved.id, title });
    }
    return { items: result };
  }
}
