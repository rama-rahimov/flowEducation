import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class SaveAttemptDto {
  @IsOptional()
  @IsObject()
  answers?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  visited?: string[];

  @IsOptional()
  @IsInt()
  @Min(0)
  currentSection?: number;

  /** Seconds spent with the work open since the last save. */
  @IsOptional()
  @IsInt()
  @Min(0)
  activeSeconds?: number;
}

export class AddWordDto {
  @IsString()
  @MaxLength(200)
  word!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  translation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  meaning?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  pronunciation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  imageUrl?: string;

  @IsOptional()
  @IsString()
  materialId?: string;
}

export class UpdateWordDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  word?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  translation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  meaning?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  pronunciation?: string;

  @IsOptional()
  @IsIn(['learning', 'learned'])
  status?: string;
}

export class ReviewWordDto {
  @IsBoolean()
  correct!: boolean;
}

class LegacyWordDto {
  @IsString()
  @MaxLength(200)
  word!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  translation?: string;
}

export class ImportWordsDto {
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => LegacyWordDto)
  items!: LegacyWordDto[];
}

export class SaveScheduleDto {
  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  settings?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  timeZone?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateScheduleLessonDto {
  @IsUUID()
  classId!: string;

  @IsIn(['one_time', 'regular'])
  type!: 'one_time' | 'regular';

  @Matches(DATE)
  date!: string;

  @Matches(TIME)
  time!: string;

  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(600)
  durationMin!: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  timeZone?: string;
}

export class RescheduleLessonDto {
  @IsString()
  @MaxLength(200)
  key!: string;

  @Matches(DATE)
  date!: string;

  @Matches(TIME)
  time!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(600)
  durationMin?: number;

  @IsOptional()
  @IsIn(['single', 'following'])
  scope?: 'single' | 'following';

  @IsOptional()
  @IsString()
  @MaxLength(120)
  timeZone?: string;
}

export class SetLessonStatusDto {
  @IsString()
  @MaxLength(200)
  key!: string;

  @IsIn(['scheduled', 'completed', 'cancelled', 'no_show', 'teacher_absent'])
  status!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  timeZone?: string;
}

export class AddLessonCommentDto {
  @IsString()
  @MaxLength(200)
  key!: string;

  @IsString()
  @MaxLength(2000)
  text!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  timeZone?: string;
}

class ClassMaterialItemDto {
  @IsOptional()
  @IsUUID()
  materialId?: string;

  @IsOptional()
  @IsUUID()
  boardId?: string;
}

export class SaveClassMaterialsDto {
  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => ClassMaterialItemDto)
  items!: ClassMaterialItemDto[];
}

export class AssignmentSettingsDto {
  @IsOptional()
  @IsBoolean()
  allowRetry?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(20)
  maxAttempts?: number;

  @IsOptional()
  @IsIn(['after_submit', 'after_review', 'never'])
  showAnswers?: 'after_submit' | 'after_review' | 'never';
}

export class CreateAssignmentDto {
  @IsUUID()
  classId!: string;

  @IsUUID()
  materialId!: string;

  /** The Homework section to give. */
  @IsString()
  @MaxLength(120)
  sectionId!: string;

  /** Only these students of the class; empty or missing: the whole class. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  studentIds?: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => AssignmentSettingsDto)
  settings?: AssignmentSettingsDto;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  instructions?: string;

  @IsOptional()
  @IsString()
  dueAt?: string | null;
}

export class UpdateAssignmentDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => AssignmentSettingsDto)
  settings?: AssignmentSettingsDto;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  instructions?: string;

  @IsOptional()
  @IsString()
  dueAt?: string | null;
}

export class ReviewSubmissionDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  grade?: string;

  /** Per exercise: { score: 0-100 | null, comment }. */
  @IsOptional()
  @IsObject()
  reviews?: Record<string, { score?: number | null; comment?: string }>;

  /** Mark the work Reviewed (needs a score for every writing and speaking answer). */
  @IsOptional()
  @IsBoolean()
  complete?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  feedback?: string;
}
