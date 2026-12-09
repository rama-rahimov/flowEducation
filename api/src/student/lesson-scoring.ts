/**
 * Server-side progress and score for a lesson attempt. Mirrors how
 * src/components/LessonPlayer.jsx checks answers, so a student's result does
 * not depend on what the browser reports.
 *
 * Answer state per exercise (attempt.answers[exerciseId]):
 *   a:         item id -> answer (option index, boolean, pair id, text, word order)
 *   checked:   gaps were checked
 *   text, submitted: writing
 *   audio:     speaking recording
 */

type Json = Record<string, unknown>;

export interface ExerciseResult {
  id: string;
  type: string;
  title: string;
  sectionId: string;
  /** Items that can be answered (0: nothing to answer). */
  items: number;
  answered: number;
  correct: number;
  /** Checked automatically. */
  auto: boolean;
  /** Needs the teacher (writing, speaking). */
  manual: boolean;
  /** done | partial | skipped | viewed (nothing to answer) */
  state: 'done' | 'partial' | 'skipped' | 'viewed';
}

export interface LessonResult {
  progress: number;
  correct: number;
  total: number;
  scorePercent: number | null;
  exerciseCount: number;
  doneCount: number;
  exercises: ExerciseResult[];
}

export interface ScoreOptions {
  /**
   * Homework: answers are graded as given, without the student pressing
   * "Check answers" (gaps) or "Send" (writing).
   */
  gradeAll?: boolean;
}

/** Writing and speaking are assessed by the teacher. */
export const MANUAL_TYPES = new Set(['writing', 'speaking']);

/** Lesson sections the student goes through in class (Homework sections are given separately). */
export function lessonSections(content: unknown): Json[] {
  return sectionsOf(content).filter((section) => section.kind !== 'homework');
}

function list(value: unknown): Json[] {
  return Array.isArray(value) ? (value.filter((item) => item && typeof item === 'object') as Json[]) : [];
}

export function sectionsOf(content: unknown): Json[] {
  return list((content as Json | null)?.sections);
}

/** Unicode-aware: keeps letters and digits of any alphabet. */
export function normalizeAnswer(value: unknown) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^\p{L}\p{N}'\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isAnswerCorrect(value: unknown, answer: unknown) {
  const normalized = normalizeAnswer(value);
  if (!normalized) return false;
  return String(answer ?? '')
    .split('|')
    .map(normalizeAnswer)
    .filter(Boolean)
    .includes(normalized);
}

function words(sentence: unknown) {
  return String(sentence ?? '').trim().split(/\s+/).filter(Boolean);
}

interface ItemCheck {
  /** Items that can be answered. */
  items: number;
  answered: number;
  correct: number;
  /** false for types that are not checked automatically. */
  auto: boolean;
}

function checkExercise(exercise: Json, state: Json | undefined, options: ScoreOptions = {}): ItemCheck {
  const a = ((state?.a as Json | undefined) ?? {}) as Json;
  const has = (id: unknown) => a[String(id)] !== undefined && a[String(id)] !== null;

  switch (exercise.type) {
    case 'trueFalse': {
      const items = list(exercise.statements);
      const answered = items.filter((item) => has(item.id));
      return {
        items: items.length,
        answered: answered.length,
        correct: answered.filter((item) => a[String(item.id)] === item.answer).length,
        auto: true,
      };
    }
    case 'choice':
    case 'listening':
    case 'reading': {
      const items = list(exercise.questions);
      const answered = items.filter((item) => has(item.id));
      return {
        items: items.length,
        answered: answered.length,
        correct: answered.filter((item) => Number(a[String(item.id)]) === Number(item.correctIndex)).length,
        auto: true,
      };
    }
    case 'inlineChoice': {
      const items = list(exercise.items);
      const answered = items.filter((item) => has(item.id));
      return {
        items: items.length,
        answered: answered.length,
        correct: answered.filter((item) => Number(a[String(item.id)]) === Number(item.correctIndex)).length,
        auto: true,
      };
    }
    case 'matching': {
      const items = list(exercise.pairs);
      const answered = items.filter((item) => has(item.id) && a[String(item.id)] !== '');
      return {
        items: items.length,
        answered: answered.length,
        correct: answered.filter((item) => a[String(item.id)] === item.id).length,
        auto: true,
      };
    }
    case 'gaps': {
      const items = list(exercise.items);
      if (options.gradeAll) {
        const answered = items.filter((item) => normalizeAnswer(a[String(item.id)]).length > 0);
        return {
          items: items.length,
          answered: answered.length,
          correct: answered.filter((item) => isAnswerCorrect(a[String(item.id)], item.answer)).length,
          auto: true,
        };
      }
      const checked = Boolean(state?.checked);
      return {
        items: items.length,
        answered: checked ? items.length : 0,
        correct: checked ? items.filter((item) => isAnswerCorrect(a[String(item.id)], item.answer)).length : 0,
        auto: true,
      };
    }
    case 'wordOrder': {
      const items = list(exercise.items);
      let answered = 0;
      let correct = 0;
      for (const item of items) {
        const target = words(item.sentence);
        const picked = Array.isArray(a[String(item.id)]) ? (a[String(item.id)] as unknown[]) : [];
        if (!target.length || picked.length !== target.length) continue;
        answered += 1;
        if (picked.map((index) => target[Number(index)]).join(' ') === target.join(' ')) correct += 1;
      }
      return { items: items.length, answered, correct, auto: true };
    }
    case 'writing': {
      const hasText = String(state?.text ?? '').trim().length > 0;
      const done = hasText && (options.gradeAll || Boolean(state?.submitted));
      return { items: 1, answered: done ? 1 : 0, correct: 0, auto: false };
    }
    case 'speaking': {
      const audio = state?.audio as Json | undefined;
      const done = typeof audio?.dataUrl === 'string' && audio.dataUrl.length > 0;
      return { items: 1, answered: done ? 1 : 0, correct: 0, auto: false };
    }
    default:
      // words, pairs, story, scheme: nothing to answer; done once the section was opened.
      return { items: 0, answered: 0, correct: 0, auto: false };
  }
}

export function scoreLesson(content: unknown, answers: Json, visited: string[], options: ScoreOptions = {}): LessonResult {
  const sections = sectionsOf(content);
  const seen = new Set(visited ?? []);
  let exerciseCount = 0;
  let doneSum = 0;
  let doneCount = 0;
  let correct = 0;
  let total = 0;
  const exercises: ExerciseResult[] = [];

  for (const section of sections) {
    const opened = seen.has(String(section.id));
    for (const exercise of list(section.exercises)) {
      exerciseCount += 1;
      const check = checkExercise(exercise, answers?.[String(exercise.id)] as Json | undefined, options);
      let fraction: number;
      if (check.items === 0) fraction = opened ? 1 : 0;
      else fraction = check.answered / check.items;
      doneSum += fraction;
      if (fraction >= 1) doneCount += 1;
      if (check.auto) {
        total += check.items;
        correct += check.correct;
      }
      let state: ExerciseResult['state'];
      if (check.items === 0) state = 'viewed';
      else if (check.answered >= check.items) state = 'done';
      else if (check.answered > 0) state = 'partial';
      else state = 'skipped';
      exercises.push({
        id: String(exercise.id),
        type: String(exercise.type ?? ''),
        title: String(exercise.title ?? ''),
        sectionId: String(section.id),
        items: check.items,
        answered: check.answered,
        correct: check.correct,
        auto: check.auto,
        manual: MANUAL_TYPES.has(String(exercise.type)),
        state,
      });
    }
  }

  let progress: number;
  if (exerciseCount > 0) progress = Math.round((doneSum / exerciseCount) * 100);
  else progress = sections.length ? Math.round((sections.filter((s) => seen.has(String(s.id))).length / sections.length) * 100) : 0;

  return {
    progress: Math.min(100, Math.max(0, progress)),
    correct,
    total,
    scorePercent: total > 0 ? Math.round((correct / total) * 100) : null,
    exerciseCount,
    doneCount,
    exercises,
  };
}

/**
 * Manual exercises (writing, speaking) the student answered that have no teacher
 * score yet. A skipped one needs no score: it counts 0 in the final result.
 */
export function pendingManual(result: LessonResult, reviews: Record<string, unknown>) {
  return result.exercises.filter((exercise) => {
    if (!exercise.manual || exercise.state === 'skipped') return false;
    const review = reviews?.[exercise.id] as { score?: unknown } | undefined;
    return !(review && Number.isFinite(Number(review.score)));
  });
}

/**
 * Final result 0-100: every gradable exercise weighs the same. Auto-checked
 * ones count correct / items (unanswered items count as wrong); manual ones
 * count the teacher's score (a skipped manual exercise with no score counts 0).
 */
export function finalScore(result: LessonResult, reviews: Record<string, unknown>) {
  const parts: number[] = [];
  for (const exercise of result.exercises) {
    if (exercise.auto && exercise.items > 0) parts.push(exercise.correct / exercise.items);
    else if (exercise.manual) {
      const review = reviews?.[exercise.id] as { score?: unknown } | undefined;
      const score = Number(review?.score);
      parts.push(Number.isFinite(score) ? Math.max(0, Math.min(100, score)) / 100 : 0);
    }
  }
  if (!parts.length) return null;
  return Math.round((parts.reduce((sum, value) => sum + value, 0) / parts.length) * 100);
}
