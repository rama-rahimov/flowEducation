'use client';

import ActionMenu from '@/components/material-builder/ActionMenu';
import ExerciseEditor from '@/components/material-builder/ExerciseEditors';
import useDragSort from '@/components/material-builder/useDragSort';
import MediaAttachments from '@/components/media/MediaAttachments';
import { exerciseMeta, exerciseSummary, SECTION_KINDS, validateExercise } from '@/lib/lesson-content';

function ExerciseCard({
  exercise,
  index,
  total,
  selected,
  expanded,
  drag,
  otherSections,
  onSelect,
  onToggle,
  onChange,
  onDuplicate,
  onDelete,
  onMove,
  onMoveToSection,
}) {
  const meta = exerciseMeta(exercise.type);
  const issues = validateExercise(exercise);

  return (
    <article
      className={`flow-mb-exercise ${selected ? 'selected' : ''} ${expanded ? 'expanded' : ''} ${drag.itemClass(index)}`}
      {...drag.itemProps(index)}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(exercise.id);
      }}
    >
      <div className="flow-mb-exercise-head">
        <span className="flow-mb-drag-handle" {...drag.handleProps(index)} title="Drag to reorder" aria-hidden="true">
          <i className="fa-solid fa-grip-vertical"></i>
        </span>
        <span className={`flow-mb-type-icon small group-${meta.group}`}>
          <i className={`fa-solid ${meta.icon}`} aria-hidden="true"></i>
        </span>
        <button
          type="button"
          className="flow-mb-exercise-summary"
          onClick={(event) => {
            event.stopPropagation();
            onSelect(exercise.id);
            onToggle(exercise.id);
          }}
          aria-expanded={expanded}
        >
          <span className="flow-mb-exercise-type">
            {index + 1}. {meta.label}
          </span>
          <span className="flow-mb-exercise-title">{exercise.title || 'Untitled exercise'}</span>
          <span className="flow-mb-exercise-desc">
            {exercise.description ? `${exercise.description} · ` : ''}
            {exerciseSummary(exercise)}
          </span>
        </button>
        <div className="flow-mb-exercise-badges">
          {issues.length > 0 && (
            <span className="flow-mb-badge warning" title={issues.join('\n')}>
              <i className="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
              <span className="d-none d-xl-inline ms-1">Needs attention</span>
            </span>
          )}
          {!exercise.required && <span className="flow-mb-badge">Optional</span>}
          {Number(exercise.points) > 0 && <span className="flow-mb-badge points">{exercise.points} pts</span>}
        </div>
        <div className="flow-mb-exercise-actions" onClick={(event) => event.stopPropagation()}>
          <button
            type="button"
            className={`flow-mb-icon-button ${expanded ? 'active' : ''}`}
            onClick={() => {
              onSelect(exercise.id);
              onToggle(exercise.id);
            }}
            aria-label={expanded ? 'Close editor' : 'Edit exercise'}
            title={expanded ? 'Close editor' : 'Edit'}
          >
            <i className={`fa-solid ${expanded ? 'fa-chevron-up' : 'fa-pen'}`} aria-hidden="true"></i>
          </button>
          <button type="button" className="flow-mb-icon-button d-none d-sm-grid" onClick={() => onDuplicate(exercise.id)} aria-label="Duplicate exercise" title="Duplicate">
            <i className="fa-solid fa-copy" aria-hidden="true"></i>
          </button>
          <button type="button" className="flow-mb-icon-button danger d-none d-sm-grid" onClick={() => onDelete(exercise.id)} aria-label="Delete exercise" title="Delete">
            <i className="fa-solid fa-trash-can" aria-hidden="true"></i>
          </button>
          <ActionMenu
            label="More exercise actions"
            items={[
              { label: 'Edit', icon: 'fa-pen', onClick: () => { onSelect(exercise.id); onToggle(exercise.id); } },
              { label: 'Duplicate', icon: 'fa-copy', onClick: () => onDuplicate(exercise.id) },
              { label: 'Move up', icon: 'fa-arrow-up', disabled: index === 0, onClick: () => onMove(index, index - 1) },
              { label: 'Move down', icon: 'fa-arrow-down', disabled: index === total - 1, onClick: () => onMove(index, index + 1) },
              ...(otherSections.length ? [{ heading: 'Move to section' }] : []),
              ...otherSections.map((section) => ({
                label: section.title || 'Untitled section',
                icon: 'fa-arrow-right-to-bracket',
                onClick: () => onMoveToSection(exercise.id, section.id),
              })),
              { divider: true },
              { label: 'Delete', icon: 'fa-trash-can', danger: true, onClick: () => onDelete(exercise.id) },
            ]}
          />
        </div>
      </div>

      <div className="flow-mb-exercise-body-wrap">
        <div className="flow-mb-exercise-body" onClick={(event) => event.stopPropagation()}>
          {expanded && (
            <>
              <div className="row g-3 mb-3">
                <div className="col-md-5">
                  <label className="flow-label" htmlFor={`title-${exercise.id}`}>Exercise title</label>
                  <input
                    id={`title-${exercise.id}`}
                    className="form-control"
                    value={exercise.title}
                    onChange={(event) => onChange({ title: event.target.value })}
                    placeholder="Exercise title"
                  />
                </div>
                <div className="col-md-7">
                  <label className="flow-label" htmlFor={`desc-${exercise.id}`}>Short description</label>
                  <input
                    id={`desc-${exercise.id}`}
                    className="form-control"
                    value={exercise.description ?? ''}
                    onChange={(event) => onChange({ description: event.target.value })}
                    placeholder="One line the student sees under the title"
                  />
                </div>
              </div>
              {issues.length > 0 && (
                <div className="flow-mb-issues">
                  <i className="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
                  <span>{issues.join(' ')}</span>
                </div>
              )}
              <MediaAttachments
                label="Images and video"
                items={exercise.media}
                onChange={(media) => onChange({ media })}
              />
              <ExerciseEditor exercise={exercise} onChange={onChange} />
              <div className="d-flex justify-content-end mt-3">
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => onToggle(exercise.id)}>
                  <i className="fa-solid fa-check me-1" aria-hidden="true"></i>
                  Done
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

export default function SectionEditor({
  section,
  sectionIndex,
  sections,
  selectedExerciseId,
  expandedExerciseId,
  onPatchSection,
  onSelectExercise,
  onToggleExercise,
  onPatchExercise,
  onAddExercise,
  onDuplicateExercise,
  onDeleteExercise,
  onMoveExercise,
  onMoveExerciseToSection,
  onAddSection,
  onAssign,
  assignNote,
}) {
  const exercises = section?.exercises ?? [];
  const drag = useDragSort((from, to) => onMoveExercise(section.id, from, to));

  if (!section) {
    return (
      <main className="flow-mb-center">
        <div className="flow-mb-empty">
          <span className="flow-mb-empty-icon"><i className="fa-solid fa-layer-group" aria-hidden="true"></i></span>
          <h2 className="h5 mb-1">Start with a section</h2>
          <p className="text-secondary mb-3">Sections group exercises: vocabulary, reading, grammar, speaking.</p>
          <button type="button" className="btn btn-primary" onClick={onAddSection}>
            <i className="fa-solid fa-plus me-2" aria-hidden="true"></i>
            Add first section
          </button>
        </div>
      </main>
    );
  }

  const totalPoints = exercises.reduce((sum, item) => sum + (Number(item.points) || 0), 0);
  const otherSections = sections.filter((item) => item.id !== section.id);

  return (
    <main className="flow-mb-center" onClick={() => onSelectExercise(null)}>
      <div className={`flow-mb-section-header ${section.kind === 'homework' ? 'is-homework' : ''}`} onClick={(event) => event.stopPropagation()}>
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1">
          <span className="flow-mb-eyebrow">Section {sectionIndex + 1}</span>
          <div className="flow-mb-segmented flow-mb-kind" role="group" aria-label="Section type">
            {SECTION_KINDS.map((kind) => (
              <button
                key={kind.value}
                type="button"
                className={(section.kind ?? 'lesson') === kind.value ? 'active' : ''}
                aria-pressed={(section.kind ?? 'lesson') === kind.value}
                onClick={() => onPatchSection(section.id, { kind: kind.value })}
              >
                <i className={`fa-solid ${kind.icon} me-1`} aria-hidden="true"></i>
                {kind.label}
              </button>
            ))}
          </div>
        </div>
        {section.kind === 'homework' && (
          <div className="flow-mb-homework-note">
            <i className="fa-solid fa-house-laptop" aria-hidden="true"></i>
            <div className="flex-grow-1">
              <div className="fw-semibold">Homework section</div>
              <div className="small text-secondary">
                Students don&apos;t see it with the lesson. Assign it to a class or to chosen students with a deadline.
                {assignNote ? ` ${assignNote}` : ''}
              </div>
            </div>
            {onAssign && (
              <button type="button" className="btn btn-sm btn-primary" disabled={exercises.length === 0} onClick={() => onAssign(section.id)} title={exercises.length === 0 ? 'Add exercises first' : undefined}>
                <i className="fa-solid fa-paper-plane me-2" aria-hidden="true"></i>
                Assign Homework
              </button>
            )}
          </div>
        )}
        <input
          className="flow-mb-title-input h4"
          value={section.title}
          onChange={(event) => onPatchSection(section.id, { title: event.target.value })}
          placeholder="Section title"
          aria-label="Section title"
        />
        <textarea
          className="flow-mb-desc-input"
          rows={2}
          value={section.description ?? ''}
          onChange={(event) => onPatchSection(section.id, { description: event.target.value })}
          placeholder="Add a short description for this section…"
          aria-label="Section description"
        />
        <MediaAttachments
          label="Section images and video"
          items={section.media}
          onChange={(media) => onPatchSection(section.id, { media })}
        />
        <div className="flow-mb-section-stats">
          <span><i className="fa-solid fa-list-check me-1" aria-hidden="true"></i>{exercises.length} exercise{exercises.length === 1 ? '' : 's'}</span>
          <span><i className="fa-solid fa-star me-1" aria-hidden="true"></i>{totalPoints} points</span>
        </div>
      </div>

      {exercises.length === 0 ? (
        <div className="flow-mb-empty" onClick={(event) => event.stopPropagation()}>
          <span className="flow-mb-empty-icon"><i className="fa-solid fa-puzzle-piece" aria-hidden="true"></i></span>
          <h2 className="h6 mb-1">No exercises in this section yet</h2>
          <p className="text-secondary small mb-3">Add vocabulary, reading, grammar, listening or speaking tasks.</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onAddExercise(section.id)}>
            <i className="fa-solid fa-plus me-2" aria-hidden="true"></i>
            Add exercise
          </button>
        </div>
      ) : (
        <div className="flow-mb-exercise-list">
          {exercises.map((exercise, index) => (
            <ExerciseCard
              key={exercise.id}
              exercise={exercise}
              index={index}
              total={exercises.length}
              selected={selectedExerciseId === exercise.id}
              expanded={expandedExerciseId === exercise.id}
              drag={drag}
              otherSections={otherSections}
              onSelect={onSelectExercise}
              onToggle={onToggleExercise}
              onChange={(patch) => onPatchExercise(section.id, exercise.id, patch)}
              onDuplicate={(id) => onDuplicateExercise(section.id, id)}
              onDelete={(id) => onDeleteExercise(section.id, id)}
              onMove={(from, to) => onMoveExercise(section.id, from, to)}
              onMoveToSection={(id, targetId) => onMoveExerciseToSection(section.id, id, targetId)}
            />
          ))}
          <button
            type="button"
            className="flow-mb-add-exercise"
            onClick={(event) => {
              event.stopPropagation();
              onAddExercise(section.id);
            }}
          >
            <i className="fa-solid fa-plus" aria-hidden="true"></i>
            Add exercise
          </button>
        </div>
      )}
    </main>
  );
}
