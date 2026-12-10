import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StudentWord, StudentWordStatus } from '../database/entities/student.entity.js';
import { addDays, dateKeyIn } from './schedule-utils.js';
import { StudentAccessService } from './student-access.service.js';

/** Days until the next review after each correct answer; the last step makes a word learned. */
const INTERVAL_DAYS = [0, 1, 3, 7, 14];
const LEARNED_STAGE = INTERVAL_DAYS.length;
const DAY_MS = 86400000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type WordCategory = 'to_learn' | 'review' | 'learned';

export function wordKeyOf(word: string) {
  return word.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function clean(value: unknown, max: number) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const text = String(value).trim();
  return text ? text.slice(0, max) : null;
}

function cleanImage(value: unknown) {
  if (typeof value !== 'string' || !value) return null;
  if (/^https?:\/\//i.test(value) || value.startsWith('/api/media/')) return value.slice(0, 2000);
  return null;
}

export function categoryOf(word: StudentWord, now = new Date()): WordCategory {
  if (word.status === StudentWordStatus.LEARNED) return 'learned';
  if (word.stage > 0 && word.nextReviewAt && word.nextReviewAt <= now) return 'review';
  return 'to_learn';
}

@Injectable()
export class WordsService {
  constructor(
    @InjectRepository(StudentWord) private readonly words: Repository<StudentWord>,
    private readonly access: StudentAccessService,
  ) {}

  view(word: StudentWord, now = new Date()) {
    return {
      id: word.id,
      word: word.word,
      translation: word.translation ?? '',
      meaning: word.meaning ?? '',
      pronunciation: word.pronunciation ?? '',
      imageUrl: word.imageUrl ?? null,
      materialId: word.materialId ?? null,
      status: word.status,
      stage: word.stage,
      maxStage: LEARNED_STAGE,
      category: categoryOf(word, now),
      correctCount: word.correctCount,
      wrongCount: word.wrongCount,
      nextReviewAt: word.nextReviewAt ?? null,
      learnedAt: word.learnedAt ?? null,
      createdAt: word.createdAt,
    };
  }

  async list(userId: string) {
    const items = await this.words.find({ where: { studentId: userId }, order: { createdAt: 'DESC' } });
    const now = new Date();
    return { items: items.map((item) => this.view(item, now)), stats: await this.stats(userId, items, now) };
  }

  async stats(userId: string, items?: StudentWord[], now = new Date()) {
    const words = items ?? (await this.words.find({ where: { studentId: userId } }));
    const counts = { to_learn: 0, review: 0, learned: 0 };
    for (const word of words) counts[categoryOf(word, now)] += 1;

    const since = new Date(now.getTime() - 28 * DAY_MS);
    const learnedRecently = words.filter((word) => word.learnedAt && word.learnedAt >= since).length;
    const addedRecently = words.filter((word) => word.createdAt >= since).length;
    const weekAgo = new Date(now.getTime() - 7 * DAY_MS);

    return {
      total: words.length,
      toLearn: counts.to_learn,
      review: counts.review,
      learned: counts.learned,
      learnedThisWeek: words.filter((word) => word.learnedAt && word.learnedAt >= weekAgo).length,
      // Average per week over the last 4 weeks.
      learnedPerWeek: Math.round((learnedRecently / 4) * 10) / 10,
      addedPerWeek: Math.round((addedRecently / 4) * 10) / 10,
      ...(await this.streak(userId, now)),
    };
  }

  /** Days in a row with any study activity, ending today or yesterday (student's time zone). */
  async streak(userId: string, now = new Date()) {
    const timeZone = await this.access.userTimeZone(userId);
    const today = dateKeyIn(now, timeZone);
    const rows = await this.access.query<{ day: string }>(
      `SELECT to_char(day, 'YYYY-MM-DD') AS day FROM student_activity_days
       WHERE "userId" = $1 AND day <= $2::date ORDER BY day DESC LIMIT 400`,
      [userId, today],
    );
    const days = new Set(rows.map((row) => row.day));
    let cursor = days.has(today) ? today : addDays(today, -1);
    let streak = 0;
    while (days.has(cursor)) {
      streak += 1;
      cursor = addDays(cursor, -1);
    }
    const week: Array<{ day: string; active: boolean }> = [];
    for (let i = 6; i >= 0; i -= 1) {
      const day = addDays(today, -i);
      week.push({ day, active: days.has(day) });
    }
    return { streak, studiedToday: days.has(today), week };
  }

  private async own(userId: string, id: string) {
    if (!UUID.test(String(id ?? ''))) throw new NotFoundException('Word not found');
    const word = await this.words.findOne({ where: { id, studentId: userId } });
    if (!word) throw new NotFoundException('Word not found');
    return word;
  }

  async add(
    userId: string,
    input: { word: string; translation?: string; meaning?: string; pronunciation?: string; imageUrl?: string; materialId?: string },
    silent = false,
  ) {
    const text = clean(input.word, 200);
    if (!text) throw new BadRequestException('Enter a word.');
    const key = wordKeyOf(text);
    const existing = await this.words.findOne({ where: { studentId: userId, wordKey: key } });
    if (existing) {
      // Fill in details the saved copy does not have yet.
      existing.translation = existing.translation || clean(input.translation, 500) || null;
      existing.meaning = existing.meaning || clean(input.meaning, 1000) || null;
      existing.pronunciation = existing.pronunciation || clean(input.pronunciation, 200) || null;
      existing.imageUrl = existing.imageUrl || cleanImage(input.imageUrl);
      await this.words.save(existing);
      return { ...this.view(existing), existed: true };
    }
    let materialId: string | null = null;
    if (input.materialId && UUID.test(input.materialId)) {
      try {
        await this.access.assertStudentMaterial(userId, input.materialId);
        materialId = input.materialId;
      } catch {
        materialId = null;
      }
    }
    const saved = await this.words.save(
      this.words.create({
        studentId: userId,
        word: text,
        wordKey: key,
        translation: clean(input.translation, 500) ?? null,
        meaning: clean(input.meaning, 1000) ?? null,
        pronunciation: clean(input.pronunciation, 200) ?? null,
        imageUrl: cleanImage(input.imageUrl),
        materialId,
        status: StudentWordStatus.LEARNING,
        stage: 0,
      }),
    );
    if (!silent) await this.access.recordActivity(userId);
    return { ...this.view(saved), existed: false };
  }

  async update(
    userId: string,
    id: string,
    input: { word?: string; translation?: string; meaning?: string; pronunciation?: string; status?: string },
  ) {
    const word = await this.own(userId, id);
    if (input.word !== undefined) {
      const text = clean(input.word, 200);
      if (!text) throw new BadRequestException('Enter a word.');
      const key = wordKeyOf(text);
      if (key !== word.wordKey) {
        const taken = await this.words.findOne({ where: { studentId: userId, wordKey: key } });
        if (taken) throw new ConflictException('This word is already in your dictionary.');
      }
      word.word = text;
      word.wordKey = key;
    }
    if (input.translation !== undefined) word.translation = clean(input.translation, 500) ?? null;
    if (input.meaning !== undefined) word.meaning = clean(input.meaning, 1000) ?? null;
    if (input.pronunciation !== undefined) word.pronunciation = clean(input.pronunciation, 200) ?? null;
    if (input.status === StudentWordStatus.LEARNED && word.status !== StudentWordStatus.LEARNED) {
      word.status = StudentWordStatus.LEARNED;
      word.stage = LEARNED_STAGE;
      word.learnedAt = new Date();
      word.nextReviewAt = null;
    } else if (input.status === StudentWordStatus.LEARNING && word.status !== StudentWordStatus.LEARNING) {
      word.status = StudentWordStatus.LEARNING;
      word.stage = 0;
      word.learnedAt = null;
      word.nextReviewAt = null;
    }
    await this.words.save(word);
    return this.view(word);
  }

  async remove(userId: string, id: string) {
    const word = await this.own(userId, id);
    await this.words.delete({ id: word.id });
    return { deleted: true };
  }

  /** One answer in training: moves the word along the review steps. */
  async review(userId: string, id: string, correct: boolean) {
    const word = await this.own(userId, id);
    const now = new Date();
    word.lastReviewedAt = now;
    if (correct) {
      word.correctCount += 1;
      word.stage = Math.min(word.stage + 1, LEARNED_STAGE);
      if (word.stage >= LEARNED_STAGE) {
        word.status = StudentWordStatus.LEARNED;
        word.learnedAt = word.learnedAt ?? now;
        word.nextReviewAt = null;
      } else {
        word.nextReviewAt = new Date(now.getTime() + INTERVAL_DAYS[word.stage] * DAY_MS);
      }
    } else {
      word.wrongCount += 1;
      word.status = StudentWordStatus.LEARNING;
      word.learnedAt = null;
      word.stage = word.stage > 0 ? 1 : 0;
      word.nextReviewAt = now;
    }
    await this.words.save(word);
    await this.access.recordActivity(userId);
    return this.view(word, now);
  }

  /** One-time move of words saved in this browser before the dictionary was in the database. */
  async importLegacy(userId: string, items: Array<{ word?: string; translation?: string }>) {
    let added = 0;
    for (const item of (items ?? []).slice(0, 500)) {
      if (!item?.word) continue;
      const result = await this.add(userId, { word: String(item.word), translation: item.translation }, true);
      if (!result.existed) added += 1;
    }
    return { added };
  }
}
