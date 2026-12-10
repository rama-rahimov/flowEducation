import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { LessonType } from '../../database/entities/access.entity.js';

export class UpdateClassDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsIn(['individual', 'group', 'marathons'])
  lessonType?: LessonType;

  @IsOptional()
  @IsString()
  image?: string;
}
