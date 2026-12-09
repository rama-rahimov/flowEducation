'use client';

import { useMemo, useState } from 'react';
import { speakText } from '@/lib/lesson-content';

/**
 * Flash-card training: shows a word, the student recalls the meaning, reveals
 * it and says whether they knew it. `onAnswer(word, knew)` saves the result.
 */
export default function WordTrainer({ words = [], onAnswer, onClose }) {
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
      setError(answerError.message || 'Could not save the answer.');
    } finally {
      setBusy(false);
    }
  }

  if (!deck.length) {
    return (
      <div className="flow-card p-4 text-center text-secondary">
        Nothing to practise right now. Add words or come back when words are due for review.
      </div>
    );
  }

  if (!word) {
    return (
      <div className="flow-card p-4 text-center">
        <span className="flow-material-choice-icon mx-auto"><i className="fa-solid fa-trophy" aria-hidden="true"></i></span>
        <h2 className="h5 mt-2 mb-1">Session complete</h2>
        <p className="text-secondary mb-3">
          You knew {score.known} of {deck.length} word{deck.length === 1 ? '' : 's'}.
          {score.again ? ` ${score.again} will come back soon.` : ' Great job!'}
        </p>
        <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>
      </div>
    );
  }

  return (
    <div className="flow-card p-4">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <span className="text-secondary small">Word {index + 1} of {deck.length}</span>
        <span className="flow-badge-soft">{word.category === 'review' ? 'review' : word.stage ? 'learning' : 'new'}</span>
      </div>

      <div className="flow-word-card">
        {word.imageUrl && <img src={word.imageUrl} alt="" className="flow-st-trainer-image" />}
        <div className="d-flex align-items-center justify-content-center gap-2 mb-2">
          <h2 className="mb-0">{word.word}</h2>
          <button type="button" className="flow-sound-button" aria-label={`Play ${word.word}`} onClick={() => speakText(word.word)}>
            <i className="fa-solid fa-volume-high" aria-hidden="true"></i>
          </button>
        </div>
        {word.pronunciation && <div className="text-secondary small mb-2">{word.pronunciation}</div>}
        <div className={revealed ? 'text-primary fs-5' : 'text-secondary fs-5'}>
          {revealed ? (word.translation || word.meaning || 'No translation saved') : 'Do you remember the meaning?'}
        </div>
        {revealed && word.translation && word.meaning && <div className="text-secondary small mt-1">{word.meaning}</div>}
      </div>

      {error && <div className="alert alert-danger py-2 small mt-3 mb-0">{error}</div>}

      <div className="d-flex gap-2 mt-4">
        {!revealed ? (
          <button type="button" className="btn btn-outline-primary flex-fill" onClick={() => setRevealed(true)}>
            Show meaning
          </button>
        ) : (
          <button type="button" className="btn btn-outline-secondary flex-fill" onClick={() => answer(false)} disabled={busy}>
            Not yet
          </button>
        )}
        <button type="button" className="btn btn-primary flex-fill" onClick={() => answer(true)} disabled={busy}>
          I know it
        </button>
      </div>
      {onClose && (
        <div className="text-center mt-2">
          <button type="button" className="btn btn-link btn-sm text-decoration-none" onClick={onClose}>Stop practice</button>
        </div>
      )}
    </div>
  );
}
