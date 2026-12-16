'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { MediaGallery } from '@/components/media/MediaView';
import { isAnswerCorrect, normalizeAnswer, speakText } from '@/lib/lesson-content';
import { useI18n } from '@/components/I18nProvider';
import { defaultT } from '@/lib/i18n/messages';

/**
 * Student mode. When a provider is present (Student Cabinet), answers live in
 * the attempt and are saved to the server; without it (builder and catalog
 * previews) every exercise keeps its own local state as before.
 *   answers:      { [exerciseId]: { a, checked, text, submitted, audio } }
 *   update(exerciseId, field, valueOrUpdater, initial)
 *   locked:       everything is read-only (finished lesson, submitted work, teacher review)
 *   lockAnswers:  an answer cannot be changed once given (results count the first answer)
 *   saveWord(word): adds a word to the student's dictionary
 *   writingNote:  text shown after a writing answer is saved
 *   showFeedback: false hides right/wrong marks and correct answers (homework before
 *                 the teacher's settings allow them); answers stay changeable
 *   gradeAll:     gaps are graded as typed, without "Check answers" (homework)
 *   renderExerciseExtra(exercise): extra block under an exercise (teacher review, comments)
 */
export const LessonAttemptContext = createContext(null);

const EMPTY = Object.freeze({});

function useAttempt() {
  return useContext(LessonAttemptContext);
}

/** Like useState, but stored in the attempt when the player runs for a student. */
function useExerciseValue(exerciseId, field, initial) {
  const attempt = useContext(LessonAttemptContext);
  const [local, setLocal] = useState(initial);
  const stored = attempt?.answers?.[exerciseId]?.[field];
  const update = attempt?.update;
  const setStored = useCallback(
    (value) => update?.(exerciseId, field, value, initial),
    // `initial` is a constant per call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [update, exerciseId, field],
  );
  if (!attempt) return [local, setLocal];
  return [stored === undefined ? initial : stored, setStored];
}

/** Whether right/wrong marks and correct answers may be shown. */
function useFeedback() {
  const attempt = useAttempt();
  return attempt?.showFeedback !== false;
}

/** Disabled state for one answer control. */
function useAnswerLock() {
  const attempt = useAttempt();
  return useCallback(
    (answered) => Boolean(attempt?.locked || (attempt?.lockAnswers && answered)),
    [attempt?.locked, attempt?.lockAnswers],
  );
}

function SaveWordButton({ item }) {
  const { t } = useI18n();
  const attempt = useAttempt();
  const [state, setState] = useState('');
  if (!attempt?.saveWord) return null;
  async function save() {
    setState('saving');
    try {
      const result = await attempt.saveWord({
        word: item.word,
        translation: item.translation ?? '',
        meaning: item.meaning ?? '',
        pronunciation: item.pronunciation ?? '',
        imageUrl: item.image?.url ?? '',
      });
      setState(result?.existed ? 'exists' : 'saved');
    } catch {
      setState('error');
    }
  }
  return (
    <button
      type="button"
      className={`flow-st-save-word ${state === 'saved' || state === 'exists' ? 'done' : ''}`}
      onClick={save}
      disabled={state === 'saving' || state === 'saved' || state === 'exists'}
      title={state === 'exists' ? t('lp.inWords') : state === 'saved' ? t('lp.addedWords') : t('lp.addWords')}
      aria-label={t('lp.addWordTo', { word: item.word })}
    >
      <i className={`fa-${state === 'saved' || state === 'exists' ? 'solid' : 'regular'} fa-bookmark`} aria-hidden="true"></i>
      {state === 'error' && <span className="ms-1 small">{t('lp.retry')}</span>}
    </button>
  );
}

function percent(part, total) {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

function Score({ answered, correct, total }) {
  const { t } = useI18n();
  const feedback = useFeedback();
  const incorrect = Math.max(answered - correct, 0);
  if (!feedback) {
    return (
      <div className="flow-exercise-score" aria-live="polite">
        <div className="flow-exercise-score-labels">
          <span className="text-secondary">{t('lp.answeredOf', { answered, total })}</span>
        </div>
        <div className="flow-exercise-score-bar" aria-hidden="true">
          <span className="answered" style={{ width: `${percent(answered, total || answered)}%` }}></span>
        </div>
      </div>
    );
  }
  const base = total || answered;
  return (
    <div className="flow-exercise-score" aria-live="polite">
      <div className="flow-exercise-score-labels">
        <span className="correct">{t('lp.correctPct', { n: percent(correct, answered) })}</span>
        <span className="incorrect">{t('lp.incorrectPct', { n: percent(incorrect, answered) })}</span>
      </div>
      <div className="flow-exercise-score-bar" aria-hidden="true">
        <span className="correct" style={{ width: `${percent(correct, base)}%` }}></span>
        <span className="incorrect" style={{ width: `${percent(incorrect, base)}%` }}></span>
      </div>
    </div>
  );
}

function shuffled(list) {
  return list
    .map((item) => ({ item, order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ item }) => item);
}

/** Option order per question: shuffled when enabled, otherwise natural order. */
function useOptionOrder(items, enabled) {
  return useMemo(() => {
    const result = {};
    (items ?? []).forEach((item) => {
      const indexes = (item.options ?? []).map((_, index) => index);
      result[item.id] = enabled ? shuffled(indexes) : indexes;
    });
    return result;
  }, [items, enabled]);
}

function SpeakerButton({ text, label: labelProp }) {
  const { t } = useI18n();
  const label = labelProp ?? t('lp.playPronunciation');
  return (
    <button
      type="button"
      className="flow-sound-button"
      aria-label={`${label}: ${text}`}
      title={label}
      onClick={() => speakText(text)}
    >
      <i className="fa-solid fa-volume-high" aria-hidden="true"></i>
    </button>
  );
}

function WordImage({ item, className = 'flow-study-word-image' }) {
  const [failed, setFailed] = useState(false);
  if (!item.image?.url || failed) return null;
  return (
    <img
      className={className}
      src={item.image.url}
      alt={item.image.alt || item.word || ''}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

function WordStudyCards({ words, showAudio }) {
  const withImages = words.some((item) => item.image?.url);
  return (
    <div className={`flow-word-study ${withImages ? 'with-images' : ''}`}>
      {words.map((item) => (
        <div className={`flow-study-word ${item.image?.url ? 'has-image' : ''}`} key={item.id}>
          <WordImage item={item} />
          <div className="flow-study-word-body">
            <div className="d-flex align-items-start justify-content-between gap-2">
              <span className="flow-study-word-title">{item.word}</span>
              <span className="d-inline-flex align-items-center gap-1">
                {showAudio && <SpeakerButton text={item.word} />}
                <SaveWordButton item={item} />
              </span>
            </div>
            {item.pronunciation && <div className="flow-study-word-pronunciation">{item.pronunciation}</div>}
            {item.meaning && <div className="flow-study-word-meaning">{item.meaning}</div>}
            {item.translation && <div className="flow-study-word-translation">{item.translation}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Picture game: pictures of the words in random order. The student names the word,
 * then a tap on the picture shows the word, its translation and its pronunciation.
 */
function WordPictureGame({ words }) {
  const { t } = useI18n();
  const deck = useMemo(() => words.filter((item) => item.image?.url), [words]);
  const [order, setOrder] = useState(() => shuffled(deck.map((item) => item.id)));
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setOrder(shuffled(deck.map((item) => item.id)));
    setIndex(0);
    setRevealed(false);
  }, [deck]);

  const current = deck.find((item) => item.id === order[index]) ?? deck[0];
  if (!current) return null;
  const last = index >= order.length - 1;

  function go(next) {
    setIndex(next);
    setRevealed(false);
  }

  function restart() {
    setOrder(shuffled(deck.map((item) => item.id)));
    go(0);
  }

  return (
    <div className="flow-word-game">
      <div className="d-flex align-items-center justify-content-between gap-2">
        <span className="flow-word-game-count">{t('lp.pictureOf', { n: Math.min(index + 1, order.length), total: order.length })}</span>
        <button type="button" className="btn btn-sm btn-link text-decoration-none" onClick={restart}>
          <i className="fa-solid fa-shuffle me-1" aria-hidden="true"></i>
          {t('lp.shuffle')}
        </button>
      </div>
      <button
        type="button"
        className={`flow-word-game-card ${revealed ? 'revealed' : ''}`}
        onClick={() => setRevealed((value) => !value)}
        aria-pressed={revealed}
        aria-label={revealed ? t('lp.answerHide', { word: current.word }) : t('lp.nameWordAria')}
      >
        <WordImage item={current} className="flow-word-game-image" />
        {!revealed && (
          <span className="flow-word-game-hint">
            <i className="fa-solid fa-hand-pointer me-1" aria-hidden="true"></i>
            {t('lp.nameWord')}
          </span>
        )}
      </button>
      <div className="flow-word-game-answer" aria-live="polite">
        {revealed ? (
          <>
            <div className="d-flex align-items-center gap-2">
              <span className="flow-study-word-title">{current.word}</span>
              <SpeakerButton text={current.word} />
            </div>
            {current.pronunciation && <div className="flow-study-word-pronunciation">{current.pronunciation}</div>}
            {current.translation && <div className="flow-study-word-translation">{current.translation}</div>}
            {!current.translation && current.meaning && <div className="flow-study-word-meaning">{current.meaning}</div>}
          </>
        ) : (
          <span className="text-secondary small">{t('lp.whatWord')}</span>
        )}
      </div>
      <div className="d-flex justify-content-between gap-2">
        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => go(index - 1)} disabled={index === 0}>
          <i className="fa-solid fa-arrow-left me-1" aria-hidden="true"></i>
          {t('common.back')}
        </button>
        {last ? (
          <button type="button" className="btn btn-sm btn-primary" onClick={restart}>
            <i className="fa-solid fa-rotate-right me-1" aria-hidden="true"></i>
            {t('lp.playAgain')}
          </button>
        ) : (
          <button type="button" className="btn btn-sm btn-primary" onClick={() => go(index + 1)}>
            {t('common.next')}
            <i className="fa-solid fa-arrow-right ms-1" aria-hidden="true"></i>
          </button>
        )}
      </div>
    </div>
  );
}

function WordStudy({ exercise }) {
  const { t } = useI18n();
  const words = exercise.words ?? [];
  const canPlay = exercise.settings?.pictureGame !== false && words.some((item) => item.image?.url);
  const [mode, setMode] = useState('study');
  const showGame = canPlay && mode === 'game';

  return (
    <div className="d-flex flex-column gap-3">
      {canPlay && (
        <div className="flow-mb-chips" role="tablist" aria-label={t('lp.mode')}>
          {[
            { id: 'study', icon: 'fa-book-open', label: t('ex.type.words') },
            { id: 'game', icon: 'fa-images', label: t('ps.pictureGame') },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={mode === item.id}
              className={`flow-mb-chip ${mode === item.id ? 'active' : ''}`}
              onClick={() => setMode(item.id)}
            >
              <i className={`fa-solid ${item.icon} me-1`} aria-hidden="true"></i>
              {item.label}
            </button>
          ))}
        </div>
      )}
      {showGame
        ? <WordPictureGame words={words} />
        : <WordStudyCards words={words} showAudio={exercise.settings?.showAudio !== false} />}
    </div>
  );
}

function FlipCards({ exercise }) {
  const { t } = useI18n();
  const [flipped, setFlipped] = useState({});
  const cards = useMemo(() => {
    const items = Array.isArray(exercise.cards)
      ? exercise.cards
      : (exercise.pairs ?? []).map((pair) => ({ id: pair.id, text: [pair.word, pair.meaning].filter(Boolean).join(' — ') }));
    const visible = items.filter((card) => String(card.text ?? '').trim());
    return exercise.settings?.shuffle === false ? visible : shuffled(visible);
  }, [exercise.cards, exercise.pairs, exercise.settings?.shuffle]);

  function toggle(id) {
    setFlipped((current) => ({ ...current, [id]: !current[id] }));
  }

  return (
    <div className="flow-pair-grid">
      {cards.map((card, index) => (
        <button
          type="button"
          className={`flow-flip-card ${flipped[card.id] ? 'flipped' : ''}`}
          key={card.id}
          aria-pressed={Boolean(flipped[card.id])}
          aria-label={flipped[card.id] ? card.text : t('lp.cardOpen', { n: index + 1 })}
          onClick={() => toggle(card.id)}
        >
          <span className="flow-flip-inner">
            <span className="flow-flip-face flow-flip-front">
              <span className="flow-flip-question-mark">?</span>
              <span className="flow-flip-number">{index + 1}</span>
            </span>
            <span className="flow-flip-face flow-flip-back">
              <span>{card.text}</span>
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

function NewsStory({ exercise, userId }) {
  const { t } = useI18n();
  const attempt = useAttempt();
  const [selected, setSelected] = useState(null);
  const [saved, setSaved] = useState('');
  const containerRef = useRef(null);
  const translationMap = useMemo(() => {
    const map = new Map();
    (exercise.translations ?? []).forEach((item) => {
      map.set(normalizeAnswer(item.word), item.translation);
    });
    return map;
  }, [exercise.translations]);

  const tokens = useMemo(() => String(exercise.text ?? '').split(/(\s+)/), [exercise.text]);
  useEffect(() => {
    if (!selected) return undefined;
    function closeOnOutside(event) {
      if (!event.target.closest?.('.flow-news-popover') && !event.target.closest?.('.flow-news-token')) setSelected(null);
    }
    function closeOnEscape(event) {
      if (event.key === 'Escape') setSelected(null);
    }
    document.addEventListener('mousedown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [selected]);

  const canTranslate = exercise.settings?.translation !== false;
  const canSave = exercise.settings?.dictionary !== false;

  if (!canTranslate) {
    return <p className="flow-news-text">{exercise.text}</p>;
  }

  async function saveWord(word, translation) {
    if (attempt?.saveWord) {
      try {
        await attempt.saveWord({ word, translation });
        setSaved(word);
      } catch {
        setSaved('');
      }
      window.setTimeout(() => setSaved(''), 1800);
      return;
    }
    const key = `flowedu_student_dictionary_${userId ?? 'guest'}`;
    let items = [];
    try {
      items = JSON.parse(localStorage.getItem(key) ?? '[]');
    } catch {
      items = [];
    }
    if (!Array.isArray(items)) items = [];
    if (!items.some((item) => normalizeAnswer(item.word) === normalizeAnswer(word))) {
      items.push({ word, translation, source: 'lesson', savedAt: new Date().toISOString() });
      localStorage.setItem(key, JSON.stringify(items));
    }
    setSaved(word);
    window.setTimeout(() => setSaved(''), 1800);
  }

  function openPopover(word, point) {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const width = Math.min(280, rect.width - 16);
    const left = Math.min(Math.max(point.x - rect.left - width / 2, 8), Math.max(rect.width - width - 8, 8));
    setSelected({
      word,
      wordKey: normalizeAnswer(word),
      translation: translationMap.get(normalizeAnswer(word)),
      left,
      top: Math.max(point.y - rect.top + 8, 8),
      width,
    });
  }

  function openFromClick(event, word) {
    const rect = event.currentTarget.getBoundingClientRect();
    openPopover(word, { x: rect.left + rect.width / 2, y: rect.bottom });
  }

  function handleSelection() {
    const selection = window.getSelection();
    const text = selection?.toString().trim();
    if (!text) return;
    const container = containerRef.current;
    if (!container || !selection.anchorNode || !container.contains(selection.anchorNode)) return;
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    openPopover(text, { x: rect.left + rect.width / 2, y: rect.bottom });
  }

  return (
    <div className="flow-news-story" ref={containerRef}>
      <p className="flow-news-text" onMouseUp={handleSelection}>
        {tokens.map((token, index) => {
          if (/^\s+$/.test(token)) return token;
          const clean = normalizeAnswer(token);
          if (!clean) return <span key={index}>{token}</span>;
          const translation = translationMap.get(clean);
          const isSelected = selected?.wordKey === clean;
          const word = token.replace(/[^\p{L}\p{N}'-]/gu, '');
          return (
            <button
              type="button"
              className={`flow-news-token ${translation ? 'has-translation' : ''} ${isSelected ? 'active' : ''}`}
              key={`${token}-${index}`}
              onClick={(event) => openFromClick(event, word)}
            >
              {token}
            </button>
          );
        })}
      </p>

      {selected && (
        <div
          className="flow-news-popover"
          role="dialog"
          aria-label={t('lp.translationFor', { word: selected.word })}
          style={{ left: `${selected.left}px`, top: `${selected.top}px`, width: `${selected.width}px` }}
        >
          <div className="flow-news-popover-word">{selected.word}</div>
          <div className="flow-news-popover-translation">
            {selected.translation || t('lp.noTranslation')}
          </div>
          <div className="flow-news-popover-actions">
            <button
              type="button"
              className="flow-sound-button"
              aria-label={t('lp.play', { word: selected.word })}
              onClick={() => speakText(selected.word)}
            >
              <i className="fa-solid fa-volume-high" aria-hidden="true"></i>
            </button>
            {canSave && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => saveWord(selected.word, selected.translation ?? '')}
              >
                <i className="fa-solid fa-bookmark me-1" aria-hidden="true"></i>
                {t('ps.dictionary')}
              </button>
            )}
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setSelected(null)}>
              {t('common.close')}
            </button>
          </div>
        </div>
      )}

      {saved && <div className="alert alert-success py-2 small mt-2 mb-0">{saved} saved to your dictionary.</div>}
    </div>
  );
}

function TrueFalse({ exercise }) {
  const { t } = useI18n();
  const [answers, setAnswers] = useExerciseValue(exercise.id, 'a', EMPTY);
  const isLocked = useAnswerLock();
  const feedback = useFeedback();
  const shuffle = Boolean(exercise.settings?.shuffle);
  const statements = useMemo(
    () => (shuffle ? shuffled(exercise.statements ?? []) : exercise.statements ?? []),
    [exercise.statements, shuffle],
  );
  const answered = statements.filter((item) => answers[item.id] !== undefined);
  const correct = answered.filter((item) => answers[item.id] === item.answer).length;

  return (
    <div>
      <Score answered={answered.length} correct={correct} total={statements.length} />
      <div className="d-flex flex-column gap-3">
        {statements.map((item, index) => {
          const selected = answers[item.id];
          const checked = selected !== undefined;
          const isCorrect = selected === item.answer;
          return (
            <div className="flow-question" key={item.id}>
              <div className="flow-question-text">{index + 1}. {item.text}</div>
              <div className="d-flex flex-wrap align-items-center gap-2">
                {[true, false].map((value) => (
                  <button
                    key={String(value)}
                    type="button"
                    className={`flow-tf-button ${selected === value ? (feedback ? (isCorrect ? 'correct' : 'incorrect') : 'selected') : ''}`}
                    disabled={isLocked(checked)}
                    onClick={() => setAnswers((current) => ({ ...current, [item.id]: value }))}
                  >
                    {value ? t('mb.true') : t('mb.false')}
                  </button>
                ))}
                {checked && feedback && (
                  <span className={`flow-answer-feedback ${isCorrect ? 'correct' : 'incorrect'}`}>
                    {isCorrect ? t('mb.correct') : `${t('lp.incorrect')} · ${item.answer ? t('mb.true') : t('mb.false')}`}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AudioBlock({ exercise, onPlayed }) {
  const { t } = useI18n();
  const maxPlays = Number(exercise.settings?.maxPlays) || 0;
  const [plays, setPlays] = useState(0);
  const limitReached = maxPlays > 0 && plays >= maxPlays;

  function countPlay() {
    setPlays((current) => current + 1);
    onPlayed?.();
  }

  if (!exercise.audioDataUrl && !exercise.transcript) return null;

  return (
    <div className="flow-listening-box">
      <span className="flow-listening-icon"><i className="fa-solid fa-headphones" aria-hidden="true"></i></span>
      <div className="flex-grow-1 min-w-0">
        {exercise.audioDataUrl ? (
          <audio
            controls={!limitReached}
            src={exercise.audioDataUrl}
            className="flow-listening-audio"
            onPlay={countPlay}
            controlsList="nodownload"
          />
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={limitReached}
            onClick={() => {
              speakText(exercise.transcript);
              countPlay();
            }}
          >
            <i className="fa-solid fa-play me-2" aria-hidden="true"></i>
            {t('lp.playAudio')}
          </button>
        )}
        {maxPlays > 0 && (
          <div className="text-secondary small mt-1">
            {limitReached ? t('lp.noListens') : t('lp.listensLeft', { count: maxPlays - plays })}
          </div>
        )}
      </div>
    </div>
  );
}

function QuestionList({ stateId, questions, shuffle, onProgress }) {
  const [answers, setAnswers] = useExerciseValue(stateId, 'a', EMPTY);
  const isLocked = useAnswerLock();
  const feedback = useFeedback();
  const order = useOptionOrder(questions, shuffle);
  const answered = questions.filter((item) => answers[item.id] !== undefined);
  const correct = answered.filter((item) => answers[item.id] === item.correctIndex).length;

  useEffect(() => {
    onProgress?.(answered.length, questions.length);
  }, [answered.length, questions.length, onProgress]);

  return (
    <div>
      <Score answered={answered.length} correct={correct} total={questions.length} />
      <div className="d-flex flex-column gap-4">
        {questions.map((item, index) => {
          const selected = answers[item.id];
          return (
            <div className="flow-question" key={item.id}>
              <div className="flow-question-text">{index + 1}. {item.prompt}</div>
              <div className="d-flex flex-column gap-2">
                {(order[item.id] ?? []).map((optionIndex) => {
                  const option = item.options[optionIndex];
                  const isSelected = selected === optionIndex;
                  const isCorrectOption = optionIndex === item.correctIndex;
                  const answered = selected !== undefined;
                  const showState = answered && feedback;
                  return (
                    <button
                      key={`${item.id}-${optionIndex}`}
                      type="button"
                      className={`flow-choice-option ${isSelected ? 'selected' : ''} ${showState && isCorrectOption ? 'correct' : ''} ${showState && isSelected && !isCorrectOption ? 'incorrect' : ''}`}
                      disabled={isLocked(answered)}
                      onClick={() => setAnswers((current) => ({ ...current, [item.id]: optionIndex }))}
                    >
                      <span>{option}</span>
                      {showState && isCorrectOption && <i className="fa-solid fa-check" aria-hidden="true"></i>}
                      {showState && isSelected && !isCorrectOption && <i className="fa-solid fa-xmark" aria-hidden="true"></i>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ChoiceExercise({ exercise }) {
  return (
    <div>
      <AudioBlock exercise={exercise} />
      <QuestionList stateId={exercise.id} questions={exercise.questions ?? []} shuffle={Boolean(exercise.settings?.shuffle)} />
    </div>
  );
}

function Listening({ exercise }) {
  const { t } = useI18n();
  const [done, setDone] = useState(false);
  const [showText, setShowText] = useState(false);
  const allowTranscript = exercise.settings?.showTranscript !== false && Boolean(exercise.transcript);
  const onProgress = useCallback((answered, total) => setDone(total > 0 && answered === total), []);

  return (
    <div>
      <AudioBlock exercise={exercise} />
      <QuestionList stateId={exercise.id} questions={exercise.questions ?? []} shuffle={Boolean(exercise.settings?.shuffle)} onProgress={onProgress} />
      {allowTranscript && done && (
        <div className="mt-3">
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setShowText((current) => !current)}>
            <i className="fa-solid fa-file-lines me-2" aria-hidden="true"></i>
            {showText ? t('lp.hideTranscript') : t('lp.showTranscript')}
          </button>
          {showText && <div className="flow-transcript mt-2">{exercise.transcript}</div>}
        </div>
      )}
    </div>
  );
}

function Reading({ exercise, userId }) {
  return (
    <div className="d-flex flex-column gap-4">
      <div className="flow-reading-text">
        <NewsStory exercise={exercise} userId={userId} />
      </div>
      <QuestionList stateId={exercise.id} questions={exercise.questions ?? []} shuffle={Boolean(exercise.settings?.shuffle)} />
    </div>
  );
}

function Matching({ exercise }) {
  const { t } = useI18n();
  const pairs = exercise.pairs ?? [];
  const [answers, setAnswers] = useExerciseValue(exercise.id, 'a', EMPTY);
  const isLocked = useAnswerLock();
  const feedback = useFeedback();
  const rightOptions = useMemo(() => {
    const items = pairs.map((pair) => ({ id: pair.id, text: pair.right }));
    return exercise.settings?.shuffle === false ? items : shuffled(items);
  }, [pairs, exercise.settings?.shuffle]);
  const answered = pairs.filter((pair) => answers[pair.id]);
  const correct = answered.filter((pair) => answers[pair.id] === pair.id).length;

  return (
    <div>
      <Score answered={answered.length} correct={correct} total={pairs.length} />
      <div className="d-flex flex-column gap-2">
        {pairs.map((pair, index) => {
          const value = answers[pair.id] ?? '';
          const state = value && feedback ? (value === pair.id ? 'correct' : 'incorrect') : '';
          return (
            <div className="flow-match-row" key={pair.id}>
              <span className="flow-match-left">
                <span className="flow-inline-number">{index + 1}.</span>
                {pair.left}
              </span>
              <i className="fa-solid fa-arrow-right-long flow-match-arrow" aria-hidden="true"></i>
              <select
                className="form-select form-select-sm"
                value={value}
                disabled={isLocked(Boolean(value))}
                onChange={(event) => setAnswers((current) => ({ ...current, [pair.id]: event.target.value }))}
                aria-label={t('lp.matchFor', { item: pair.left })}
              >
                <option value="" disabled>{t('lp.chooseMatch')}</option>
                {rightOptions.map((option) => <option key={option.id} value={option.id}>{option.text}</option>)}
              </select>
              <span className={`flow-match-status flow-answer-feedback ${state}`} aria-live="polite">
                {state === 'correct' && <><i className="fa-solid fa-check me-1" aria-hidden="true"></i>{t('mb.correct')}</>}
                {state === 'incorrect' && <><i className="fa-solid fa-xmark me-1" aria-hidden="true"></i>{t('lp.incorrect')}</>}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WordOrderItem({ item, index, onResult, picked, setPicked, disabled, canRetry }) {
  const { t } = useI18n();
  const feedback = useFeedback();
  const words = useMemo(() => String(item.sentence ?? '').trim().split(/\s+/).filter(Boolean), [item.sentence]);
  const bank = useMemo(() => {
    const tokens = words.map((word, wordIndex) => ({ id: wordIndex, word }));
    let mixed = shuffled(tokens);
    if (tokens.length > 1 && mixed.every((token, tokenIndex) => token.id === tokenIndex)) mixed = [...mixed.slice(1), mixed[0]];
    return mixed;
  }, [words]);
  const complete = picked.length === words.length && words.length > 0;
  const answer = picked.map((id) => words[id]).join(' ');
  const isCorrect = complete && answer === words.join(' ');

  useEffect(() => {
    onResult(item.id, complete ? isCorrect : undefined);
  }, [complete, isCorrect, item.id, onResult]);

  return (
    <div className="flow-question">
      <div className="flow-question-text">{index + 1}.</div>
      <div className={`flow-word-order-answer ${complete && feedback ? (isCorrect ? 'correct' : 'incorrect') : ''}`}>
        {picked.length === 0 && <span className="text-secondary small">{t('lp.tapWords')}</span>}
        {picked.map((id) => (
          <button key={id} type="button" className="flow-word-chip picked" disabled={disabled || complete && !canRetry} onClick={() => setPicked((current) => current.filter((value) => value !== id))}>
            {words[id]}
          </button>
        ))}
      </div>
      <div className="d-flex flex-wrap gap-2 mt-2">
        {bank.map((token) => (
          <button
            key={token.id}
            type="button"
            className="flow-word-chip"
            disabled={disabled || picked.includes(token.id)}
            onClick={() => setPicked((current) => [...current, token.id])}
          >
            {token.word}
          </button>
        ))}
      </div>
      {complete && feedback && (
        <div className="d-flex align-items-center gap-2 mt-2">
          <span className={`flow-answer-feedback ${isCorrect ? 'correct' : 'incorrect'}`}>
            {isCorrect ? t('mb.correct') : t('lp.answerIs', { answer: words.join(' ') })}
          </span>
          {!isCorrect && canRetry && !disabled && (
            <button type="button" className="btn btn-sm btn-link text-decoration-none" onClick={() => setPicked([])}>{t('common.tryAgain')}</button>
          )}
        </div>
      )}
    </div>
  );
}

function WordOrder({ exercise }) {
  const items = exercise.items ?? [];
  const attempt = useAttempt();
  const [picks, setPicks] = useExerciseValue(exercise.id, 'a', EMPTY);
  const [results, setResults] = useState({});
  const onResult = useCallback((id, value) => {
    setResults((current) => (current[id] === value ? current : { ...current, [id]: value }));
  }, []);
  const answered = Object.values(results).filter((value) => value !== undefined);

  return (
    <div>
      <Score answered={answered.length} correct={answered.filter(Boolean).length} total={items.length} />
      <div className="d-flex flex-column gap-3">
        {items.map((item, index) => (
          <WordOrderItem
            key={item.id}
            item={item}
            index={index}
            onResult={onResult}
            picked={Array.isArray(picks[item.id]) ? picks[item.id] : []}
            setPicked={(updater) => setPicks((current) => {
              const before = Array.isArray(current[item.id]) ? current[item.id] : [];
              return { ...current, [item.id]: typeof updater === 'function' ? updater(before) : updater };
            })}
            disabled={Boolean(attempt?.locked)}
            canRetry={!attempt?.lockAnswers}
          />
        ))}
      </div>
    </div>
  );
}

function InlineChoice({ exercise }) {
  const { t } = useI18n();
  const attempt = useAttempt();
  const [answers, setAnswers] = useExerciseValue(exercise.id, 'a', EMPTY);
  const isLocked = useAnswerLock();
  const feedback = useFeedback();
  const items = exercise.items ?? [];
  const order = useOptionOrder(items, Boolean(exercise.settings?.shuffle));
  const answered = items.filter((item) => answers[item.id] !== undefined);
  const correct = answered.filter((item) => answers[item.id] === item.correctIndex).length;

  return (
    <div>
      <Score answered={answered.length} correct={correct} total={items.length} />
      <div className="d-flex flex-column gap-3">
        {items.map((item, index) => {
          const selected = answers[item.id];
          const parts = String(item.sentence ?? '').split('___');
          const isCorrect = selected === item.correctIndex;
          return (
            <div className="flow-inline-item" key={item.id}>
              <span className="flow-inline-number">{index + 1}.</span>
              <span>
                {parts[0]}
                <select
                  className={`form-select form-select-sm d-inline-block flow-inline-select ${selected !== undefined && feedback ? (isCorrect ? 'correct' : 'incorrect') : ''}`}
                  value={selected ?? ''}
                  disabled={isLocked(selected !== undefined)}
                  onChange={(event) => setAnswers((current) => ({ ...current, [item.id]: Number(event.target.value) }))}
                >
                  <option value="" disabled>{t('lp.choose')}</option>
                  {(order[item.id] ?? []).map((optionIndex) => (
                    <option key={`${item.id}-${optionIndex}`} value={optionIndex}>{item.options[optionIndex]}</option>
                  ))}
                </select>
                {parts.slice(1).join('___')}
                {selected !== undefined && feedback && (
                  <span className={`flow-answer-feedback ms-2 ${isCorrect ? 'correct' : 'incorrect'}`}>
                    {isCorrect ? t('mb.correct') : attempt ? t('lp.incorrect') : t('common.tryAgain')}
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FillGaps({ exercise }) {
  const { t } = useI18n();
  const attempt = useAttempt();
  const [answers, setAnswers] = useExerciseValue(exercise.id, 'a', EMPTY);
  const [checkedValue, setChecked] = useExerciseValue(exercise.id, 'checked', false);
  const feedback = useFeedback();
  // Homework is graded as typed; marks show only once the settings allow them.
  const gradeAll = Boolean(attempt?.gradeAll);
  const checked = gradeAll ? feedback && Boolean(attempt?.locked) : checkedValue;
  const inputsLocked = Boolean(attempt?.locked || (attempt?.lockAnswers && checked));
  const items = exercise.items ?? [];
  const filled = items.filter((item) => normalizeAnswer(answers[item.id]).length > 0).length;
  const correct = checked ? items.filter((item) => isAnswerCorrect(answers[item.id], item.answer)).length : 0;
  const bank = useMemo(
    () => (exercise.settings?.wordBank ? shuffled(items.map((item) => String(item.answer ?? '').split('|')[0]).filter(Boolean)) : []),
    [items, exercise.settings?.wordBank],
  );

  return (
    <div>
      <Score answered={checked ? items.length : gradeAll ? filled : 0} correct={correct} total={items.length} />
      {bank.length > 0 && (
        <div className="flow-word-bank">
          {bank.map((word, index) => <span className="flow-word-chip static" key={`${word}-${index}`}>{word}</span>)}
        </div>
      )}
      <div className="d-flex flex-column gap-3">
        {items.map((item, index) => {
          const isCorrect = isAnswerCorrect(answers[item.id], item.answer);
          const parts = String(item.sentence ?? '').split('___');
          return (
            <div className="flow-inline-item" key={item.id}>
              <span className="flow-inline-number">{index + 1}.</span>
              <span>
                {parts[0]}
                <input
                  className={`form-control form-control-sm d-inline-block flow-gap-input ${checked ? (isCorrect ? 'correct' : 'incorrect') : ''}`}
                  value={answers[item.id] ?? ''}
                  readOnly={inputsLocked}
                  onChange={(event) => setAnswers((current) => ({ ...current, [item.id]: event.target.value }))}
                  aria-label={t('lp.gapAnswer', { n: index + 1 })}
                />
                {parts.slice(1).join('___')}
                {checked && (
                  <span className={`flow-answer-feedback ms-2 ${isCorrect ? 'correct' : 'incorrect'}`}>
                    {isCorrect ? t('mb.correct') : t('lp.answerIs', { answer: String(item.answer ?? '').split('|')[0] })}
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </div>
      {!inputsLocked && !gradeAll && (
        <div className="d-flex gap-2 mt-3">
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setChecked(true)}>{t('lp.checkAnswers')}</button>
          {!attempt?.lockAnswers && (
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={() => { setChecked(false); setAnswers({}); }}
            >
              {t('common.tryAgain')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Scheme({ exercise }) {
  return <div className="flow-scheme-body">{exercise.body}</div>;
}

function formatSeconds(value) {
  const minutes = Math.floor(value / 60);
  const seconds = value % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error(defaultT('lp.readRecording')));
    reader.readAsDataURL(blob);
  });
}

function Speaking({ exercise }) {
  const { t } = useI18n();
  const attempt = useAttempt();
  const limit = Number(exercise.settings?.timeLimit) || 0;
  const allowRetry = exercise.settings?.allowRetry !== false;
  const [saved, setSaved] = useExerciseValue(exercise.id, 'audio', null);
  const [status, setStatus] = useState(() => (saved?.dataUrl ? 'done' : 'idle'));
  const [elapsed, setElapsed] = useState(() => Number(saved?.seconds) || 0);
  const [localUrl, setAudioUrl] = useState('');
  const audioUrl = attempt ? saved?.dataUrl ?? '' : localUrl;
  const [error, setError] = useState('');
  const recorderRef = useRef(null);
  const timerRef = useRef(null);
  const elapsedRef = useRef(0);
  elapsedRef.current = elapsed;

  const stop = useCallback(() => {
    window.clearInterval(timerRef.current);
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  }, []);

  useEffect(() => () => {
    stop();
    if (localUrl) URL.revokeObjectURL(localUrl);
  }, [stop, localUrl]);

  useEffect(() => {
    if (status === 'recording' && limit > 0 && elapsed >= limit) stop();
  }, [elapsed, limit, status, stop]);

  async function start() {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError(t('lp.noRecording'));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks = [];
      recorder.ondataavailable = (event) => chunks.push(event.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (attempt) {
          // Saved with the student's answers, so the teacher can listen to it.
          try {
            const dataUrl = await blobToDataUrl(blob);
            setSaved({ dataUrl, mimeType: blob.type, seconds: elapsedRef.current });
          } catch (readError) {
            setError(readError.message);
          }
        } else {
          setAudioUrl(URL.createObjectURL(blob));
        }
        setStatus('done');
      };
      recorderRef.current = recorder;
      recorder.start();
      setElapsed(0);
      setStatus('recording');
      timerRef.current = window.setInterval(() => setElapsed((current) => current + 1), 1000);
    } catch {
      setError(t('lp.allowMic'));
    }
  }

  return (
    <div className="d-flex flex-column gap-3">
      <div className="flow-task-prompt">{exercise.prompt}</div>
      {(exercise.tips ?? []).filter(Boolean).length > 0 && (
        <ul className="flow-task-tips">
          {exercise.tips.filter(Boolean).map((tip) => <li key={tip}>{tip}</li>)}
        </ul>
      )}
      {attempt?.locked ? (
        <div className="flow-recorder">
          <span className="flow-record-button" aria-hidden="true"><i className="fa-solid fa-microphone" aria-hidden="true"></i></span>
          <div className="flex-grow-1 min-w-0">
            <div className="fw-semibold small">{audioUrl ? t('ex.sum.recorded') : t('lp.noRecordingYet')}</div>
            {audioUrl && <audio controls src={audioUrl} className="w-100 mt-2" />}
          </div>
        </div>
      ) : (
      <div className="flow-recorder">
        {status === 'recording' ? (
          <button type="button" className="flow-record-button recording" onClick={stop} aria-label={t('lp.stopRecording')}>
            <i className="fa-solid fa-stop" aria-hidden="true"></i>
          </button>
        ) : (
          <button
            type="button"
            className="flow-record-button"
            onClick={start}
            disabled={status === 'done' && !allowRetry}
            aria-label={status === 'done' ? t('lp.recordAgain') : t('lp.startRecording')}
          >
            <i className="fa-solid fa-microphone" aria-hidden="true"></i>
          </button>
        )}
        <div className="flex-grow-1 min-w-0">
          <div className="fw-semibold small">
            {status === 'recording' && t('lp.recording')}
            {status === 'idle' && t('lp.pressMic')}
            {status === 'done' && (allowRetry ? t('lp.recordedRetry') : t('lp.recorded'))}
          </div>
          <div className="text-secondary small">
            {formatSeconds(elapsed)}{limit > 0 ? ` / ${formatSeconds(limit)}` : ''}
          </div>
          {status === 'done' && audioUrl && <audio controls src={audioUrl} className="w-100 mt-2" />}
        </div>
      </div>
      )}
      {error && <div className="text-danger small">{error}</div>}
    </div>
  );
}

function Writing({ exercise }) {
  const { t } = useI18n();
  const attempt = useAttempt();
  const feedback = useFeedback();
  const [text, setText] = useExerciseValue(exercise.id, 'text', '');
  const [submitted, setSubmitted] = useExerciseValue(exercise.id, 'submitted', false);
  const locked = Boolean(attempt?.locked);
  const minWords = Number(exercise.settings?.minWords) || 0;
  const maxWords = Number(exercise.settings?.maxWords) || 0;
  const words = text.split(/\s+/).filter(Boolean).length;
  const tooShort = minWords > 0 && words < minWords;
  const tooLong = maxWords > 0 && words > maxWords;

  return (
    <div className="d-flex flex-column gap-3">
      <div className="flow-task-prompt">{exercise.prompt}</div>
      <div>
        <textarea
          className="form-control"
          rows={6}
          value={text}
          readOnly={locked}
          onChange={(event) => { setText(event.target.value); setSubmitted(false); }}
          placeholder={t('lp.writeHere')}
        />
        <div className={`flow-word-count ${tooShort || tooLong ? 'warn' : 'ok'}`}>
          {t('ex.count.word', { count: words })}
          {minWords > 0 && maxWords > 0 && ` · ${t('lp.wordsRequired', { min: minWords, max: maxWords })}`}
          {minWords > 0 && !maxWords && ` · ${t('lp.atLeast', { n: minWords })}`}
          {!minWords && maxWords > 0 && ` · ${t('lp.upTo', { n: maxWords })}`}
        </div>
      </div>
      {attempt?.gradeAll ? (
        // Homework: the text is saved as it is typed and goes with the whole work.
        !locked && <div className="small text-secondary"><i className="fa-solid fa-cloud me-1" aria-hidden="true"></i>{t('lp.autoSaved')}</div>
      ) : (
        <div className="d-flex align-items-center gap-2">
          {!locked && (
            <button type="button" className="btn btn-sm btn-primary" disabled={tooShort || tooLong || !words} onClick={() => setSubmitted(true)}>
              {attempt ? t('lp.saveAnswer') : t('lp.submitAnswer')}
            </button>
          )}
          {submitted && <span className="flow-answer-feedback correct">{attempt ? attempt.writingNote ?? t('lp.answerSaved') : t('lp.sentToTeacher')}</span>}
        </div>
      )}
      {(attempt?.gradeAll ? locked && feedback : submitted) && exercise.sample && (
        <div className="flow-transcript">
          <div className="fw-semibold small mb-1">{t('lp.modelAnswer')}</div>
          {exercise.sample}
        </div>
      )}
    </div>
  );
}

const BODIES = {
  words: WordStudy,
  pairs: FlipCards,
  matching: Matching,
  story: NewsStory,
  reading: Reading,
  trueFalse: TrueFalse,
  choice: ChoiceExercise,
  listening: Listening,
  scheme: Scheme,
  inlineChoice: InlineChoice,
  gaps: FillGaps,
  wordOrder: WordOrder,
  speaking: Speaking,
  writing: Writing,
};

function ExerciseBody({ exercise, userId }) {
  const { t } = useI18n();
  const Body = BODIES[exercise.type];
  if (!Body) return <div className="text-secondary small">{t('lp.unknownType')}</div>;
  return <Body exercise={exercise} userId={userId} />;
}

function ExerciseExtra({ exercise }) {
  const attempt = useAttempt();
  return attempt?.renderExerciseExtra ? attempt.renderExerciseExtra(exercise) : null;
}

function ExerciseArticle({ exercise, exerciseIndex, userId }) {
  const { t } = useI18n();
  return (
    <article className="flow-lesson-exercise">
      <div className="flow-lesson-exercise-head">
        <span className="flow-exercise-number">{exerciseIndex + 1}</span>
        <div className="flex-grow-1 min-w-0">
          <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
            <h4 className="h6 mb-0">{exercise.title}</h4>
            {exercise.required === false && <span className="flow-mb-badge">{t('mb.optional')}</span>}
            {Number(exercise.points) > 0 && <span className="flow-mb-badge points">{t('mb.points', { n: exercise.points })}</span>}
          </div>
          {exercise.description && <p className="text-secondary small mb-1">{exercise.description}</p>}
          {exercise.instructions && (
            <p className="flow-exercise-instructions">
              <i className="fa-solid fa-circle-info me-2" aria-hidden="true"></i>
              {exercise.instructions}
            </p>
          )}
        </div>
      </div>
      <MediaGallery items={exercise.media} />
      <ExerciseBody exercise={exercise} userId={userId} />
      <ExerciseExtra exercise={exercise} />
    </article>
  );
}

export default function LessonPlayer({ material, userId, initialSection = 0, onSectionChange, footer, visitedIds }) {
  const { t } = useI18n();
  const sections = material?.sections ?? [];
  const exerciseCount = sections.reduce((sum, section) => sum + (section.exercises?.length ?? 0), 0);
  const [page, setPage] = useState(() => Math.max(0, Math.min(Number(initialSection) || 0, Math.max(sections.length - 1, 0))));
  const rootRef = useRef(null);
  const current = Math.min(page, Math.max(sections.length - 1, 0));

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, []);

  useEffect(() => {
    if (sections[current]) onSectionChange?.(current, sections[current].id);
    // Report the page the student is on (marks the section as opened).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  function goTo(index) {
    if (index < 0 || index >= sections.length) return;
    setPage(index);
    rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="flow-lesson-player" ref={rootRef}>
      <div className="flow-lesson-player-head">
        {material?.image && <img src={material.image} alt="" className="flow-lesson-cover" />}
        <div>
          <div className="flow-lesson-level">{material?.level || t('mat.type.lesson')}</div>
          <h2 className="h4 mb-1">{material?.title || t('lp.untitledLesson')}</h2>
          <div className="text-secondary small">
            {t('mat.sectionCount', { count: sections.length })} · {t('st.exerciseCount', { count: exerciseCount })}
          </div>
        </div>
      </div>

      {sections.length === 0 ? (
        <div className="flow-empty-materials">
          <i className="fa-solid fa-book-open fa-2x mb-3" aria-hidden="true"></i>
          <div>{t('lp.noSections')}</div>
        </div>
      ) : (
        <div className="flow-lesson-layout">
          <nav className="flow-lesson-nav" aria-label={t('mb.sections')}>
            <div className="flow-lesson-nav-title">{t('mb.sections')}</div>
            <ol className="flow-lesson-nav-list">
              {sections.map((section, index) => {
                const count = section.exercises?.length ?? 0;
                return (
                  <li key={section.id}>
                    <button
                      type="button"
                      className={`flow-lesson-nav-item ${index === current ? 'active' : ''} ${(visitedIds ? visitedIds.includes(section.id) && index !== current : index < current) ? 'done' : ''}`}
                      onClick={() => goTo(index)}
                      aria-current={index === current ? 'step' : undefined}
                    >
                      <span className="flow-lesson-nav-number">
                        {(visitedIds ? visitedIds.includes(section.id) && index !== current : index < current)
                          ? <i className="fa-solid fa-check" aria-hidden="true"></i>
                          : index + 1}
                      </span>
                      <span className="flow-lesson-nav-text">
                        <span className="flow-lesson-nav-name">{section.title || t('mb.untitledSection')}</span>
                        <span className="flow-lesson-nav-meta">
                          {section.kind === 'homework' && <span className="flow-homework-tag me-1">{t('hw.homework')}</span>}
                          {t('st.exerciseCount', { count })}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          <div className="flow-lesson-pages">
            {sections.map((section, sectionIndex) => (
              <section className={`flow-lesson-section ${section.kind === 'homework' ? 'is-homework' : ''}`} key={section.id} hidden={sectionIndex !== current}>
                <div className="flow-lesson-section-head">
                  <span className="flow-lesson-section-number">
                    {section.kind === 'homework' && <span className="flow-homework-tag me-2"><i className="fa-solid fa-house-laptop me-1" aria-hidden="true"></i>{t('hw.homework')}</span>}
                    {sections.length > 1 ? t('lp.sectionOf', { n: sectionIndex + 1, total: sections.length }) : ''}
                  </span>
                  <h3 className="h5 mb-1">{section.title}</h3>
                  {section.description && <p className="text-secondary small mb-0">{section.description}</p>}
                </div>
                <MediaGallery items={section.media} />
                <div className="d-flex flex-column gap-3">
                  {(section.exercises ?? []).length === 0 && (
                    <div className="text-secondary small">{t('mb.noExercises')}</div>
                  )}
                  {(section.exercises ?? []).map((exercise, exerciseIndex) => (
                    <ExerciseArticle key={exercise.id} exercise={exercise} exerciseIndex={exerciseIndex} userId={userId} />
                  ))}
                </div>
              </section>
            ))}

            <div className="flow-lesson-pager">
              <button type="button" className="btn btn-outline-secondary flow-lesson-pager-button" onClick={() => goTo(current - 1)} disabled={current === 0}>
                <i className="fa-solid fa-arrow-left me-2" aria-hidden="true"></i>
                {t('common.back')}
              </button>
              <div className="flow-lesson-pages-dots" role="group" aria-label={t('lp.pages')}>
                {sections.map((section, index) => (
                  <button
                    key={section.id}
                    type="button"
                    className={`flow-lesson-page ${index === current ? 'active' : ''}`}
                    onClick={() => goTo(index)}
                    aria-label={`${t('mb.sectionN', { n: index + 1 })}: ${section.title}`}
                    aria-current={index === current ? 'page' : undefined}
                    title={section.title}
                  >
                    {index + 1}
                  </button>
                ))}
              </div>
              {current < sections.length - 1 ? (
                <button type="button" className="btn btn-primary flow-lesson-pager-button" onClick={() => goTo(current + 1)}>
                  {t('common.next')}
                  <i className="fa-solid fa-arrow-right ms-2" aria-hidden="true"></i>
                </button>
              ) : (
                <span className="flow-lesson-finished">
                  <i className="fa-solid fa-flag-checkered me-2" aria-hidden="true"></i>
                  {t('lp.lastSection')}
                </span>
              )}
            </div>
            {footer && current === sections.length - 1 && <div className="flow-st-player-footer">{footer}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
