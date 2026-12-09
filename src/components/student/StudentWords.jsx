'use client';

import { useEffect, useMemo, useState } from 'react';
import ModalShell from '@/components/ModalShell';
import WordTrainer from '@/components/WordTrainer';
import { EmptyState, LoadingBlock, PageHeader, StatusPill } from '@/components/student/StudentUi';
import { speakText } from '@/lib/lesson-content';
import { importLegacyDictionary, relativeTime, studentApi } from '@/lib/student';

const TABS = [
  { id: 'to_learn', label: 'To Learn', stat: 'toLearn', icon: 'fa-seedling' },
  { id: 'review', label: 'Review', stat: 'review', icon: 'fa-rotate' },
  { id: 'learned', label: 'Learned', stat: 'learned', icon: 'fa-circle-check' },
  { id: 'all', label: 'All', stat: 'total', icon: 'fa-list' },
];

const EMPTY_FORM = { word: '', translation: '', meaning: '', pronunciation: '' };

function StageDots({ stage, max }) {
  return (
    <span className="flow-st-stage" aria-label={`Step ${Math.min(stage, max)} of ${max}`} title={`Step ${Math.min(stage, max)} of ${max}`}>
      {Array.from({ length: max }, (_, index) => <span key={index} className={index < stage ? 'on' : ''}></span>)}
    </span>
  );
}

function WordForm({ initial, onSubmit, onClose, title }) {
  const [form, setForm] = useState(initial ?? EMPTY_FORM);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!form.word.trim()) {
      setError('Enter a word.');
      return;
    }
    setBusy(true);
    try {
      await onSubmit(form);
    } catch (submitError) {
      setError(submitError.message);
      setBusy(false);
    }
  }

  const field = (name, label, placeholder) => (
    <div className="col-sm-6">
      <label className="flow-label" htmlFor={`word-${name}`}>{label}</label>
      <input
        id={`word-${name}`}
        className="form-control"
        value={form[name]}
        placeholder={placeholder}
        onChange={(event) => {
          setForm((current) => ({ ...current, [name]: event.target.value }));
          setError('');
        }}
      />
    </div>
  );

  return (
    <ModalShell title={title} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="p-4">
          {error && <div className="alert alert-danger py-2 small">{error}</div>}
          <div className="row g-3">
            {field('word', 'Word or phrase', 'e.g. confident')}
            {field('translation', 'Translation', 'e.g. уверенный')}
            {field('pronunciation', 'Pronunciation', 'e.g. /ˈkɒnfɪdənt/')}
            {field('meaning', 'Meaning or example', 'feeling sure about yourself')}
          </div>
        </div>
        <div className="d-flex justify-content-end gap-2 p-4 border-top">
          <button type="button" className="btn btn-outline-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <i className="fa-solid fa-check me-1" aria-hidden="true"></i>
            {busy ? 'Saving' : 'Save'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export default function StudentWords({ user }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('to_learn');
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState(null);
  const [training, setTraining] = useState(null);
  const [notice, setNotice] = useState('');

  async function load() {
    try {
      setData(await studentApi.words());
    } catch (loadError) {
      setError(loadError.message);
    }
  }

  useEffect(() => {
    (async () => {
      try {
        const moved = await importLegacyDictionary(user?.id);
        if (moved) setNotice(`${moved} word${moved === 1 ? '' : 's'} saved earlier in this browser moved to your dictionary.`);
      } catch {
        // The old browser copy stays; it is tried again next time.
      }
      await load();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!data) return;
    // Open the tab that needs attention first.
    if (tab === 'to_learn' && data.stats.toLearn === 0 && data.stats.review > 0) setTab('review');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.stats?.review]);

  const visible = useMemo(() => {
    const text = query.trim().toLowerCase();
    return (data?.items ?? []).filter((item) => (tab === 'all' || item.category === tab)
      && `${item.word} ${item.translation} ${item.meaning}`.toLowerCase().includes(text));
  }, [data, tab, query]);

  function practiceDeck() {
    const items = data?.items ?? [];
    const review = items.filter((item) => item.category === 'review');
    const fresh = items.filter((item) => item.category === 'to_learn' && (!item.nextReviewAt || new Date(item.nextReviewAt) <= new Date()));
    const rest = items.filter((item) => item.category === 'to_learn' && !fresh.includes(item));
    return [...review, ...fresh, ...rest];
  }

  async function saveNew(form) {
    const result = await studentApi.addWord(form);
    setModal(null);
    setNotice(result.existed ? `"${result.word}" is already in your dictionary.` : `"${result.word}" added.`);
    await load();
  }

  async function saveEdit(form) {
    await studentApi.updateWord(modal.item.id, form);
    setModal(null);
    await load();
  }

  async function setStatus(item, status) {
    try {
      await studentApi.updateWord(item.id, { status });
      await load();
    } catch (updateError) {
      setError(updateError.message);
    }
  }

  async function remove(item) {
    try {
      await studentApi.removeWord(item.id);
      setModal(null);
      await load();
    } catch (removeError) {
      setError(removeError.message);
    }
  }

  const stats = data?.stats;

  return (
    <div className="flow-st-page">
      <PageHeader
        title="My Words"
        subtitle="Your personal dictionary. Words come back for review until you know them."
        actions={(
          <>
            <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setModal({ mode: 'add' })}>
              <i className="fa-solid fa-plus me-1" aria-hidden="true"></i>Add word
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!stats || stats.toLearn + stats.review === 0}
              onClick={() => setTraining(practiceDeck())}
            >
              <i className="fa-solid fa-play me-1" aria-hidden="true"></i>Practise
            </button>
          </>
        )}
      />

      {notice && <div className="alert alert-success py-2 small">{notice}</div>}
      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {!data && !error && <LoadingBlock />}

      {stats && (
        <section className="flow-card p-3 p-md-4 mb-3">
          <div className="flow-st-word-stats">
            {TABS.slice(0, 3).map((item) => (
              <button
                key={item.id}
                type="button"
                className={`flow-st-word-stat ${item.id} ${tab === item.id ? 'active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                <span className="flow-st-word-stat-value">{stats[item.stat]}</span>
                <span className="flow-st-word-stat-label"><i className={`fa-solid ${item.icon} me-1`} aria-hidden="true"></i>{item.label}</span>
              </button>
            ))}
            <div className="flow-st-word-stat static">
              <span className="flow-st-word-stat-value"><i className="fa-solid fa-fire me-1 text-warning" aria-hidden="true"></i>{stats.streak}</span>
              <span className="flow-st-word-stat-label">day{stats.streak === 1 ? '' : 's'} in a row</span>
            </div>
            <div className="flow-st-word-stat static">
              <span className="flow-st-word-stat-value">{stats.learnedPerWeek}</span>
              <span className="flow-st-word-stat-label">learned per week</span>
            </div>
          </div>
        </section>
      )}

      {training && (
        <div className="row justify-content-center mb-3">
          <div className="col-12 col-lg-8">
            <WordTrainer
              words={training}
              onAnswer={(word, knew) => studentApi.reviewWord(word.id, knew)}
              onClose={() => {
                setTraining(null);
                load();
              }}
            />
          </div>
        </div>
      )}

      {data && data.items.length === 0 && !training && (
        <EmptyState
          icon="fa-book-open"
          title="Your dictionary is empty"
          action={<button type="button" className="btn btn-primary btn-sm" onClick={() => setModal({ mode: 'add' })}>Add your first word</button>}
        >
          Tap the bookmark next to a word in a lesson, or use &quot;Save to dictionary&quot; in reading texts.
        </EmptyState>
      )}

      {data && data.items.length > 0 && !training && (
        <section className="flow-card">
          <div className="d-flex flex-wrap align-items-center gap-2 p-3 border-bottom">
            <div className="flow-mb-chips" role="tablist" aria-label="Word groups">
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  className={`flow-mb-chip ${tab === item.id ? 'active' : ''}`}
                  onClick={() => setTab(item.id)}
                >
                  {item.label} · {stats[item.stat]}
                </button>
              ))}
            </div>
            <input
              className="form-control form-control-sm ms-md-auto flow-st-search"
              placeholder="Search words"
              aria-label="Search words"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>

          {visible.length === 0 ? (
            <div className="p-4 text-secondary small">
              {tab === 'review' ? 'No words are due for review. Come back later!' : 'No words here yet.'}
            </div>
          ) : (
            <ul className="flow-st-word-list">
              {visible.map((item) => (
                <li key={item.id} className="flow-st-word-item">
                  {item.imageUrl ? <img src={item.imageUrl} alt="" className="flow-st-word-thumb" /> : <span className="flow-st-word-thumb empty"><i className="fa-solid fa-font" aria-hidden="true"></i></span>}
                  <div className="flow-min-0 flex-grow-1">
                    <div className="d-flex flex-wrap align-items-center gap-2">
                      <span className="fw-bold">{item.word}</span>
                      {item.pronunciation && <span className="text-secondary small">{item.pronunciation}</span>}
                      <button type="button" className="flow-sound-button" aria-label={`Play ${item.word}`} onClick={() => speakText(item.word)}>
                        <i className="fa-solid fa-volume-high" aria-hidden="true"></i>
                      </button>
                    </div>
                    <div className="small">{item.translation || <span className="text-secondary">No translation</span>}</div>
                    {item.meaning && <div className="text-secondary small text-truncate">{item.meaning}</div>}
                  </div>
                  <div className="flow-st-word-side">
                    {item.category === 'learned' ? (
                      <StatusPill tone="success" icon="fa-circle-check">Learned</StatusPill>
                    ) : item.category === 'review' ? (
                      <StatusPill tone="warning" icon="fa-rotate">Review now</StatusPill>
                    ) : (
                      <span className="text-secondary small">{item.nextReviewAt && new Date(item.nextReviewAt) > new Date() ? `Next ${relativeTime(item.nextReviewAt)}` : 'New'}</span>
                    )}
                    {item.category !== 'learned' && <StageDots stage={item.stage} max={item.maxStage} />}
                  </div>
                  <div className="d-flex gap-1">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      title={item.category === 'learned' ? 'Learn again' : 'Mark as learned'}
                      aria-label={item.category === 'learned' ? `Learn ${item.word} again` : `Mark ${item.word} as learned`}
                      onClick={() => setStatus(item, item.category === 'learned' ? 'learning' : 'learned')}
                    >
                      <i className={`fa-solid ${item.category === 'learned' ? 'fa-rotate-left' : 'fa-check'}`} aria-hidden="true"></i>
                    </button>
                    <button type="button" className="btn btn-sm btn-outline-secondary" title="Edit" aria-label={`Edit ${item.word}`} onClick={() => setModal({ mode: 'edit', item })}>
                      <i className="fa-solid fa-pen" aria-hidden="true"></i>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {modal?.mode === 'add' && <WordForm title="Add a word" onSubmit={saveNew} onClose={() => setModal(null)} />}
      {modal?.mode === 'edit' && (
        <ModalShell title={`Edit "${modal.item.word}"`} onClose={() => setModal(null)}>
          <WordEdit item={modal.item} onSave={saveEdit} onDelete={() => remove(modal.item)} onClose={() => setModal(null)} />
        </ModalShell>
      )}
    </div>
  );
}

function WordEdit({ item, onSave, onDelete, onClose }) {
  const [form, setForm] = useState({
    word: item.word,
    translation: item.translation,
    meaning: item.meaning,
    pronunciation: item.pronunciation,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await onSave(form);
    } catch (saveError) {
      setError(saveError.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="p-4">
        {error && <div className="alert alert-danger py-2 small">{error}</div>}
        <div className="row g-3">
          {[
            ['word', 'Word or phrase'],
            ['translation', 'Translation'],
            ['pronunciation', 'Pronunciation'],
            ['meaning', 'Meaning or example'],
          ].map(([name, label]) => (
            <div className="col-sm-6" key={name}>
              <label className="flow-label" htmlFor={`edit-${name}`}>{label}</label>
              <input
                id={`edit-${name}`}
                className="form-control"
                value={form[name] ?? ''}
                onChange={(event) => setForm((current) => ({ ...current, [name]: event.target.value }))}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="d-flex justify-content-between gap-2 p-4 border-top">
        {confirmDelete ? (
          <button type="button" className="btn btn-danger" onClick={onDelete}>
            <i className="fa-solid fa-trash me-1" aria-hidden="true"></i>Delete for good
          </button>
        ) : (
          <button type="button" className="btn btn-outline-danger" onClick={() => setConfirmDelete(true)}>
            <i className="fa-solid fa-trash me-1" aria-hidden="true"></i>Delete
          </button>
        )}
        <div className="d-flex gap-2">
          <button type="button" className="btn btn-outline-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving' : 'Save'}</button>
        </div>
      </div>
    </form>
  );
}
