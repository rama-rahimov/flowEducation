import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const toBoolean = ({ value }: { value: unknown }) => value === true || value === 'true' || value === '1';

export class UpdateMediaDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsBoolean()
  inLibrary?: boolean;
}

export class ImportSearchImageDto {
  @IsIn(['openverse', 'pexels'])
  provider!: string;

  @IsString()
  @Length(1, 80)
  externalId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  saveToLibrary?: boolean;
}

export class GenerateImageDto {
  @IsString()
  @Length(3, 1000)
  prompt!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4)
  count?: number;

  @IsOptional()
  @IsIn(['1024x1024', '1536x1024', '1024x1536'])
  size?: string;
}

export class YoutubeResolveDto {
  @IsString()
  @Length(5, 500)
  url!: string;
}

export class CreateYoutubeDto extends YoutubeResolveDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  saveToLibrary?: boolean;
}

export class SyncUsageDto {
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  mediaIds!: string[];
}
