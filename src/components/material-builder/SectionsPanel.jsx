'use client';

import { useEffect, useRef, useState } from 'react';
import ActionMenu from '@/components/material-builder/ActionMenu';
import useDragSort from '@/components/material-builder/useDragSort';

function RenameInput({ value, onDone }) {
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
      aria-label="Section name"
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
  const [renamingId, setRenamingId] = useState(null);
  const drag = useDragSort(onMove);

  return (
    <aside className="flow-mb-panel flow-mb-sections" aria-label="Sections">
      <div className="flow-mb-panel-head">
        <div>
          <div className="flow-mb-panel-title">Sections</div>
          <div className="flow-mb-panel-subtitle">{sections.length} in this material</div>
        </div>
        <button type="button" className="flow-mb-icon-button primary" onClick={onAdd} aria-label="Add section" title="Add section">
          <i className="fa-solid fa-plus" aria-hidden="true"></i>
        </button>
      </div>

      <div className="flow-mb-panel-body">
        {sections.length === 0 ? (
          <div className="flow-mb-panel-empty">
            <i className="fa-regular fa-folder-open" aria-hidden="true"></i>
            <span>No sections yet</span>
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
                  <span className="flow-mb-drag-handle" {...drag.handleProps(index)} title="Drag to reorder" aria-hidden="true">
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
                      <span className="flow-mb-section-index" title={homework ? 'Homework section' : 'Lesson section'}>
                        {homework ? <i className="fa-solid fa-house-laptop" aria-hidden="true"></i> : index + 1}
                      </span>
                      <span className="flow-mb-section-text">
                        <span className="flow-mb-section-name">{section.title || 'Untitled section'}</span>
                        <span className="flow-mb-section-meta">
                          {homework && <span className="flow-homework-tag">Homework</span>}
                          {count} exercise{count === 1 ? '' : 's'}
                          {issues > 0 && (
                            <span className="flow-mb-warning-dot" title={`${issues} exercise${issues === 1 ? '' : 's'} need attention`}>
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
                    label={`Actions for ${section.title}`}
                    items={[
                      { label: 'Rename', icon: 'fa-pen', onClick: () => setRenamingId(section.id) },
                      homework
                        ? { label: 'Make it a lesson section', icon: 'fa-chalkboard', onClick: () => onSetKind(section.id, 'lesson') }
                        : { label: 'Make it Homework', icon: 'fa-house-laptop', onClick: () => onSetKind(section.id, 'homework') },
                      ...(homework && onAssign
                        ? [{ label: 'Assign Homework', icon: 'fa-paper-plane', disabled: count === 0, onClick: () => onAssign(section.id) }]
                        : []),
                      { label: 'Duplicate', icon: 'fa-copy', onClick: () => onDuplicate(section.id) },
                      { label: 'Move up', icon: 'fa-arrow-up', disabled: index === 0, onClick: () => onMove(index, index - 1) },
                      { label: 'Move down', icon: 'fa-arrow-down', disabled: index === sections.length - 1, onClick: () => onMove(index, index + 1) },
                      { divider: true },
                      { label: 'Delete', icon: 'fa-trash-can', danger: true, onClick: () => onDelete(section.id) },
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
          Add section
        </button>
        <button type="button" className="btn btn-outline-secondary btn-sm w-100" onClick={onAddHomework}>
          <i className="fa-solid fa-house-laptop me-2" aria-hidden="true"></i>
          Add homework
        </button>
      </div>
    </aside>
  );
}
