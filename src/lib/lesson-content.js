export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export const EXERCISE_GROUPS = [
  { id: 'vocabulary', label: 'Vocabulary' },
  { id: 'reading', label: 'Reading' },
  { id: 'grammar', label: 'Grammar' },
  { id: 'listening', label: 'Listening & speaking' },
  { id: 'practice', label: 'Practice' },
];

export const EXERCISE_TYPES = [
  {
    value: 'words',
    group: 'vocabulary',
    label: 'Study the words',
    icon: 'fa-book-open',
    defaultTitle: 'Study the words',
    hint: 'Word + meaning + pronunciation',
  },
  {
    value: 'pairs',
    group: 'listening',
    label: 'Flip cards: speaking topics',
    icon: 'fa-clone',
    defaultTitle: 'Flip a card and talk about it',
    hint: 'Cards with a question mark that flip to show a question or topic to talk about',
  },
  {
    value: 'matching',
    group: 'vocabulary',
    label: 'Matching',
    icon: 'fa-arrows-left-right',
    defaultTitle: 'Match the words with their meanings',
    hint: 'Two lists, the student connects each pair',
  },
  {
    value: 'story',
    group: 'reading',
    label: 'Read the news story',
    icon: 'fa-newspaper',
    defaultTitle: 'Read the news story',
    hint: 'Select any word for translation, audio and dictionary',
  },
  {
    value: 'reading',
    group: 'reading',
    label: 'Reading',
    icon: 'fa-book-open-reader',
    defaultTitle: 'Read the text and answer the questions',
    hint: 'A text with comprehension questions',
  },
  {
    value: 'trueFalse',
    group: 'reading',
    label: 'True or false',
    icon: 'fa-circle-check',
    defaultTitle: 'Read and mark true or false',
    hint: 'Statements with True / False buttons',
  },
  {
    value: 'scheme',
    group: 'grammar',
    label: 'Grammar scheme',
    icon: 'fa-diagram-project',
    defaultTitle: 'Study the scheme',
    hint: 'Grammar explanation with examples',
  },
  {
    value: 'inlineChoice',
    group: 'grammar',
    label: 'Choose the option in a sentence',
    icon: 'fa-arrow-pointer',
    defaultTitle: 'Choose the correct option',
    hint: 'A gap in a sentence with two or more options',
  },
  {
    value: 'gaps',
    group: 'grammar',
    label: 'Fill in the blanks',
    icon: 'fa-keyboard',
    defaultTitle: 'Fill in the gaps',
    hint: 'Type the missing word or phrase',
  },
  {
    value: 'wordOrder',
    group: 'grammar',
    label: 'Word order',
    icon: 'fa-shuffle',
    defaultTitle: 'Put the words in the correct order',
    hint: 'Build a sentence from shuffled words',
  },
  {
    value: 'listening',
    group: 'listening',
    label: 'Listening',
    icon: 'fa-headphones',
    defaultTitle: 'Listen and choose the correct answer',
    hint: 'Audio file or transcript with questions',
  },
  {
    value: 'speaking',
    group: 'listening',
    label: 'Speaking',
    icon: 'fa-microphone',
    defaultTitle: 'Speak about the topic',
    hint: 'The student records an answer',
  },
  {
    value: 'choice',
    group: 'practice',
    label: 'Multiple choice',
    icon: 'fa-list-check',
    defaultTitle: 'Read again and choose the correct answer',
    hint: 'Questions with one correct option',
  },
  {
    value: 'writing',
    group: 'practice',
    label: 'Writing',
    icon: 'fa-pen-nib',
    defaultTitle: 'Write your answer',
    hint: 'A free-text answer with a word limit',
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
  { value: 'lesson', label: 'Lesson', icon: 'fa-chalkboard' },
  { value: 'homework', label: 'Homework', icon: 'fa-house-laptop' },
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

function plural(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export function exerciseSummary(exercise) {
  switch (exercise?.type) {
    case 'words': {
      const pictures = (exercise.words ?? []).filter((item) => item.image?.url).length;
      return plural(exercise.words?.length ?? 0, 'word') + (pictures ? ` · ${plural(pictures, 'picture')}` : '');
    }
    case 'pairs':
      return plural(exercise.cards?.length ?? 0, 'card');
    case 'matching':
      return plural(exercise.pairs?.length ?? 0, 'pair');
    case 'story':
      return `${String(exercise.text ?? '').split(/\s+/).filter(Boolean).length} words · ${plural(exercise.translations?.length ?? 0, 'translation')}`;
    case 'reading':
      return `${String(exercise.text ?? '').split(/\s+/).filter(Boolean).length} words · ${plural(exercise.questions?.length ?? 0, 'question')}`;
    case 'trueFalse':
      return plural(exercise.statements?.length ?? 0, 'statement');
    case 'choice':
      return plural(exercise.questions?.length ?? 0, 'question');
    case 'listening':
      return `${exercise.audioDataUrl ? 'Audio file' : exercise.transcript ? 'Transcript audio' : 'No audio'} · ${plural(exercise.questions?.length ?? 0, 'question')}`;
    case 'scheme':
      return 'Grammar explanation';
    case 'inlineChoice':
    case 'gaps':
    case 'wordOrder':
      return plural(exercise.items?.length ?? 0, 'sentence');
    case 'speaking':
      return `Recorded answer · ${exercise.settings?.timeLimit ? `${exercise.settings.timeLimit}s` : 'no time limit'}`;
    case 'writing':
      return `Free text · ${exercise.settings?.minWords ?? 0}–${exercise.settings?.maxWords ?? '∞'} words`;
    default:
      return '';
  }
}

function emptyText(value) {
  return !String(value ?? '').trim();
}

function questionIssues(questions = []) {
  const issues = [];
  if (!questions.length) issues.push('Add at least one question.');
  if (questions.some((item) => emptyText(item.prompt))) issues.push('Some questions are empty.');
  if (questions.some((item) => (item.options ?? []).filter((option) => !emptyText(option)).length < 2)) {
    issues.push('Every question needs at least two options.');
  }
  return issues;
}

/** Returns a list of problems that would confuse a student. Empty list means ready. */
export function validateExercise(exercise) {
  const issues = [];
  if (emptyText(exercise?.title)) issues.push('Add an exercise title.');
  switch (exercise?.type) {
    case 'words':
      if (!exercise.words?.length) issues.push('Add at least one word.');
      if (exercise.words?.some((item) => emptyText(item.word))) issues.push('Some words are empty.');
      break;
    case 'pairs':
      if (!exercise.cards?.length) issues.push('Add at least one card.');
      if (exercise.cards?.some((item) => emptyText(item.text))) issues.push('Some cards are empty.');
      break;
    case 'matching':
      if ((exercise.pairs?.length ?? 0) < 2) issues.push('Add at least two pairs.');
      if (exercise.pairs?.some((item) => emptyText(item.left) || emptyText(item.right))) issues.push('Some pairs are incomplete.');
      break;
    case 'story':
      if (emptyText(exercise.text)) issues.push('Add the story text.');
      break;
    case 'reading':
      if (emptyText(exercise.text)) issues.push('Add the reading text.');
      issues.push(...questionIssues(exercise.questions));
      break;
    case 'trueFalse':
      if (!exercise.statements?.length) issues.push('Add at least one statement.');
      if (exercise.statements?.some((item) => emptyText(item.text))) issues.push('Some statements are empty.');
      break;
    case 'choice':
      issues.push(...questionIssues(exercise.questions));
      break;
    case 'listening':
      if (!exercise.audioDataUrl && emptyText(exercise.transcript)) issues.push('Upload audio or add a transcript.');
      issues.push(...questionIssues(exercise.questions));
      break;
    case 'scheme':
      if (emptyText(exercise.body)) issues.push('Add the scheme text.');
      break;
    case 'inlineChoice':
      if (!exercise.items?.length) issues.push('Add at least one sentence.');
      if (exercise.items?.some((item) => !String(item.sentence ?? '').includes('___'))) issues.push('Mark the gap with ___ in every sentence.');
      break;
    case 'gaps':
      if (!exercise.items?.length) issues.push('Add at least one sentence.');
      if (exercise.items?.some((item) => !String(item.sentence ?? '').includes('___'))) issues.push('Mark the gap with ___ in every sentence.');
      if (exercise.items?.some((item) => emptyText(item.answer))) issues.push('Some gaps have no answer.');
      break;
    case 'wordOrder':
      if (!exercise.items?.length) issues.push('Add at least one sentence.');
      if (exercise.items?.some((item) => String(item.sentence ?? '').trim().split(/\s+/).length < 2)) issues.push('Each sentence needs at least two words.');
      break;
    case 'speaking':
    case 'writing':
      if (emptyText(exercise.prompt)) issues.push('Add a task for the student.');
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
