import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

/*
 * Titles are checked for emptiness in the services (after trimming), so the
 * error message is the same for "", "   " and a missing title.
 */

export class CreateMaterialDto {
  @IsOptional()
  @IsString()
  @MaxLength(400)
  title?: string;

  @IsOptional()
  @IsIn(['lesson', 'text', 'link', 'file'])
  kind?: 'lesson' | 'text' | 'link' | 'file';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsString()
  coverUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  level?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  price?: string;

  /** Lesson sections, as the material builder stores them. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  sections?: unknown[];

  /** Text of a text material, link of a link material, data URL of a file material. */
  @IsOptional()
  @IsString()
  body?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  fileName?: string;
}

export class UpdateMaterialDto extends CreateMaterialDto {}

export class LegacyMaterialDto extends CreateMaterialDto {
  @IsString()
  @MaxLength(200)
  legacyId!: string;

  @IsOptional()
  @IsIn(['draft', 'published'])
  status?: 'draft' | 'published';

  @IsOptional()
  @IsString()
  publishedAt?: string;
}

export class ImportMaterialsDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => LegacyMaterialDto)
  items!: LegacyMaterialDto[];
}

export class CopyCatalogMaterialDto {
  /** Optional new name, when the teacher already has a material with the catalog name. */
  @IsOptional()
  @IsString()
  @MaxLength(400)
  title?: string;
}

export class CreateBoardDto {
  @IsOptional()
  @IsString()
  @MaxLength(400)
  title?: string;

  @IsOptional()
  @IsString()
  coverUrl?: string;
}

export class UpdateBoardDto extends CreateBoardDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5000)
  elements?: unknown[];
}

export class LegacyBoardDto extends UpdateBoardDto {
  @IsString()
  @MaxLength(200)
  legacyId!: string;
}

export class ImportBoardsDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => LegacyBoardDto)
  items!: LegacyBoardDto[];
}
