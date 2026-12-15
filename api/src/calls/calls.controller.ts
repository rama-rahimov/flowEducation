import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard, RequestWithUser } from '../auth/jwt-auth.guard.js';
import { CallsService } from './calls.service.js';
import { AddMemberDto } from './dto/add-member.dto.js';
import { CreateClassDto } from './dto/create-class.dto.js';
import { UpdateClassDto } from './dto/update-class.dto.js';

@Controller('classes')
@UseGuards(JwtAuthGuard)
export class ClassesController {
  constructor(private readonly calls: CallsService) {}

  @Get()
  list(@Req() request: RequestWithUser) {
    return this.calls.listClasses(request.user!.sub);
  }

  @Post()
  create(@Req() request: RequestWithUser, @Body() dto: CreateClassDto) {
    return this.calls.createClass(request.user!.sub, dto);
  }

  @Get('students')
  students(@Req() request: RequestWithUser) {
    return this.calls.listStudents(request.user!.sub);
  }

  @Get('roster')
  roster(@Req() request: RequestWithUser) {
    return this.calls.listRoster(request.user!.sub);
  }

  @Patch(':id')
  update(
    @Req() request: RequestWithUser,
    @Param('id') id: string,
    @Body() dto: UpdateClassDto,
  ) {
    return this.calls.updateClass(request.user!.sub, id, dto);
  }

  @Post(':id/members')
  addMember(
    @Req() request: RequestWithUser,
    @Param('id') id: string,
    @Body() dto: AddMemberDto,
  ) {
    return this.calls.addMember(request.user!.sub, id, dto.studentId);
  }

  @Get(':id/presence')
  presence(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.calls.classPresence(request.user!.sub, id);
  }

  @Delete(':id/members/:studentId')
  removeMember(
    @Req() request: RequestWithUser,
    @Param('id') id: string,
    @Param('studentId') studentId: string,
  ) {
    return this.calls.removeMember(request.user!.sub, id, studentId);
  }

  @Get(':id/call')
  currentCall(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.calls.getClassCall(request.user!.sub, id);
  }

  @Post(':id/call/start')
  startCall(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.calls.startClassCall(request.user!.sub, id);
  }
}

@Controller('calls')
@UseGuards(JwtAuthGuard)
export class CallsController {
  constructor(private readonly calls: CallsService) {}

  @Get('incoming')
  incoming(@Req() request: RequestWithUser) {
    return this.calls.getIncoming(request.user!.sub);
  }

  @Post(':id/answer')
  answer(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.calls.answer(request.user!.sub, id);
  }

  @Post(':id/decline')
  decline(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.calls.decline(request.user!.sub, id);
  }

  @Post(':id/end')
  end(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.calls.end(request.user!.sub, id);
  }
}
