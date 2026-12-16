'use client';

import { useMemo, useState } from 'react';
import { speakText } from '@/lib/lesson-content';
import { useI18n } from '@/components/I18nProvider';

/**
 * Flash-card training: shows a word, the student recalls the meaning, reveals
 * it and says whether they knew it. `onAnswer(word, knew)` saves the result.
 */
export default function WordTrainer({ words = [], onAnswer, onClose }) {
  const { t } = useI18n();
  const deck = useMemo(() => words.slice(0, 20), [words]);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [score, setScore] = useState({ known: 0, again: 0 });
  const [error, setError] = useState('');
  const word = deck[index];

  async function answer(knew) {
    if (!word || busy) return;
    setBusy(true);
    setError('');
    try {
      await onAnswer?.(word, knew);
      setScore((current) => ({ known: current.known + (knew ? 1 : 0), again: current.again + (knew ? 0 : 1) }));
      setRevealed(false);
      setIndex((current) => current + 1);
    } catch (answerError) {
      setError(answerError.message || t('trainer.saveFailed'));
    } finally {
      setBusy(false);
    }
  }

  if (!deck.length) {
    return (
      <div className="flow-card p-4 text-center text-secondary">
        {t('trainer.nothing')}
      </div>
    );
  }

  if (!word) {
    return (
      <div className="flow-card p-4 text-center">
        <span className="flow-material-choice-icon mx-auto"><i className="fa-solid fa-trophy" aria-hidden="true"></i></span>
        <h2 className="h5 mt-2 mb-1">{t('trainer.complete')}</h2>
        <p className="text-secondary mb-3">
          {t('trainer.knew', { known: score.known, count: deck.length })}
          {' '}{score.again ? t('trainer.comeBack', { count: score.again }) : t('trainer.great')}
        </p>
        <button type="button" className="btn btn-primary" onClick={onClose}>{t('common.done')}</button>
      </div>
    );
  }

  return (
    <div className="flow-card p-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <span className="text-secondary small">{t('trainer.wordOf', { n: index + 1, total: deck.length })}</span>
        <span className="flow-badge-soft">{word.category === 'review' ? t('trainer.tagReview') : word.stage ? t('trainer.tagLearning') : t('trainer.tagNew')}</span>
      </div>

      <div className="flow-word-card">
        {word.imageUrl && <img src={word.imageUrl} alt="" className="flow-st-trainer-image" />}
        <div className="d-flex align-items-center justify-content-center gap-2 mb-2">
          <h2 className="mb-0">{word.word}</h2>
          <button type="button" className="flow-sound-button" aria-label={t('words.play', { word: word.word })} onClick={() => speakText(word.word)}>
            <i className="fa-solid fa-volume-high" aria-hidden="true"></i>
          </button>
        </div>
        {word.pronunciation && <div className="text-secondary small mb-2">{word.pronunciation}</div>}
        <div className={revealed ? 'text-primary fs-5' : 'text-secondary fs-5'}>
          {revealed ? (word.translation || word.meaning || t('trainer.noTranslation')) : t('trainer.remember')}
        </div>
        {revealed && word.translation && word.meaning && <div className="text-secondary small mt-1">{word.meaning}</div>}
      </div>

      {error && <div className="alert alert-danger py-2 small mt-3 mb-0">{error}</div>}

      <div className="d-flex gap-2 mt-4">
        {!revealed ? (
          <button type="button" className="btn btn-outline-primary flex-fill" onClick={() => setRevealed(true)}>
            {t('trainer.show')}
          </button>
        ) : (
          <button type="button" className="btn btn-outline-secondary flex-fill" onClick={() => answer(false)} disabled={busy}>
            {t('trainer.notYet')}
          </button>
        )}
        <button type="button" className="btn btn-primary flex-fill" onClick={() => answer(true)} disabled={busy}>
          {t('trainer.know')}
        </button>
      </div>
      {onClose && (
        <div className="text-center mt-2">
          <button type="button" className="btn btn-link btn-sm text-decoration-none" onClick={onClose}>{t('trainer.stop')}</button>
        </div>
      )}
    </div>
  );
}
