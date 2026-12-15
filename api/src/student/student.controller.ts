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
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard, RequestWithUser } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { UserRole } from '../database/entities/user.entity.js';
import { ClassMaterialsService } from './class-materials.service.js';
import {
  AddLessonCommentDto,
  AddWordDto,
  CreateScheduleLessonDto,
  CreateAssignmentDto,
  ImportWordsDto,
  ReviewSubmissionDto,
  RescheduleLessonDto,
  ReviewWordDto,
  SaveAttemptDto,
  SaveClassMaterialsDto,
  SaveScheduleDto,
  SetLessonStatusDto,
  UpdateAssignmentDto,
  UpdateWordDto,
} from './dto/student.dto.js';
import { LearningService } from './learning.service.js';
import { ScheduleService } from './schedule.service.js';
import { StudentService } from './student.service.js';
import { WordsService } from './words.service.js';

/** Student Cabinet. Every route is for students only and returns only the caller's data. */
@Controller('student')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
export class StudentController {
  constructor(
    private readonly student: StudentService,
    private readonly learning: LearningService,
    private readonly words: WordsService,
    private readonly schedule: ScheduleService,
  ) {}

  @Get('dashboard')
  dashboard(@Req() request: RequestWithUser) {
    return this.student.dashboard(request.user!.sub);
  }

  @Get('classes')
  classes(@Req() request: RequestWithUser) {
    return this.student.classes(request.user!.sub);
  }

  @Get('classes/:id')
  classDetail(@Req() request: RequestWithUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.student.classDetail(request.user!.sub, id);
  }

  @Get('schedule')
  upcoming(@Req() request: RequestWithUser, @Query('days') days?: string) {
    const span = Math.min(Math.max(Number(days) || 14, 1), 60);
    return this.schedule.upcomingForStudent(request.user!.sub, span);
  }

  // Lessons

  @Get('lessons')
  lessons(@Req() request: RequestWithUser) {
    return this.learning.listLessons(request.user!.sub);
  }

  @Get('lessons/:materialId')
  lesson(@Req() request: RequestWithUser, @Param('materialId') materialId: string) {
    return this.learning.getLesson(request.user!.sub, materialId);
  }

  @Post('lessons/:materialId/attempt')
  @HttpCode(200)
  startLesson(@Req() request: RequestWithUser, @Param('materialId') materialId: string) {
    return this.learning.startLesson(request.user!.sub, materialId);
  }

  @Patch('attempts/:id')
  saveAttempt(@Req() request: RequestWithUser, @Param('id') id: string, @Body() dto: SaveAttemptDto) {
    return this.learning.saveProgress(request.user!.sub, id, dto);
  }

  @Post('attempts/:id/complete')
  @HttpCode(200)
  complete(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.learning.completeLesson(request.user!.sub, id);
  }

  @Post('attempts/:id/restart')
  @HttpCode(200)
  restart(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.learning.restartLesson(request.user!.sub, id);
  }

  // Assignments

  @Get('assignments')
  assignments(@Req() request: RequestWithUser) {
    return this.learning.listStudentAssignments(request.user!.sub);
  }

  @Get('assignments/:id')
  assignment(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.learning.getStudentAssignment(request.user!.sub, id);
  }

  @Post('assignments/:id/start')
  @HttpCode(200)
  startAssignment(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.learning.startAssignment(request.user!.sub, id);
  }

  @Post('assignments/:id/retry')
  @HttpCode(200)
  retryAssignment(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.learning.retryAssignment(request.user!.sub, id);
  }

  @Post('assignments/:id/submit')
  @HttpCode(200)
  submit(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.learning.submitAssignment(request.user!.sub, id);
  }

  // Words

  @Get('words')
  listWords(@Req() request: RequestWithUser) {
    return this.words.list(request.user!.sub);
  }

  @Post('words')
  addWord(@Req() request: RequestWithUser, @Body() dto: AddWordDto) {
    return this.words.add(request.user!.sub, dto);
  }

  @Post('words/import')
  @HttpCode(200)
  importWords(@Req() request: RequestWithUser, @Body() dto: ImportWordsDto) {
    return this.words.importLegacy(request.user!.sub, dto.items);
  }

  @Patch('words/:id')
  updateWord(@Req() request: RequestWithUser, @Param('id') id: string, @Body() dto: UpdateWordDto) {
    return this.words.update(request.user!.sub, id, dto);
  }

  @Delete('words/:id')
  removeWord(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.words.remove(request.user!.sub, id);
  }

  @Post('words/:id/review')
  @HttpCode(200)
  reviewWord(@Req() request: RequestWithUser, @Param('id') id: string, @Body() dto: ReviewWordDto) {
    return this.words.review(request.user!.sub, id, dto.correct);
  }
}

/** The teacher's schedule, kept in the database so students see their lessons. */
@Controller('schedule')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.TEACHER)
export class TeacherScheduleController {
  constructor(private readonly schedule: ScheduleService) {}

  @Get()
  get(@Req() request: RequestWithUser) {
    return this.schedule.getOwn(request.user!.sub);
  }

  @Put()
  save(@Req() request: RequestWithUser, @Body() dto: SaveScheduleDto) {
    return this.schedule.saveOwn(request.user!.sub, dto);
  }

  /** Lesson changes: each is checked here (past time, own class, conflicts) and returns the new schedule. */
  @Post('lessons')
  createLesson(@Req() request: RequestWithUser, @Body() dto: CreateScheduleLessonDto) {
    return this.schedule.createLesson(request.user!.sub, dto);
  }

  @Post('lessons/reschedule')
  @HttpCode(200)
  reschedule(@Req() request: RequestWithUser, @Body() dto: RescheduleLessonDto) {
    return this.schedule.reschedule(request.user!.sub, dto);
  }

  @Post('lessons/status')
  @HttpCode(200)
  setStatus(@Req() request: RequestWithUser, @Body() dto: SetLessonStatusDto) {
    return this.schedule.setStatus(request.user!.sub, dto);
  }

  @Post('lessons/comments')
  addComment(@Req() request: RequestWithUser, @Body() dto: AddLessonCommentDto) {
    return this.schedule.addComment(request.user!.sub, dto);
  }
}

/** Materials of a class: the class teacher manages them, members of the class read them. */
@Controller('classes/:classId/materials')
@UseGuards(JwtAuthGuard)
export class ClassMaterialsController {
  constructor(private readonly classMaterials: ClassMaterialsService) {}

  @Get()
  list(@Req() request: RequestWithUser, @Param('classId', new ParseUUIDPipe()) classId: string) {
    return this.classMaterials.list({ id: request.user!.sub, role: request.user!.role }, classId);
  }

  @Put()
  @UseGuards(RolesGuard)
  @Roles(UserRole.TEACHER)
  save(
    @Req() request: RequestWithUser,
    @Param('classId', new ParseUUIDPipe()) classId: string,
    @Body() dto: SaveClassMaterialsDto,
  ) {
    return this.classMaterials.replace(request.user!.sub, classId, dto.items);
  }
}

/** Assignments as the teacher manages and reviews them. */
@Controller('assignments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.TEACHER)
export class TeacherAssignmentsController {
  constructor(private readonly learning: LearningService) {}

  @Get()
  list(@Req() request: RequestWithUser, @Query('classId') classId?: string, @Query('materialId') materialId?: string) {
    return this.learning.teacherList(request.user!.sub, { classId: classId || undefined, materialId: materialId || undefined });
  }

  /** The teacher's classes with students, for Assign Homework. Declared before ':id'. */
  @Get('classes')
  classes(@Req() request: RequestWithUser) {
    return this.learning.teacherClasses(request.user!.sub);
  }

  /** Homework Progress of one assignment. */
  @Get(':id')
  progress(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.learning.teacherProgress(request.user!.sub, id);
  }

  @Post()
  create(@Req() request: RequestWithUser, @Body() dto: CreateAssignmentDto) {
    return this.learning.teacherCreate(request.user!.sub, dto);
  }

  @Patch(':id')
  update(@Req() request: RequestWithUser, @Param('id') id: string, @Body() dto: UpdateAssignmentDto) {
    return this.learning.teacherUpdate(request.user!.sub, id, dto);
  }

  @Delete(':id')
  remove(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.learning.teacherRemove(request.user!.sub, id);
  }

  @Get(':id/submissions')
  submissions(@Req() request: RequestWithUser, @Param('id') id: string) {
    return this.learning.teacherSubmissions(request.user!.sub, id);
  }

  @Get(':id/submissions/:attemptId')
  submission(@Req() request: RequestWithUser, @Param('id') id: string, @Param('attemptId') attemptId: string) {
    return this.learning.teacherSubmission(request.user!.sub, id, attemptId);
  }

  @Post(':id/submissions/:attemptId/review')
  @HttpCode(200)
  review(
    @Req() request: RequestWithUser,
    @Param('id') id: string,
    @Param('attemptId') attemptId: string,
    @Body() dto: ReviewSubmissionDto,
  ) {
    return this.learning.teacherReview(request.user!.sub, id, attemptId, dto);
  }

  @Post(':id/submissions/:attemptId/return')
  @HttpCode(200)
  giveBack(@Req() request: RequestWithUser, @Param('id') id: string, @Param('attemptId') attemptId: string) {
    return this.learning.teacherReturn(request.user!.sub, id, attemptId);
  }
}
