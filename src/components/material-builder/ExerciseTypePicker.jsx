'use client';

import { useEffect, useMemo, useState } from 'react';
import ModalShell from '@/components/ModalShell';
import { EXERCISE_GROUPS, EXERCISE_TYPES } from '@/lib/lesson-content';
import { useI18n } from '@/components/I18nProvider';

export default function ExerciseTypePicker({ sectionTitle, onPick, onClose }) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('all');

  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const types = useMemo(() => {
    const term = query.trim().toLowerCase();
    return EXERCISE_TYPES.filter((type) => (group === 'all' || type.group === group)
      && (!term || `${t(type.label)} ${t(type.hint)}`.toLowerCase().includes(term)));
  }, [query, group, t]);

  return (
    <ModalShell title={t('mb.addExercise')} onClose={onClose} wide>
      <div className="p-4 flow-mb-picker">
        {sectionTitle && <div className="text-secondary small mb-3">{t('mb.addingTo')} <strong>{sectionTitle}</strong></div>}
        <div className="flow-student-search mb-3">
          <i className="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
          <input
            className="form-control"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('mb.searchTypes')}
            autoFocus
          />
        </div>
        <div className="flow-mb-chips mb-3">
          {[{ id: 'all', label: 'common.all' }, ...EXERCISE_GROUPS].map((item) => (
            <button
              key={item.id}
              type="button"
              className={`flow-mb-chip ${group === item.id ? 'active' : ''}`}
              onClick={() => setGroup(item.id)}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
        {types.length === 0 ? (
          <div className="flow-empty-materials">{t('mb.noTypes')}</div>
        ) : (
          <div className="flow-mb-type-grid">
            {types.map((type) => (
              <button key={type.value} type="button" className="flow-mb-type-card" onClick={() => onPick(type.value)}>
                <span className={`flow-mb-type-icon group-${type.group}`}>
                  <i className={`fa-solid ${type.icon}`} aria-hidden="true"></i>
                </span>
                <span className="flow-mb-type-text">
                  <span className="flow-mb-type-name">{t(type.label)}</span>
                  <span className="flow-mb-type-hint">{t(type.hint)}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </ModalShell>
  );
}
