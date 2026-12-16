'use client';

import { useEffect, useRef, useState } from 'react';
import ActionMenu from '@/components/material-builder/ActionMenu';
import useDragSort from '@/components/material-builder/useDragSort';
import { useI18n } from '@/components/I18nProvider';

function RenameInput({ value, onDone }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(value);
  const ref = useRef(null);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  function finish(commit) {
    onDone(commit ? draft.trim() || value : value);
  }

  return (
    <input
      ref={ref}
      className="form-control form-control-sm"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => finish(true)}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === 'Enter') finish(true);
        if (event.key === 'Escape') finish(false);
      }}
      aria-label={t('mb.sectionName')}
    />
  );
}

export default function SectionsPanel({
  sections,
  selectedId,
  issuesBySection,
  onSelect,
  onAdd,
  onAddHomework,
  onSetKind,
  onAssign,
  onRename,
  onDuplicate,
  onDelete,
  onMove,
}) {
  const { t } = useI18n();
  const [renamingId, setRenamingId] = useState(null);
  const drag = useDragSort(onMove);

  return (
    <aside className="flow-mb-panel flow-mb-sections" aria-label={t('mb.sections')}>
      <div className="flow-mb-panel-head">
        <div>
          <div className="flow-mb-panel-title">{t('mb.sections')}</div>
          <div className="flow-mb-panel-subtitle">{t('mb.inThisMaterial', { count: sections.length })}</div>
        </div>
        <button type="button" className="flow-mb-icon-button primary" onClick={onAdd} aria-label={t('mb.addSection')} title={t('mb.addSection')}>
          <i className="fa-solid fa-plus" aria-hidden="true"></i>
        </button>
      </div>

      <div className="flow-mb-panel-body">
        {sections.length === 0 ? (
          <div className="flow-mb-panel-empty">
            <i className="fa-regular fa-folder-open" aria-hidden="true"></i>
            <span>{t('mb.noSections')}</span>
          </div>
        ) : (
          <ol className="flow-mb-section-list">
            {sections.map((section, index) => {
              const count = section.exercises?.length ?? 0;
              const issues = issuesBySection[section.id] ?? 0;
              const homework = section.kind === 'homework';
              return (
                <li
                  key={section.id}
                  className={`flow-mb-section-item ${homework ? 'is-homework' : ''} ${selectedId === section.id ? 'active' : ''} ${drag.itemClass(index)}`}
                  {...drag.itemProps(index)}
                >
                  <span className="flow-mb-drag-handle" {...drag.handleProps(index)} title={t('mb.drag')} aria-hidden="true">
                    <i className="fa-solid fa-grip-vertical"></i>
                  </span>
                  {renamingId === section.id ? (
                    <div className="flex-grow-1 min-w-0">
                      <RenameInput
                        value={section.title}
                        onDone={(title) => {
                          onRename(section.id, title);
                          setRenamingId(null);
                        }}
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="flow-mb-section-button"
                      onClick={() => onSelect(section.id)}
                      onDoubleClick={() => setRenamingId(section.id)}
                    >
                      <span className="flow-mb-section-index" title={homework ? t('hw.section') : t('mb.lessonSection')}>
                        {homework ? <i className="fa-solid fa-house-laptop" aria-hidden="true"></i> : index + 1}
                      </span>
                      <span className="flow-mb-section-text">
                        <span className="flow-mb-section-name">{section.title || t('mb.untitledSection')}</span>
                        <span className="flow-mb-section-meta">
                          {homework && <span className="flow-homework-tag">{t('hw.homework')}</span>}
                          {t('st.exerciseCount', { count })}
                          {issues > 0 && (
                            <span className="flow-mb-warning-dot" title={t('mb.needAttention', { count: issues })}>
                              <i className="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
                              {issues}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  )}
                  <ActionMenu
                    className="flow-mb-row-menu"
                    label={t('mb.actionsFor', { title: section.title || t('mb.untitledSection') })}
                    items={[
                      { label: t('mb.rename'), icon: 'fa-pen', onClick: () => setRenamingId(section.id) },
                      homework
                        ? { label: t('mb.makeLesson'), icon: 'fa-chalkboard', onClick: () => onSetKind(section.id, 'lesson') }
                        : { label: t('mb.makeHomework'), icon: 'fa-house-laptop', onClick: () => onSetKind(section.id, 'homework') },
                      ...(homework && onAssign
                        ? [{ label: t('hw.assign'), icon: 'fa-paper-plane', disabled: count === 0, onClick: () => onAssign(section.id) }]
                        : []),
                      { label: t('mb.duplicate'), icon: 'fa-copy', onClick: () => onDuplicate(section.id) },
                      { label: t('mb.moveUp'), icon: 'fa-arrow-up', disabled: index === 0, onClick: () => onMove(index, index - 1) },
                      { label: t('mb.moveDown'), icon: 'fa-arrow-down', disabled: index === sections.length - 1, onClick: () => onMove(index, index + 1) },
                      { divider: true },
                      { label: t('common.delete'), icon: 'fa-trash-can', danger: true, onClick: () => onDelete(section.id) },
                    ]}
                  />
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="flow-mb-panel-foot d-flex flex-column gap-2">
        <button type="button" className="btn btn-outline-primary btn-sm w-100" onClick={onAdd}>
          <i className="fa-solid fa-plus me-2" aria-hidden="true"></i>
          {t('mb.addSection')}
        </button>
        <button type="button" className="btn btn-outline-secondary btn-sm w-100" onClick={onAddHomework}>
          <i className="fa-solid fa-house-laptop me-2" aria-hidden="true"></i>
          {t('mb.addHomework')}
        </button>
      </div>
    </aside>
  );
}
