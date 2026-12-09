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

export function cloneSampleSections() {
  return JSON.parse(JSON.stringify(GTA_SAMPLE_SECTIONS));
}

const GTA_SAMPLE_SECTIONS = [
  {
    id: 'gta-section-1',
    title: 'GTA VI: the wait is almost over',
    description: 'Read, listen and practise the vocabulary of game news.',
    exercises: [
      {
        id: 'gta-words',
        type: 'words',
        title: 'Study the words: game news',
        description: 'Listen to each word and read its meaning.',
        words: [
          { id: 'gta-word-1', word: 'sequel', meaning: 'a new game or film that continues the story' },
          { id: 'gta-word-2', word: 'trailer', meaning: 'a short video that shows a film or game' },
          { id: 'gta-word-3', word: 'release date', meaning: 'the day a game, film or product becomes available' },
          { id: 'gta-word-4', word: 'pre-order', meaning: 'to buy something before it is released' },
          { id: 'gta-word-5', word: 'console', meaning: 'a machine used to play video games' },
          { id: 'gta-word-6', word: 'delay', meaning: 'a change that makes something happen later' },
          { id: 'gta-word-7', word: 'fan', meaning: 'a person who likes something very much' },
          { id: 'gta-word-8', word: 'launch', meaning: 'the start of a new product or game' },
        ],
      },
      {
        id: 'gta-pairs',
        type: 'pairs',
        title: 'Flip a card and talk about it',
        description: 'Tap a card to see the question and answer it out loud. Tap it again to turn it back.',
        cards: [
          { id: 'gta-card-1', text: 'Is there a sequel you have waited for? Which one?' },
          { id: 'gta-card-2', text: 'Have you ever pre-ordered a game, a book or a ticket?' },
          { id: 'gta-card-3', text: 'Do you watch trailers before you play a game or see a film?' },
          { id: 'gta-card-4', text: 'Would you take a day off for a game launch? Why or why not?' },
          { id: 'gta-card-5', text: 'What do you do when a release date is delayed?' },
          { id: 'gta-card-6', text: 'Which console or device do you use to play games?' },
        ],
      },
      {
        id: 'gta-story',
        type: 'story',
        title: 'Read the news story',
        description: 'Tap any word for a translation. Use the speaker to hear it, and save new words to your dictionary.',
        text:
          'Grand Theft Auto VI is one of the most anticipated games in the world. Fans have waited for the sequel since 2013. The first trailer came out in December 2023 and got 93 million views in 24 hours. In November 2025, Rockstar moved the release date to November 19, 2026. The game comes out on a Thursday. Tyler has already pre-ordered the game and taken Thursday off. Mia has not played a video game since she was twelve, but she watched the second trailer last year when her brother sent it to her.',
        translations: [
          { id: 'gta-tr-1', word: 'anticipated', translation: 'ожидаемый' },
          { id: 'gta-tr-2', word: 'fans', translation: 'фанаты' },
          { id: 'gta-tr-3', word: 'waited', translation: 'ждали' },
          { id: 'gta-tr-4', word: 'sequel', translation: 'сиквел, продолжение' },
          { id: 'gta-tr-5', word: 'trailer', translation: 'трейлер' },
          { id: 'gta-tr-6', word: 'views', translation: 'просмотры' },
          { id: 'gta-tr-7', word: 'moved', translation: 'перенесли' },
          { id: 'gta-tr-8', word: 'release date', translation: 'дата выхода' },
          { id: 'gta-tr-9', word: 'pre-ordered', translation: 'оформил предзаказ' },
          { id: 'gta-tr-10', word: 'watched', translation: 'смотрела' },
          { id: 'gta-tr-11', word: 'console', translation: 'игровая консоль' },
          { id: 'gta-tr-12', word: 'game', translation: 'игра' },
        ],
      },
      {
        id: 'gta-true-false',
        type: 'trueFalse',
        title: 'Read and mark true or false',
        description: 'Read the story again and choose True or False.',
        statements: [
          { id: 'gta-tf-1', text: 'GTA VI comes out on a Thursday.', answer: true },
          { id: 'gta-tf-2', text: 'The first trailer came out in November 2025.', answer: false },
          { id: 'gta-tf-3', text: 'Tyler has already pre-ordered the game.', answer: true },
          { id: 'gta-tf-4', text: 'Mia has played many video games recently.', answer: false },
        ],
      },
      {
        id: 'gta-reading-choice',
        type: 'choice',
        title: 'Read again and choose the correct answer',
        description: 'Choose one answer for each question.',
        audioDataUrl: '',
        transcript: '',
        questions: [
          {
            id: 'gta-rc-1',
            prompt: 'How long have fans waited for this sequel?',
            options: ['three years', 'thirteen years', 'thirty years'],
            correctIndex: 1,
          },
          {
            id: 'gta-rc-2',
            prompt: 'When did the first trailer come out?',
            options: ['in December 2023', 'in November 2025', 'in May 2025'],
            correctIndex: 0,
          },
          {
            id: 'gta-rc-3',
            prompt: 'When is the new release date?',
            options: ['November 19, 2026', 'November 19, 2025', 'December 19, 2026'],
            correctIndex: 0,
          },
        ],
      },
      {
        id: 'gta-listening',
        type: 'listening',
        title: 'Listen to Mia and Tyler',
        description: 'Listen to the conversation and choose the correct answer.',
        audioDataUrl: '',
        transcript:
          'Mia: Tyler, are you ready for Thursday? Tyler: I have been ready for years. I have pre-ordered the game and taken the day off. Mia: You took a day off for a video game? Tyler: It is not just a video game. Fans have waited since 2013. Mia: I know. I watched the second trailer last year when my brother sent it to me. Tyler: So are you going to play it? Mia: I have not played a video game since I was twelve, but I might try this one.',
        questions: [
          {
            id: 'gta-l-1',
            prompt: 'What has Tyler already done?',
            options: [
              'He has pre-ordered the game and taken Thursday off.',
              "He has played the game at a friend's place.",
              'He has bought a new console and a new TV.',
            ],
            correctIndex: 0,
          },
          {
            id: 'gta-l-2',
            prompt: 'When did Mia watch the second trailer?',
            options: ['last year', 'last month', 'last week'],
            correctIndex: 0,
          },
          {
            id: 'gta-l-3',
            prompt: 'How long has Mia not played a video game?',
            options: ['since she was seven', 'since she was twelve', 'since last year'],
            correctIndex: 1,
          },
        ],
      },
    ],
  },
  {
    id: 'gta-section-2',
    title: 'Grammar: still waiting or already over?',
    description: 'Present perfect connects the past to now. Past simple describes a finished time.',
    exercises: [
      {
        id: 'gta-scheme',
        type: 'scheme',
        title: 'Study the scheme: have waited or waited?',
        description: 'Read the rule and the time words that help you choose.',
        body:
          'Present perfect: have / has + past participle\n• The past is connected to now.\n• Time words: since, for, already, yet, so far.\n• Example: Fans have waited since 2013.\n\nPast simple: verb + -ed or an irregular form\n• A finished time in the past.\n• Time words: yesterday, last year, in 2013, ago.\n• Example: The first trailer came out in December 2023.',
      },
      {
        id: 'gta-inline-choice',
        type: 'inlineChoice',
        title: 'Choose the correct option: present perfect or past simple?',
        description: "It's Monday, November 16, 2026. GTA VI comes out on Thursday.",
        items: [
          {
            id: 'gta-ic-1',
            sentence: 'Grand Theft Auto V ___ on September 17, 2013.',
            options: ['came out', 'has come out'],
            correctIndex: 0,
          },
          {
            id: 'gta-ic-2',
            sentence: 'Fans ___ for the next game since 2013, and they are still waiting.',
            options: ['waited', 'have waited'],
            correctIndex: 1,
          },
          {
            id: 'gta-ic-3',
            sentence: 'In December 2023, the first trailer ___ 93 million views on YouTube in 24 hours.',
            options: ['got', 'has got'],
            correctIndex: 0,
          },
          {
            id: 'gta-ic-4',
            sentence: 'Since that first trailer, Rockstar ___ the game twice.',
            options: ['delayed', 'has delayed'],
            correctIndex: 1,
          },
          {
            id: 'gta-ic-5',
            sentence: 'In November 2025, the company ___ the release date to November 19, 2026.',
            options: ['moved', 'has moved'],
            correctIndex: 0,
          },
          {
            id: 'gta-ic-6',
            sentence: "It's only Monday, so the game ___ yet.",
            options: ["didn't come out", "hasn't come out"],
            correctIndex: 1,
          },
          {
            id: 'gta-ic-7',
            sentence: 'Tyler is ready for Thursday: he ___ the game.',
            options: ['pre-ordered', 'has pre-ordered'],
            correctIndex: 1,
          },
          {
            id: 'gta-ic-8',
            sentence: 'Mia ___ the second trailer last year, when her brother sent it to her.',
            options: ['watched', 'has watched'],
            correctIndex: 0,
          },
        ],
      },
      {
        id: 'gta-gaps',
        type: 'gaps',
        title: 'Fill in the gaps: present perfect or past simple? Use the verbs in parentheses',
        description: 'Type the correct form. Press Check answers when you are ready.',
        items: [
          { id: 'gta-gap-1', sentence: 'Tyler ___ (buy) his console in 2021.', answer: 'bought' },
          { id: 'gta-gap-2', sentence: '___ (he / have) it since then, and it still works well.', answer: 'has he had' },
          { id: 'gta-gap-3', sentence: 'Mia and Tyler ___ (meet) three years ago, at a friend\u2019s birthday party.', answer: 'met' },
          { id: 'gta-gap-4', sentence: '___ (they / be) roommates for two years now.', answer: 'have they been' },
          { id: 'gta-gap-5', sentence: 'Mia ___ (not / play) a video game since she was twelve.', answer: 'has not played|hasn\u2019t played' },
          { id: 'gta-gap-6', sentence: 'Last March, Tyler ___ (take) a day off for another game launch.', answer: 'took' },
          { id: 'gta-gap-7', sentence: 'So far this year, ___ (he / pre-order) three games.', answer: 'he has pre-ordered' },
          { id: 'gta-gap-8', sentence: 'Last night, he ___ (watch) the trailer two more times.', answer: 'watched' },
        ],
      },
    ],
  },
  {
    id: 'gta-section-3',
    title: 'Your turn: talk and write about it',
    description: 'Use the new words and the present perfect in your own answers.',
    exercises: [
      {
        id: 'gta-matching',
        type: 'matching',
        title: 'Match the phrases with their meanings',
        description: 'Choose the right meaning for each phrase.',
        settings: { shuffle: true },
        pairs: [
          { id: 'gta-m-1', left: 'take a day off', right: 'not go to work for one day' },
          { id: 'gta-m-2', left: 'come out', right: 'become available to buy' },
          { id: 'gta-m-3', left: 'can\u2019t wait', right: 'be very excited about something' },
          { id: 'gta-m-4', left: 'so far', right: 'until now' },
        ],
      },
      {
        id: 'gta-word-order',
        type: 'wordOrder',
        title: 'Put the words in the correct order',
        description: 'Tap the words to build the sentence.',
        items: [
          { id: 'gta-wo-1', sentence: 'Tyler has already pre-ordered the game.' },
          { id: 'gta-wo-2', sentence: 'Mia watched the trailer last year.' },
          { id: 'gta-wo-3', sentence: 'Fans have waited since 2013.' },
        ],
      },
      {
        id: 'gta-speaking',
        type: 'speaking',
        title: 'Talk about something you are waiting for',
        description: 'Record a short answer.',
        settings: { timeLimit: 90, allowRetry: true },
        prompt: 'Is there a game, film or book you have waited for a long time? How long have you waited, and what have you already done to get ready?',
        tips: ['Use the present perfect: I have waited…, I have already…', 'Use the past simple for finished time: Last year I…'],
      },
      {
        id: 'gta-writing',
        type: 'writing',
        title: 'Write a message to Tyler',
        description: 'Answer in 50 to 120 words.',
        settings: { minWords: 50, maxWords: 120 },
        prompt: 'Tyler has taken Thursday off to play GTA VI. Write him a message: are you excited about the game too? What have you heard about it?',
        sample: '',
      },
    ],
  },
];
