import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Material, MaterialScope, Whiteboard } from '../database/entities/content.entity.js';
import { ClassMaterial } from '../database/entities/student.entity.js';
import { UserRole } from '../database/entities/user.entity.js';
import { StudentAccessService } from './student-access.service.js';

const KIND_LABELS: Record<string, string> = {
  lesson: 'Lesson',
  text: 'Text',
  link: 'Link',
  file: 'File',
  embed: 'Embed',
};

export function materialCard(material: Material) {
  const sections = Array.isArray(material.content?.sections) ? (material.content.sections as unknown[]) : [];
  const exercises = sections.reduce<number>((sum, section) => {
    const list = (section as { exercises?: unknown[] })?.exercises;
    return sum + (Array.isArray(list) ? list.length : 0);
  }, 0);
  return {
    id: material.id,
    title: material.title,
    kind: material.kind,
    type: KIND_LABELS[material.kind] ?? 'Material',
    description: material.description ?? '',
    image: material.coverUrl ?? null,
    level: material.level ?? null,
    sectionCount: sections.length,
    exerciseCount: exercises,
    source: material.scope === MaterialScope.CATALOG ? 'catalog' : 'own',
    sourceId: material.sourceId ?? null,
  };
}

@Injectable()
export class ClassMaterialsService {
  constructor(
    @InjectRepository(ClassMaterial) private readonly links: Repository<ClassMaterial>,
    @InjectRepository(Material) private readonly materials: Repository<Material>,
    @InjectRepository(Whiteboard) private readonly boards: Repository<Whiteboard>,
    private readonly access: StudentAccessService,
  ) {}

  async list(actor: { id: string; role: UserRole }, groupId: string) {
    if (actor.role === UserRole.TEACHER) await this.access.teacherGroup(actor.id, groupId);
    else if (actor.role === UserRole.STUDENT) await this.access.studentGroup(actor.id, groupId);
    else await this.access.teacherGroup(actor.id, groupId);
    return this.itemsFor([groupId], actor.role !== UserRole.STUDENT);
  }

  /** Materials (and, for teachers, boards) of the given classes, in the teacher's order. */
  async itemsFor(groupIds: string[], withBoards: boolean) {
    if (!groupIds.length) return [];
    const links = await this.links.find({
      where: { groupId: In(groupIds) },
      relations: { material: true, board: true },
      order: { position: 'ASC', createdAt: 'ASC' },
    });
    const items: Array<Record<string, unknown>> = [];
    for (const link of links) {
      if (link.material) {
        items.push({ ...materialCard(link.material), classId: link.groupId, addedAt: link.createdAt });
      } else if (link.board && withBoards) {
        items.push({
          id: link.board.id,
          title: link.board.title,
          kind: 'board',
          type: 'Board',
          image: link.board.coverUrl ?? null,
          source: 'board',
          classId: link.groupId,
          addedAt: link.createdAt,
        });
      }
    }
    return items;
  }

  /** Replaces the selection of a class. Only the class teacher, only their own items. */
  async replace(teacherUserId: string, groupId: string, input: Array<{ materialId?: string; boardId?: string }>) {
    await this.access.teacherGroup(teacherUserId, groupId);
    const materialIds = [...new Set(input.map((item) => item.materialId).filter((id): id is string => Boolean(id)))];
    const boardIds = [...new Set(input.map((item) => item.boardId).filter((id): id is string => Boolean(id)))];

    const [ownMaterials, ownBoards] = await Promise.all([
      materialIds.length
        ? this.materials.find({ where: { id: In(materialIds), ownerId: teacherUserId, scope: MaterialScope.PERSONAL } })
        : Promise.resolve([]),
      boardIds.length ? this.boards.find({ where: { id: In(boardIds), ownerId: teacherUserId } }) : Promise.resolve([]),
    ]);
    const okMaterials = new Set(ownMaterials.map((item) => item.id));
    const okBoards = new Set(ownBoards.map((item) => item.id));
    if (okMaterials.size !== materialIds.length || okBoards.size !== boardIds.length) {
      throw new BadRequestException('Some materials are not available');
    }

    await this.links.manager.transaction(async (manager) => {
      await manager.delete(ClassMaterial, { groupId });
      let position = 0;
      const seen = new Set<string>();
      for (const item of input) {
        const key = item.materialId ? `m:${item.materialId}` : item.boardId ? `b:${item.boardId}` : '';
        if (!key || seen.has(key)) continue;
        seen.add(key);
        await manager.save(
          manager.create(ClassMaterial, {
            groupId,
            materialId: item.materialId ?? null,
            boardId: item.materialId ? null : item.boardId ?? null,
            position: position++,
          }),
        );
      }
    });
    return this.itemsFor([groupId], true);
  }
}
