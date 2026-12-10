import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard, RequestWithUser } from '../auth/jwt-auth.guard.js';
import { ChatService } from './chat.service.js';
import { EditMessageDto } from './dto/edit-message.dto.js';
import { MarkReadDto } from './dto/mark-read.dto.js';
import { SendMessageDto } from './dto/send-message.dto.js';

@Controller('conversations')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get()
  list(@Req() request: RequestWithUser) {
    return this.chat.listConversations(request.user!.sub);
  }

  @Get('unread')
  unread(@Req() request: RequestWithUser) {
    return this.chat.unreadTotal(request.user!.sub);
  }

  @Get('support')
  support(@Req() request: RequestWithUser) {
    return this.chat.getOrCreateSupportConversation(request.user!.sub);
  }

  @Get(':id/messages')
  messages(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.chat.getMessages(request.user!.sub, id);
  }

  @Post(':id/messages')
  send(
    @Req() request: RequestWithUser,
    @Param('id') id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.chat.sendMessage(request.user!.sub, id, dto);
  }

  @Post(':id/read')
  markRead(
    @Req() request: RequestWithUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: MarkReadDto,
  ) {
    return this.chat.markRead(request.user!.sub, id, dto.messageId);
  }

  @Patch(':id/messages/:messageId')
  edit(
    @Req() request: RequestWithUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('messageId', new ParseUUIDPipe()) messageId: string,
    @Body() dto: EditMessageDto,
  ) {
    return this.chat.editMessage(request.user!.sub, id, messageId, dto.body);
  }

  /** Delete for everyone. */
  @Delete(':id/messages/:messageId')
  deleteForEveryone(
    @Req() request: RequestWithUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('messageId', new ParseUUIDPipe()) messageId: string,
  ) {
    return this.chat.deleteForEveryone(request.user!.sub, id, messageId);
  }

  /** Delete for me. */
  @Post(':id/messages/:messageId/hide')
  @HttpCode(200)
  hide(
    @Req() request: RequestWithUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('messageId', new ParseUUIDPipe()) messageId: string,
  ) {
    return this.chat.hideMessage(request.user!.sub, id, messageId);
  }

  /** Clear chat for me. */
  @Post(':id/clear')
  @HttpCode(200)
  clear(
    @Req() request: RequestWithUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.chat.clearConversation(request.user!.sub, id);
  }

  @Get(':id/messages/:messageId/reads')
  readInfo(
    @Req() request: RequestWithUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('messageId', new ParseUUIDPipe()) messageId: string,
  ) {
    return this.chat.readInfo(request.user!.sub, id, messageId);
  }
}
