'use client';

import { useEffect, useMemo, useState } from 'react';
import ModalShell from '@/components/ModalShell';
import WordTrainer from '@/components/WordTrainer';
import { EmptyState, LoadingBlock, PageHeader, StatusPill } from '@/components/student/StudentUi';
import { speakText } from '@/lib/lesson-content';
import { importLegacyDictionary, relativeTime, studentApi } from '@/lib/student';
import { useI18n } from '@/components/I18nProvider';

const TABS = [
  { id: 'to_learn', label: 'words.toLearn', stat: 'toLearn', icon: 'fa-seedling' },
  { id: 'review', label: 'words.review', stat: 'review', icon: 'fa-rotate' },
  { id: 'learned', label: 'words.learned', stat: 'learned', icon: 'fa-circle-check' },
  { id: 'all', label: 'common.all', stat: 'total', icon: 'fa-list' },
];

const EMPTY_FORM = { word: '', translation: '', meaning: '', pronunciation: '' };

function StageDots({ stage, max }) {
  const { t } = useI18n();
  const text = t('words.step', { n: Math.min(stage, max), max });
  return (
    <span className="flow-st-stage" aria-label={text} title={text}>
      {Array.from({ length: max }, (_, index) => <span key={index} className={index < stage ? 'on' : ''}></span>)}
    </span>
  );
}

function WordForm({ initial, onSubmit, onClose, title }) {
  const { t } = useI18n();
  const [form, setForm] = useState(initial ?? EMPTY_FORM);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!form.word.trim()) {
      setError(t('words.enterWord'));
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
            {field('word', t('words.word'), t('words.wordPh'))}
            {field('translation', t('words.translation'), t('words.translationPh'))}
            {field('pronunciation', t('words.pronunciation'), 'e.g. /ˈkɒnfɪdənt/')}
            {field('meaning', t('words.meaning'), t('words.meaningPh'))}
          </div>
        </div>
        <div className="d-flex justify-content-end gap-2 p-4 border-top">
          <button type="button" className="btn btn-outline-secondary" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <i className="fa-solid fa-check me-1" aria-hidden="true"></i>
            {busy ? t('profile.saving') : t('profile.save')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export default function StudentWords({ user }) {
  const { t } = useI18n();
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
        if (moved) setNotice(t('words.moved', { count: moved }));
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
    setNotice(result.existed ? t('words.exists', { word: result.word }) : t('words.added', { word: result.word }));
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
        title={t('nav.myWords')}
        subtitle={t('words.subtitle')}
        actions={(
          <>
            <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setModal({ mode: 'add' })}>
              <i className="fa-solid fa-plus me-1" aria-hidden="true"></i>{t('words.addWord')}
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!stats || stats.toLearn + stats.review === 0}
              onClick={() => setTraining(practiceDeck())}
            >
              <i className="fa-solid fa-play me-1" aria-hidden="true"></i>{t('words.practise')}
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
                <span className="flow-st-word-stat-label"><i className={`fa-solid ${item.icon} me-1`} aria-hidden="true"></i>{t(item.label)}</span>
              </button>
            ))}
            <div className="flow-st-word-stat static">
              <span className="flow-st-word-stat-value"><i className="fa-solid fa-fire me-1 text-warning" aria-hidden="true"></i>{stats.streak}</span>
              <span className="flow-st-word-stat-label">{t('words.daysInRow', { count: stats.streak })}</span>
            </div>
            <div className="flow-st-word-stat static">
              <span className="flow-st-word-stat-value">{stats.learnedPerWeek}</span>
              <span className="flow-st-word-stat-label">{t('words.perWeek')}</span>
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
          title={t('words.emptyTitle')}
          action={<button type="button" className="btn btn-primary btn-sm" onClick={() => setModal({ mode: 'add' })}>{t('words.addFirst')}</button>}
        >
          {t('words.emptyText')}
        </EmptyState>
      )}

      {data && data.items.length > 0 && !training && (
        <section className="flow-card">
          <div className="d-flex flex-wrap align-items-center gap-2 p-3 border-bottom">
            <div className="flow-mb-chips" role="tablist" aria-label={t('words.groups')}>
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  className={`flow-mb-chip ${tab === item.id ? 'active' : ''}`}
                  onClick={() => setTab(item.id)}
                >
                  {t(item.label)} · {stats[item.stat]}
                </button>
              ))}
            </div>
            <input
              className="form-control form-control-sm ms-md-auto flow-st-search"
              placeholder={t('words.search')}
              aria-label={t('words.search')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>

          {visible.length === 0 ? (
            <div className="p-4 text-secondary small">
              {tab === 'review' ? t('words.noneDue') : t('words.noneHere')}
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
                      <button type="button" className="flow-sound-button" aria-label={t('words.play', { word: item.word })} onClick={() => speakText(item.word)}>
                        <i className="fa-solid fa-volume-high" aria-hidden="true"></i>
                      </button>
                    </div>
                    <div className="small">{item.translation || <span className="text-secondary">{t('words.noTranslation')}</span>}</div>
                    {item.meaning && <div className="text-secondary small text-truncate">{item.meaning}</div>}
                  </div>
                  <div className="flow-st-word-side">
                    {item.category === 'learned' ? (
                      <StatusPill tone="success" icon="fa-circle-check">{t('words.learned')}</StatusPill>
                    ) : item.category === 'review' ? (
                      <StatusPill tone="warning" icon="fa-rotate">{t('words.reviewNow')}</StatusPill>
                    ) : (
                      <span className="text-secondary small">{item.nextReviewAt && new Date(item.nextReviewAt) > new Date() ? t('words.nextAt', { when: relativeTime(item.nextReviewAt, t) }) : t('words.new')}</span>
                    )}
                    {item.category !== 'learned' && <StageDots stage={item.stage} max={item.maxStage} />}
                  </div>
                  <div className="d-flex gap-1">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      title={item.category === 'learned' ? t('words.learnAgain') : t('words.markLearned')}
                      aria-label={item.category === 'learned' ? t('words.learnAgainWord', { word: item.word }) : t('words.markLearnedWord', { word: item.word })}
                      onClick={() => setStatus(item, item.category === 'learned' ? 'learning' : 'learned')}
                    >
                      <i className={`fa-solid ${item.category === 'learned' ? 'fa-rotate-left' : 'fa-check'}`} aria-hidden="true"></i>
                    </button>
                    <button type="button" className="btn btn-sm btn-outline-secondary" title={t('common.edit')} aria-label={t('words.editWord', { word: item.word })} onClick={() => setModal({ mode: 'edit', item })}>
                      <i className="fa-solid fa-pen" aria-hidden="true"></i>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {modal?.mode === 'add' && <WordForm title={t('words.addTitle')} onSubmit={saveNew} onClose={() => setModal(null)} />}
      {modal?.mode === 'edit' && (
        <ModalShell title={t('words.editTitle', { word: modal.item.word })} onClose={() => setModal(null)}>
          <WordEdit item={modal.item} onSave={saveEdit} onDelete={() => remove(modal.item)} onClose={() => setModal(null)} />
        </ModalShell>
      )}
    </div>
  );
}

function WordEdit({ item, onSave, onDelete, onClose }) {
  const { t } = useI18n();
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
            ['word', t('words.word')],
            ['translation', t('words.translation')],
            ['pronunciation', t('words.pronunciation')],
            ['meaning', t('words.meaning')],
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
            <i className="fa-solid fa-trash me-1" aria-hidden="true"></i>{t('common.deleteForGood')}
          </button>
        ) : (
          <button type="button" className="btn btn-outline-danger" onClick={() => setConfirmDelete(true)}>
            <i className="fa-solid fa-trash me-1" aria-hidden="true"></i>{t('common.delete')}
          </button>
        )}
        <div className="d-flex gap-2">
          <button type="button" className="btn btn-outline-secondary" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? t('profile.saving') : t('profile.save')}</button>
        </div>
      </div>
    </form>
  );
}
