import { defaultT } from '@/lib/i18n/messages';

// Labels and hints below are i18n keys: show them with t().
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export const EXERCISE_GROUPS = [
  { id: 'vocabulary', label: 'ex.group.vocabulary' },
  { id: 'reading', label: 'ex.group.reading' },
  { id: 'grammar', label: 'ex.group.grammar' },
  { id: 'listening', label: 'ex.group.listening' },
  { id: 'practice', label: 'ex.group.practice' },
];

export const EXERCISE_TYPES = [
  {
    value: 'words',
    group: 'vocabulary',
    label: 'ex.type.words',
    icon: 'fa-book-open',
    defaultTitle: 'Study the words',
    hint: 'ex.hint.words',
  },
  {
    value: 'pairs',
    group: 'listening',
    label: 'ex.type.pairs',
    icon: 'fa-clone',
    defaultTitle: 'Flip a card and talk about it',
    hint: 'ex.hint.pairs',
  },
  {
    value: 'matching',
    group: 'vocabulary',
    label: 'ex.type.matching',
    icon: 'fa-arrows-left-right',
    defaultTitle: 'Match the words with their meanings',
    hint: 'ex.hint.matching',
  },
  {
    value: 'story',
    group: 'reading',
    label: 'ex.type.story',
    icon: 'fa-newspaper',
    defaultTitle: 'Read the news story',
    hint: 'ex.hint.story',
  },
  {
    value: 'reading',
    group: 'reading',
    label: 'ex.type.reading',
    icon: 'fa-book-open-reader',
    defaultTitle: 'Read the text and answer the questions',
    hint: 'ex.hint.reading',
  },
  {
    value: 'trueFalse',
    group: 'reading',
    label: 'ex.type.trueFalse',
    icon: 'fa-circle-check',
    defaultTitle: 'Read and mark true or false',
    hint: 'ex.hint.trueFalse',
  },
  {
    value: 'scheme',
    group: 'grammar',
    label: 'ex.type.scheme',
    icon: 'fa-diagram-project',
    defaultTitle: 'Study the scheme',
    hint: 'ex.hint.scheme',
  },
  {
    value: 'inlineChoice',
    group: 'grammar',
    label: 'ex.type.inlineChoice',
    icon: 'fa-arrow-pointer',
    defaultTitle: 'Choose the correct option',
    hint: 'ex.hint.inlineChoice',
  },
  {
    value: 'gaps',
    group: 'grammar',
    label: 'ex.type.gaps',
    icon: 'fa-keyboard',
    defaultTitle: 'Fill in the gaps',
    hint: 'ex.hint.gaps',
  },
  {
    value: 'wordOrder',
    group: 'grammar',
    label: 'ex.type.wordOrder',
    icon: 'fa-shuffle',
    defaultTitle: 'Put the words in the correct order',
    hint: 'ex.hint.wordOrder',
  },
  {
    value: 'listening',
    group: 'listening',
    label: 'ex.type.listening',
    icon: 'fa-headphones',
    defaultTitle: 'Listen and choose the correct answer',
    hint: 'ex.hint.listening',
  },
  {
    value: 'speaking',
    group: 'listening',
    label: 'ex.type.speaking',
    icon: 'fa-microphone',
    defaultTitle: 'Speak about the topic',
    hint: 'ex.hint.speaking',
  },
  {
    value: 'choice',
    group: 'practice',
    label: 'ex.type.choice',
    icon: 'fa-list-check',
    defaultTitle: 'Read again and choose the correct answer',
    hint: 'ex.hint.choice',
  },
  {
    value: 'writing',
    group: 'practice',
    label: 'ex.type.writing',
    icon: 'fa-pen-nib',
    defaultTitle: 'Write your answer',
    hint: 'ex.hint.writing',
  },
];

export const DEFAULT_SETTINGS = {
  words: { showAudio: true, pictureGame: true },
  pairs: { shuffle: true },
  matching: { shuffle: true },
  story: { translation: true, dictionary: true },
  reading: { translation: true, dictionary: true, shuffle: false },
  trueFalse: { shuffle: false },
  scheme: {},
  inlineChoice: { shuffle: false },
  gaps: { wordBank: false },
  wordOrder: {},
  listening: { maxPlays: 0, showTranscript: true, shuffle: false },
  speaking: { timeLimit: 60, allowRetry: true },
  choice: { shuffle: false },
  writing: { minWords: 50, maxWords: 150 },
};

export function makeId(prefix = 'id') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function exerciseMeta(type) {
  return EXERCISE_TYPES.find((item) => item.value === type) ?? EXERCISE_TYPES[0];
}

function sampleQuestion() {
  return {
    id: makeId('question'),
    prompt: 'Write a question here.',
    options: ['First option', 'Second option', 'Third option'],
    correctIndex: 0,
  };
}

export function createExercise(type) {
  const meta = exerciseMeta(type);
  const base = {
    id: makeId('exercise'),
    type,
    title: meta.defaultTitle,
    description: '',
    instructions: '',
    points: 10,
    required: true,
    settings: { ...(DEFAULT_SETTINGS[type] ?? {}) },
  };

  switch (type) {
    case 'words':
      return {
        ...base,
        words: [
          { id: makeId('word'), word: 'sequel', meaning: 'a new game or film that continues a story', translation: '', pronunciation: '' },
        ],
      };
    case 'pairs':
      return {
        ...base,
        cards: [
          { id: makeId('card'), text: 'What is your favourite game or film? Why?' },
          { id: makeId('card'), text: 'Talk about something you have waited for a long time.' },
          { id: makeId('card'), text: 'Describe the last trailer you watched.' },
        ],
      };
    case 'matching':
      return {
        ...base,
        pairs: [
          { id: makeId('pair'), left: 'sequel', right: 'a continuation of a story' },
          { id: makeId('pair'), left: 'trailer', right: 'a short preview video' },
          { id: makeId('pair'), left: 'console', right: 'a gaming machine' },
        ],
      };
    case 'story':
      return {
        ...base,
        text: 'Write or paste the news story here.',
        translations: [],
      };
    case 'reading':
      return {
        ...base,
        text: 'Write or paste the reading text here.',
        translations: [],
        questions: [sampleQuestion()],
      };
    case 'trueFalse':
      return {
        ...base,
        statements: [
          { id: makeId('statement'), text: 'Write a statement here.', answer: true },
        ],
      };
    case 'choice':
      return {
        ...base,
        audioDataUrl: '',
        transcript: '',
        questions: [sampleQuestion()],
      };
    case 'listening':
      return {
        ...base,
        audioDataUrl: '',
        audioName: '',
        transcript: '',
        questions: [sampleQuestion()],
      };
    case 'scheme':
      return {
        ...base,
        points: 0,
        required: false,
        body: 'Present perfect: have / has + past participle.\nThe past is connected to now.\n\nPast simple: a finished time in the past.',
      };
    case 'inlineChoice':
      return {
        ...base,
        items: [
          {
            id: makeId('item'),
            sentence: 'Write a sentence with ___ for the gap.',
            options: ['first option', 'second option'],
            correctIndex: 0,
          },
        ],
      };
    case 'gaps':
      return {
        ...base,
        items: [
          {
            id: makeId('item'),
            sentence: 'Write a sentence with ___ for the gap.',
            answer: 'answer',
          },
        ],
      };
    case 'wordOrder':
      return {
        ...base,
        items: [
          { id: makeId('item'), sentence: 'Fans have waited for the sequel since 2013.' },
        ],
      };
    case 'speaking':
      return {
        ...base,
        prompt: 'Talk about a game, film or book you are waiting for. Why are you excited about it?',
        tips: ['Use the present perfect at least twice.', 'Speak for about one minute.'],
      };
    case 'writing':
      return {
        ...base,
        prompt: 'Write a short message to a friend about a new game or film you want to see.',
        sample: '',
      };
    default:
      return base;
  }
}

/**
 * Section types: 'lesson' is gone through in class; 'homework' is given to
 * students as an assignment (Assign Homework) and is not shown with the lesson.
 */
export const SECTION_KINDS = [
  { value: 'lesson', label: 'ex.kind.lesson', icon: 'fa-chalkboard' },
  { value: 'homework', label: 'ex.kind.homework', icon: 'fa-house-laptop' },
];

export function createSection(index = 1, kind = 'lesson') {
  return {
    id: makeId('section'),
    kind: kind === 'homework' ? 'homework' : 'lesson',
    title: kind === 'homework' ? 'Homework' : `Section ${index}`,
    description: '',
    exercises: [],
  };
}

export function normalizeExercise(exercise) {
  const meta = exerciseMeta(exercise?.type);
  if (exercise?.type === 'pairs' && !Array.isArray(exercise.cards)) {
    // Older flip-card exercises stored word / meaning pairs: turn each pair into one card.
    exercise = {
      ...exercise,
      cards: (exercise.pairs ?? []).map((pair) => ({
        id: pair.id,
        text: [pair.word, pair.meaning].filter(Boolean).join(' — '),
      })),
    };
  }
  return {
    instructions: '',
    points: exercise?.type === 'scheme' ? 0 : 10,
    required: exercise?.type !== 'scheme',
    ...exercise,
    title: exercise?.title ?? meta.defaultTitle,
    settings: { ...(DEFAULT_SETTINGS[exercise?.type] ?? {}), ...(exercise?.settings ?? {}) },
  };
}

export function normalizeMaterial(material) {
  if (!material) return null;
  const sections = Array.isArray(material.sections) ? material.sections : [];
  return {
    ...material,
    kind: material.kind ?? 'lesson',
    status: material.status ?? 'draft',
    sections: sections.map((section) => ({
      ...section,
      kind: section.kind === 'homework' ? 'homework' : 'lesson',
      description: section.description ?? '',
      exercises: (Array.isArray(section.exercises) ? section.exercises : []).map(normalizeExercise),
    })),
  };
}

/** Deep copy that gives every nested object with an `id` a fresh id. */
export function cloneWithNewIds(value) {
  if (Array.isArray(value)) return value.map(cloneWithNewIds);
  if (value && typeof value === 'object') {
    const next = {};
    Object.entries(value).forEach(([key, item]) => {
      next[key] = key === 'id' && typeof item === 'string'
        ? makeId(item.split('-')[0] || 'id')
        : cloneWithNewIds(item);
    });
    return next;
  }
  return value;
}

export function moveItem(list, from, to) {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function plural(count, word, t) {
  return t(`ex.count.${word}`, { count });
}

/** One line under an exercise in the builder ("3 words · 1 picture"). */
export function exerciseSummary(exercise, t = defaultT) {
  switch (exercise?.type) {
    case 'words': {
      const pictures = (exercise.words ?? []).filter((item) => item.image?.url).length;
      return plural(exercise.words?.length ?? 0, 'word', t) + (pictures ? ` · ${plural(pictures, 'picture', t)}` : '');
    }
    case 'pairs':
      return plural(exercise.cards?.length ?? 0, 'card', t);
    case 'matching':
      return plural(exercise.pairs?.length ?? 0, 'pair', t);
    case 'story':
      return `${plural(String(exercise.text ?? '').split(/\s+/).filter(Boolean).length, 'word', t)} · ${plural(exercise.translations?.length ?? 0, 'translation', t)}`;
    case 'reading':
      return `${plural(String(exercise.text ?? '').split(/\s+/).filter(Boolean).length, 'word', t)} · ${plural(exercise.questions?.length ?? 0, 'question', t)}`;
    case 'trueFalse':
      return plural(exercise.statements?.length ?? 0, 'statement', t);
    case 'choice':
      return plural(exercise.questions?.length ?? 0, 'question', t);
    case 'listening':
      return `${exercise.audioDataUrl ? t('ex.sum.audioFile') : exercise.transcript ? t('ex.sum.transcript') : t('ex.sum.noAudio')} · ${plural(exercise.questions?.length ?? 0, 'question', t)}`;
    case 'scheme':
      return t('ex.sum.grammar');
    case 'inlineChoice':
    case 'gaps':
    case 'wordOrder':
      return plural(exercise.items?.length ?? 0, 'sentence', t);
    case 'speaking':
      return `${t('ex.sum.recorded')} · ${exercise.settings?.timeLimit ? t('ex.sum.seconds', { n: exercise.settings.timeLimit }) : t('ex.sum.noLimit')}`;
    case 'writing':
      return `${t('ex.sum.freeText')} · ${t('ex.sum.wordRange', { min: exercise.settings?.minWords ?? 0, max: exercise.settings?.maxWords ?? '∞' })}`;
    default:
      return '';
  }
}

function emptyText(value) {
  return !String(value ?? '').trim();
}

function questionIssues(questions = [], t = defaultT) {
  const issues = [];
  if (!questions.length) issues.push(t('exv.oneQuestion'));
  if (questions.some((item) => emptyText(item.prompt))) issues.push(t('exv.emptyQuestions'));
  if (questions.some((item) => (item.options ?? []).filter((option) => !emptyText(option)).length < 2)) {
    issues.push(t('exv.twoOptions'));
  }
  return issues;
}

/** Returns a list of problems that would confuse a student. Empty list means ready. */
export function validateExercise(exercise, t = defaultT) {
  const issues = [];
  if (emptyText(exercise?.title)) issues.push(t('exv.title'));
  switch (exercise?.type) {
    case 'words':
      if (!exercise.words?.length) issues.push(t('exv.oneWord'));
      if (exercise.words?.some((item) => emptyText(item.word))) issues.push(t('exv.emptyWords'));
      break;
    case 'pairs':
      if (!exercise.cards?.length) issues.push(t('exv.oneCard'));
      if (exercise.cards?.some((item) => emptyText(item.text))) issues.push(t('exv.emptyCards'));
      break;
    case 'matching':
      if ((exercise.pairs?.length ?? 0) < 2) issues.push(t('exv.twoPairs'));
      if (exercise.pairs?.some((item) => emptyText(item.left) || emptyText(item.right))) issues.push(t('exv.incompletePairs'));
      break;
    case 'story':
      if (emptyText(exercise.text)) issues.push(t('exv.storyText'));
      break;
    case 'reading':
      if (emptyText(exercise.text)) issues.push(t('exv.readingText'));
      issues.push(...questionIssues(exercise.questions, t));
      break;
    case 'trueFalse':
      if (!exercise.statements?.length) issues.push(t('exv.oneStatement'));
      if (exercise.statements?.some((item) => emptyText(item.text))) issues.push(t('exv.emptyStatements'));
      break;
    case 'choice':
      issues.push(...questionIssues(exercise.questions, t));
      break;
    case 'listening':
      if (!exercise.audioDataUrl && emptyText(exercise.transcript)) issues.push(t('exv.audio'));
      issues.push(...questionIssues(exercise.questions, t));
      break;
    case 'scheme':
      if (emptyText(exercise.body)) issues.push(t('exv.schemeText'));
      break;
    case 'inlineChoice':
      if (!exercise.items?.length) issues.push(t('exv.oneSentence'));
      if (exercise.items?.some((item) => !String(item.sentence ?? '').includes('___'))) issues.push(t('exv.markGap'));
      break;
    case 'gaps':
      if (!exercise.items?.length) issues.push(t('exv.oneSentence'));
      if (exercise.items?.some((item) => !String(item.sentence ?? '').includes('___'))) issues.push(t('exv.markGap'));
      if (exercise.items?.some((item) => emptyText(item.answer))) issues.push(t('exv.gapAnswer'));
      break;
    case 'wordOrder':
      if (!exercise.items?.length) issues.push(t('exv.oneSentence'));
      if (exercise.items?.some((item) => String(item.sentence ?? '').trim().split(/\s+/).length < 2)) issues.push(t('exv.twoWords'));
      break;
    case 'speaking':
    case 'writing':
      if (emptyText(exercise.prompt)) issues.push(t('exv.task'));
      break;
    default:
      break;
  }
  return issues;
}

export function normalizeAnswer(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    // Letters of any alphabet count (Cyrillic gap answers used to never match).
    .replace(/[^\p{L}\p{N}'\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function answerVariants(answer) {
  return String(answer ?? '')
    .split('|')
    .map(normalizeAnswer)
    .filter(Boolean);
}

export function isAnswerCorrect(value, answer) {
  const normalized = normalizeAnswer(value);
  return normalized.length > 0 && answerVariants(answer).includes(normalized);
}

export function speakText(text) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(String(text ?? ''));
  utterance.lang = 'en-US';
  utterance.rate = 0.92;
  utterance.pitch = 1;
  window.speechSynthesis.speak(utterance);
  return true;
}
