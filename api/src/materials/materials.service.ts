import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import {
  Material,
  MaterialKind,
  MaterialScope,
  MaterialStatus,
  titleKeyOf,
} from '../database/entities/content.entity.js';
import { TeacherProfile } from '../database/entities/profile.entity.js';
import { UserRole } from '../database/entities/user.entity.js';
import { MediaService } from '../media/media.service.js';
import { CreateMaterialDto, LegacyMaterialDto, UpdateMaterialDto } from './dto/material.dto.js';
import { cleanCoverUrl, collectMediaIds, isUniqueViolation, requireTitle } from './material-utils.js';

export interface Actor {
  id: string;
  role: UserRole;
}

const EMPTY_TITLE = 'Please enter material name.';
const KIND_LABELS: Record<string, string> = {
  lesson: 'Lesson',
  text: 'Text',
  link: 'Link',
  file: 'File',
  embed: 'Embed',
};
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sectionsOf(content: Record<string, unknown> | null | undefined) {
  const sections = content?.sections;
  return Array.isArray(sections) ? sections : [];
}

@Injectable()
export class MaterialsService {
  constructor(
    @InjectRepository(Material) private readonly materials: Repository<Material>,
    @InjectRepository(TeacherProfile) private readonly teachers: Repository<TeacherProfile>,
    private readonly media: MediaService,
  ) {}

  // ---------------------------------------------------------------- DTOs

  summary(material: Material) {
    const isCatalog = material.scope === MaterialScope.CATALOG;
    const base = {
      id: material.id,
      title: material.title,
      kind: material.kind,
      type: KIND_LABELS[material.kind] ?? 'Material',
      scope: material.scope,
      status: material.status,
      unpublishedChanges: material.unpublishedChanges,
      description: material.description ?? '',
      image: material.coverUrl ?? null,
      coverUrl: material.coverUrl ?? null,
      level: material.level ?? null,
      price: material.price ?? null,
      sectionCount: sectionsOf(material.content).length,
      // Homework sections, for Assign Homework from the class page.
      homeworkCount: sectionsOf(material.content).filter((section) => (section as { kind?: unknown })?.kind === 'homework').length,
      sourceId: material.sourceId ?? null,
      publishedAt: material.publishedAt ?? null,
      createdAt: material.createdAt,
      updatedAt: material.updatedAt,
      source: isCatalog ? 'catalog' : 'own',
    };
    if (material.kind === MaterialKind.LESSON) return base;
    return {
      ...base,
      content: material.kind === MaterialKind.LINK ? material.url ?? '' : material.body ?? '',
      fileName: (material.content?.fileName as string | undefined) ?? undefined,
    };
  }

  full(material: Material) {
    return { ...this.summary(material), sections: sectionsOf(material.content) };
  }

  /** What teachers see of a published catalog material: the version frozen at publish time. */
  catalogView(material: Material, withSections = false) {
    const snap = (material.publishedContent ?? {}) as Record<string, unknown>;
    const sections = Array.isArray(snap.sections) ? snap.sections : [];
    return {
      id: material.id,
      title: (snap.title as string) ?? material.title,
      description: (snap.description as string) ?? '',
      image: (snap.coverUrl as string) ?? null,
      coverUrl: (snap.coverUrl as string) ?? null,
      level: (snap.level as string) ?? null,
      kind: 'lesson',
      type: 'Lesson',
      scope: MaterialScope.CATALOG,
      source: 'catalog',
      status: MaterialStatus.PUBLISHED,
      sectionCount: sections.length,
      publishedAt: material.publishedAt,
      ...(withSections ? { sections } : {}),
    };
  }

  // ---------------------------------------------------------------- helpers

  private async teacherProfileId(userId: string) {
    const profile = await this.teachers.findOne({ where: { user: { id: userId } }, select: { id: true } });
    return profile ? { id: profile.id } as TeacherProfile : null;
  }

  private async load(id: string) {
    if (!UUID_PATTERN.test(id)) return null;
    return this.materials.findOne({ where: { id } });
  }

  /** The material if the actor may edit it. Others get 404, so ids of other people's materials are not revealed. */
  private async editable(actor: Actor, id: string) {
    const material = await this.load(id);
    if (!material) throw new NotFoundException('Material not found');
    if (material.scope === MaterialScope.PERSONAL && material.ownerId === actor.id) return material;
    if (material.scope === MaterialScope.CATALOG && actor.role === UserRole.ADMIN) return material;
    if (material.scope === MaterialScope.CATALOG) throw new ForbiddenException('Only administrators can change catalog materials.');
    throw new NotFoundException('Material not found');
  }

  private async assertPersonalTitleFree(ownerId: string, title: string, exceptId?: string) {
    const clash = await this.materials.findOne({
      where: {
        ownerId,
        scope: MaterialScope.PERSONAL,
        titleKey: titleKeyOf(title),
        ...(exceptId ? { id: Not(exceptId) } : {}),
      },
      select: { id: true },
    });
    if (clash) throw new ConflictException(`You already have a material named “${title}”. Choose another name.`);
  }

  private async assertCatalogTitleFree(title: string, exceptId?: string) {
    const key = titleKeyOf(title);
    const clash = await this.materials
      .createQueryBuilder('m')
      .select('m.id')
      .where('m.scope = :scope', { scope: MaterialScope.CATALOG })
      .andWhere('(m."titleKey" = :key OR m."publishedTitleKey" = :key)', { key })
      .andWhere(exceptId ? 'm.id <> :exceptId' : '1=1', { exceptId })
      .getOne();
    if (clash) throw new ConflictException(`The catalog already has a material named “${title}”. Choose another name.`);
  }

  private titleConflict(material: Material, error: unknown): never {
    if (isUniqueViolation(error, 'UQ_materials_catalog_published_title')) {
      throw new ConflictException(`The catalog already has a material named “${material.title}”. Choose another name.`);
    }
    if (isUniqueViolation(error, 'UQ_materials_personal_owner_title')) {
      throw new ConflictException(`You already have a material named “${material.title}”. Choose another name.`);
    }
    throw error;
  }

  private async save(material: Material) {
    try {
      return await this.materials.save(material);
    } catch (error) {
      this.titleConflict(material, error);
    }
  }

  private async syncMedia(material: Material, extraOwnerIds: string[] = []) {
    const ids = collectMediaIds(material.content, material.coverUrl);
    await this.media.syncDbMaterialUsage(material.id, ids, [material.ownerId ?? '', ...extraOwnerIds]);
  }

  private applyFields(material: Material, dto: CreateMaterialDto) {
    if (dto.description !== undefined) material.description = dto.description.trim() || null;
    if (dto.coverUrl !== undefined) material.coverUrl = cleanCoverUrl(dto.coverUrl);
    if (dto.level !== undefined) material.level = dto.level.trim() || null;
    if (dto.price !== undefined) material.price = dto.price.trim() || null;
    if (material.kind === MaterialKind.LESSON && dto.sections !== undefined) {
      material.content = { ...(material.content ?? {}), sections: dto.sections };
    }
    if (material.kind === MaterialKind.LINK && dto.body !== undefined) material.url = dto.body.trim();
    if ((material.kind === MaterialKind.TEXT || material.kind === MaterialKind.FILE) && dto.body !== undefined) {
      material.body = dto.body;
    }
    if (dto.fileName !== undefined) material.content = { ...(material.content ?? {}), fileName: dto.fileName };
  }

  // ---------------------------------------------------------------- teacher: own materials

  async listMine(actor: Actor) {
    const items = await this.materials.find({
      where: { ownerId: actor.id, scope: MaterialScope.PERSONAL },
      order: { createdAt: 'ASC' },
    });
    return items.map((item) => this.summary(item));
  }

  async create(actor: Actor, dto: CreateMaterialDto) {
    const title = requireTitle(dto.title, EMPTY_TITLE);
    const kind = (dto.kind ?? 'lesson') as MaterialKind;
    if (kind === MaterialKind.LINK && !dto.body?.trim()) throw new BadRequestException('Enter a link.');
    if (kind === MaterialKind.TEXT && !dto.body?.trim()) throw new BadRequestException('Enter the text of the material.');
    if (kind === MaterialKind.FILE && !dto.body) throw new BadRequestException('Choose a file.');
    await this.assertPersonalTitleFree(actor.id, title);

    const material = this.materials.create({
      ownerId: actor.id,
      teacher: await this.teacherProfileId(actor.id),
      kind,
      scope: MaterialScope.PERSONAL,
      status: MaterialStatus.DRAFT,
      title,
      titleKey: titleKeyOf(title),
      content: kind === MaterialKind.LESSON ? { sections: [] } : {},
      unpublishedChanges: false,
    });
    this.applyFields(material, dto);
    const saved = await this.save(material);
    await this.syncMedia(saved);
    return this.full(saved);
  }

  async get(actor: Actor, id: string) {
    const material = await this.load(id);
    if (!material) throw new NotFoundException('Material not found');
    if (material.scope === MaterialScope.PERSONAL && material.ownerId === actor.id) return this.full(material);
    if (material.scope === MaterialScope.CATALOG) {
      if (actor.role === UserRole.ADMIN) return this.full(material);
      if (material.status === MaterialStatus.PUBLISHED) return this.catalogView(material, true);
    }
    throw new NotFoundException('Material not found');
  }

  async update(actor: Actor, id: string, dto: UpdateMaterialDto) {
    const material = await this.editable(actor, id);
    if (dto.title !== undefined) {
      const title = requireTitle(dto.title, EMPTY_TITLE);
      if (titleKeyOf(title) !== material.titleKey || title !== material.title) {
        if (material.scope === MaterialScope.PERSONAL) await this.assertPersonalTitleFree(actor.id, title, material.id);
        else await this.assertCatalogTitleFree(title, material.id);
      }
      material.title = title;
      material.titleKey = titleKeyOf(title);
    }
    const sectionsChanged = dto.sections !== undefined
      && JSON.stringify(dto.sections) !== JSON.stringify(sectionsOf(material.content));
    this.applyFields(material, dto);
    if (material.status === MaterialStatus.PUBLISHED && (sectionsChanged || this.catalogDetailsChanged(material))) {
      material.unpublishedChanges = true;
    }
    const saved = await this.save(material);
    await this.syncMedia(saved);
    return this.full(saved);
  }

  private catalogDetailsChanged(material: Material) {
    if (material.scope !== MaterialScope.CATALOG || !material.publishedContent) return false;
    const snap = material.publishedContent;
    return snap.title !== material.title
      || (snap.description ?? '') !== (material.description ?? '')
      || (snap.coverUrl ?? null) !== (material.coverUrl ?? null)
      || (snap.level ?? null) !== (material.level ?? null);
  }

  /** Personal: makes the lesson available to the teacher's students. Catalog: publishes it for all teachers. */
  async publish(actor: Actor, id: string) {
    const material = await this.editable(actor, id);
    if (material.scope === MaterialScope.CATALOG) return this.publishCatalog(material);
    material.status = MaterialStatus.PUBLISHED;
    material.unpublishedChanges = false;
    material.publishedAt = new Date();
    return this.full((await this.save(material))!);
  }

  async remove(actor: Actor, id: string) {
    const material = await this.editable(actor, id);
    await this.media.releaseDbMaterial(material.id);
    await this.materials.delete({ id: material.id });
    return { id: material.id, deleted: true };
  }

  /**
   * One-time move of materials that used to live in the browser. Idempotent per
   * owner and legacy id; a name that clashes with an existing material gets a number.
   */
  async importLegacy(actor: Actor, items: LegacyMaterialDto[]) {
    const result: { legacyId: string; id: string; title: string; renamed: boolean }[] = [];
    for (const item of items) {
      const existing = await this.materials.findOne({ where: { ownerId: actor.id, legacyId: item.legacyId } });
      if (existing) {
        result.push({ legacyId: item.legacyId, id: existing.id, title: existing.title, renamed: false });
        continue;
      }
      const wanted = String(item.title ?? '').trim().replace(/\s+/g, ' ').slice(0, 190) || 'Untitled material';
      let title = wanted;
      for (let n = 2; n < 100; n += 1) {
        const clash = await this.materials.findOne({
          where: { ownerId: actor.id, scope: MaterialScope.PERSONAL, titleKey: titleKeyOf(title) },
          select: { id: true },
        });
        if (!clash) break;
        title = `${wanted} (${n})`;
      }
      const kind = (item.kind ?? 'lesson') as MaterialKind;
      const material = this.materials.create({
        ownerId: actor.id,
        teacher: await this.teacherProfileId(actor.id),
        kind,
        scope: MaterialScope.PERSONAL,
        status: item.status === 'published' ? MaterialStatus.PUBLISHED : MaterialStatus.DRAFT,
        publishedAt: item.publishedAt && !Number.isNaN(Date.parse(item.publishedAt)) ? new Date(item.publishedAt) : null,
        title,
        titleKey: titleKeyOf(title),
        content: kind === MaterialKind.LESSON ? { sections: [] } : {},
        unpublishedChanges: false,
        legacyId: item.legacyId,
      });
      this.applyFields(material, { ...item, coverUrl: this.safeLegacyCover(item.coverUrl) });
      const saved = await this.save(material);
      await this.syncMedia(saved!);
      result.push({ legacyId: item.legacyId, id: saved!.id, title, renamed: title !== wanted });
    }
    return { items: result };
  }

  private safeLegacyCover(cover?: string) {
    try {
      return cleanCoverUrl(cover) ?? '';
    } catch {
      return '';
    }
  }

  // ---------------------------------------------------------------- shared catalog

  async listCatalog() {
    const items = await this.materials.find({
      where: { scope: MaterialScope.CATALOG, status: MaterialStatus.PUBLISHED },
      order: { publishedAt: 'DESC' },
    });
    return items.map((item) => this.catalogView(item));
  }

  /** Adds a published catalog material to the teacher's own materials as an independent copy. */
  async copyFromCatalog(actor: Actor, id: string, customTitle?: string) {
    const original = await this.load(id);
    if (!original || original.scope !== MaterialScope.CATALOG || original.status !== MaterialStatus.PUBLISHED) {
      throw new NotFoundException('This catalog material is no longer available.');
    }
    const view = this.catalogView(original, true);
    const title = requireTitle(customTitle ?? view.title, EMPTY_TITLE);
    await this.assertPersonalTitleFree(actor.id, title);
    const material = this.materials.create({
      ownerId: actor.id,
      teacher: await this.teacherProfileId(actor.id),
      kind: MaterialKind.LESSON,
      scope: MaterialScope.PERSONAL,
      status: MaterialStatus.DRAFT,
      title,
      titleKey: titleKeyOf(title),
      description: view.description || null,
      coverUrl: view.coverUrl,
      level: view.level,
      price: 'Free',
      content: { sections: view.sections ?? [] },
      unpublishedChanges: false,
      sourceId: original.id,
    });
    const saved = await this.save(material);
    await this.syncMedia(saved!, [original.ownerId ?? '']);
    return this.full(saved!);
  }

  // ---------------------------------------------------------------- admin: catalog materials

  async adminList() {
    const items = await this.materials.find({
      where: { scope: MaterialScope.CATALOG },
      order: { createdAt: 'DESC' },
    });
    return items.map((item) => this.summary(item));
  }

  async adminCreate(actor: Actor, dto: CreateMaterialDto) {
    const title = requireTitle(dto.title, EMPTY_TITLE);
    await this.assertCatalogTitleFree(title);
    const material = this.materials.create({
      ownerId: actor.id,
      kind: MaterialKind.LESSON,
      scope: MaterialScope.CATALOG,
      status: MaterialStatus.DRAFT,
      title,
      titleKey: titleKeyOf(title),
      content: { sections: [] },
      unpublishedChanges: false,
      price: 'Free',
    });
    this.applyFields(material, { ...dto, price: undefined });
    const saved = await this.save(material);
    await this.syncMedia(saved!);
    return this.full(saved!);
  }

  private async publishCatalog(material: Material) {
    const exercises = sectionsOf(material.content).reduce<number>((count, section) => {
      const list = (section as { exercises?: unknown[] })?.exercises;
      return count + (Array.isArray(list) ? list.length : 0);
    }, 0);
    if (!exercises) throw new BadRequestException('Add at least one exercise before publishing to the catalog.');
    await this.assertCatalogTitleFree(material.title, material.id);
    material.status = MaterialStatus.PUBLISHED;
    material.publishedTitleKey = titleKeyOf(material.title);
    material.publishedContent = {
      title: material.title,
      description: material.description ?? '',
      coverUrl: material.coverUrl ?? null,
      level: material.level ?? null,
      sections: sectionsOf(material.content),
    };
    material.unpublishedChanges = false;
    material.publishedAt = new Date();
    return this.full((await this.save(material))!);
  }

  async adminUnpublish(actor: Actor, id: string) {
    const material = await this.editable(actor, id);
    if (material.scope !== MaterialScope.CATALOG) throw new BadRequestException('Only catalog materials can be unpublished here.');
    material.status = MaterialStatus.DRAFT;
    material.publishedTitleKey = null;
    material.publishedContent = null;
    material.unpublishedChanges = false;
    return this.full((await this.save(material))!);
  }

  /** Ids of catalog materials the teacher already copied, to mark them in the catalog. */
  async copiedSourceIds(actor: Actor) {
    const rows = await this.materials.find({
      where: { ownerId: actor.id, scope: MaterialScope.PERSONAL, sourceId: Not(IsNull()) },
      select: { sourceId: true },
    });
    return [...new Set(rows.map((row) => row.sourceId).filter(Boolean))];
  }
}
