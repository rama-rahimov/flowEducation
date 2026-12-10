import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { LessonType } from '../../database/entities/access.entity.js';

export class CreateClassDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @IsIn(['individual', 'group', 'marathons'])
  lessonType!: LessonType;

  @IsOptional()
  @IsString()
  image?: string;
}
