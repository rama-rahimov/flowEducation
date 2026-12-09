import { IsUUID } from 'class-validator';

export class MarkReadDto {
  /** The newest message the reader actually had on screen. */
  @IsUUID()
  messageId!: string;
}
