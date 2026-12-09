'use client';

import { useId } from 'react';
import { LEVELS, exerciseMeta, validateExercise } from '@/lib/lesson-content';

const SETTINGS_FIELDS = {
  words: [
    { key: 'showAudio', kind: 'switch', label: 'Pronunciation button', help: 'Students can listen to every word.' },
    { key: 'pictureGame', kind: 'switch', label: 'Picture game', help: 'Shows random pictures of the words; the student names the word, a tap on the picture shows the answer.' },
  ],
  pairs: [
    { key: 'shuffle', kind: 'switch', label: 'Shuffle cards', help: 'Cards appear in a random order.' },
  ],
  matching: [
    { key: 'shuffle', kind: 'switch', label: 'Shuffle right column' },
  ],
  story: [
    { key: 'translation', kind: 'switch', label: 'Select to translate', help: 'Selecting a word opens a translation popup with audio.' },
    { key: 'dictionary', kind: 'switch', label: 'Save to dictionary', help: 'Students can save words to their dictionary.' },
  ],
  reading: [
    { key: 'translation', kind: 'switch', label: 'Select to translate' },
    { key: 'dictionary', kind: 'switch', label: 'Save to dictionary' },
    { key: 'shuffle', kind: 'switch', label: 'Shuffle answer options' },
  ],
  trueFalse: [
    { key: 'shuffle', kind: 'switch', label: 'Shuffle statements' },
  ],
  choice: [
    { key: 'shuffle', kind: 'switch', label: 'Shuffle answer options' },
  ],
  inlineChoice: [
    { key: 'shuffle', kind: 'switch', label: 'Shuffle options' },
  ],
  gaps: [
    { key: 'wordBank', kind: 'switch', label: 'Show word bank', help: 'Shows all answers above the sentences as hints.' },
  ],
  listening: [
    { key: 'maxPlays', kind: 'number', label: 'Listening limit', min: 0, max: 10, suffix: 'plays', help: 'How many times the student can play the audio. 0 means no limit.' },
    { key: 'showTranscript', kind: 'switch', label: 'Show transcript after answering' },
    { key: 'shuffle', kind: 'switch', label: 'Shuffle answer options' },
  ],
  speaking: [
    { key: 'timeLimit', kind: 'number', label: 'Time limit', min: 0, max: 600, suffix: 'sec', help: '0 means no limit.' },
    { key: 'allowRetry', kind: 'switch', label: 'Allow re-recording' },
  ],
  writing: [
    { key: 'minWords', kind: 'number', label: 'Minimum words', min: 0, max: 2000 },
    { key: 'maxWords', kind: 'number', label: 'Maximum words', min: 0, max: 5000, help: '0 means no limit.' },
  ],
};

function Switch({ label, help, checked, onChange }) {
  const id = useId();
  return (
    <div className="flow-mb-setting">
      <div className="form-check form-switch mb-0">
        <input
          className="form-check-input"
          type="checkbox"
          role="switch"
          id={id}
          checked={Boolean(checked)}
          onChange={(event) => onChange(event.target.checked)}
        />
        <label className="form-check-label small fw-semibold" htmlFor={id}>{label}</label>
      </div>
      {help && <div className="flow-mb-help">{help}</div>}
    </div>
  );
}

function NumberField({ label, help, value, min, max, suffix, onChange }) {
  const id = useId();
  return (
    <div className="flow-mb-setting">
      <label className="flow-label" htmlFor={id}>{label}</label>
      <div className="input-group input-group-sm">
        <input
          id={id}
          type="number"
          className="form-control"
          value={value ?? 0}
          min={min}
          max={max}
          onChange={(event) => {
            const next = Number(event.target.value);
            onChange(Number.isFinite(next) ? Math.min(Math.max(next, min ?? 0), max ?? next) : 0);
          }}
        />
        {suffix && <span className="input-group-text">{suffix}</span>}
      </div>
      {help && <div className="flow-mb-help">{help}</div>}
    </div>
  );
}

function PanelShell({ title, subtitle, icon, children }) {
  return (
    <aside className="flow-mb-panel flow-mb-properties" aria-label="Properties">
      <div className="flow-mb-panel-head">
        <div className="d-flex align-items-center gap-2 min-w-0">
          {icon}
          <div className="min-w-0">
            <div className="flow-mb-panel-title">{title}</div>
            {subtitle && <div className="flow-mb-panel-subtitle text-truncate">{subtitle}</div>}
          </div>
        </div>
      </div>
      <div className="flow-mb-panel-body">{children}</div>
    </aside>
  );
}

function ExerciseProperties({ exercise, onChange, onDuplicate, onDelete }) {
  const meta = exerciseMeta(exercise.type);
  const fields = SETTINGS_FIELDS[exercise.type] ?? [];
  const issues = validateExercise(exercise);
  const instructionsId = useId();
  const settings = exercise.settings ?? {};

  function patchSettings(patch) {
    onChange({ settings: { ...settings, ...patch } });
  }

  return (
    <PanelShell
      title="Properties"
      subtitle={meta.label}
      icon={(
        <span className={`flow-mb-type-icon small group-${meta.group}`}>
          <i className={`fa-solid ${meta.icon}`} aria-hidden="true"></i>
        </span>
      )}
    >
      <div className="flow-mb-prop-group">
        <div className="flow-mb-prop-heading">General</div>
        <label className="flow-label" htmlFor={instructionsId}>Instructions</label>
        <textarea
          id={instructionsId}
          className="form-control form-control-sm"
          rows={3}
          value={exercise.instructions ?? ''}
          onChange={(event) => onChange({ instructions: event.target.value })}
          placeholder="For example: Read the text and choose the correct answer."
        />
        <div className="mt-3">
          <NumberField
            label="Points"
            value={exercise.points}
            min={0}
            max={1000}
            suffix="pts"
            help="How many points the student gets for this exercise. They add up to the lesson score. Use 0 for exercises without a score, like a grammar scheme."
            onChange={(points) => onChange({ points })}
          />
          <div className="flow-mb-setting">
            <span className="flow-label">Status</span>
            <div className="flow-mb-segmented" role="group" aria-label="Required or optional">
              <button type="button" className={exercise.required ? 'active' : ''} onClick={() => onChange({ required: true })}>Required</button>
              <button type="button" className={!exercise.required ? 'active' : ''} onClick={() => onChange({ required: false })}>Optional</button>
            </div>
            <div className="flow-mb-help">
              {exercise.required
                ? 'Required: the student must do this exercise to finish the lesson.'
                : 'Optional: extra practice. The student can skip it and still finish the lesson.'}
            </div>
          </div>
        </div>
      </div>

      <div className="flow-mb-prop-group">
        <div className="flow-mb-prop-heading">{meta.label} settings</div>
        {fields.length === 0 ? (
          <div className="flow-mb-help">This exercise type has no extra settings.</div>
        ) : fields.map((field) => (field.kind === 'switch' ? (
          <Switch
            key={field.key}
            label={field.label}
            help={field.help}
            checked={settings[field.key]}
            onChange={(value) => patchSettings({ [field.key]: value })}
          />
        ) : (
          <NumberField
            key={field.key}
            label={field.label}
            help={field.help}
            value={settings[field.key]}
            min={field.min}
            max={field.max}
            suffix={field.suffix}
            onChange={(value) => patchSettings({ [field.key]: value })}
          />
        )))}
      </div>

      <div className="flow-mb-prop-group">
        <div className="flow-mb-prop-heading">Check</div>
        {issues.length === 0 ? (
          <div className="flow-mb-ready"><i className="fa-solid fa-circle-check me-2" aria-hidden="true"></i>Ready for students</div>
        ) : (
          <ul className="flow-mb-issue-list">
            {issues.map((issue) => <li key={issue}>{issue}</li>)}
          </ul>
        )}
      </div>

      <div className="d-flex gap-2">
        <button type="button" className="btn btn-sm btn-outline-secondary flex-fill" onClick={onDuplicate}>
          <i className="fa-solid fa-copy me-1" aria-hidden="true"></i>
          Duplicate
        </button>
        <button type="button" className="btn btn-sm btn-outline-danger flex-fill" onClick={onDelete}>
          <i className="fa-solid fa-trash-can me-1" aria-hidden="true"></i>
          Delete
        </button>
      </div>
    </PanelShell>
  );
}

function SectionProperties({ material, section, onPatchMaterial }) {
  const levelId = useId();
  const exercises = section?.exercises ?? [];
  const allExercises = material.sections.flatMap((item) => item.exercises ?? []);
  const totalPoints = allExercises.reduce((sum, item) => sum + (Number(item.points) || 0), 0);
  const required = allExercises.filter((item) => item.required).length;
  const needsAttention = allExercises.filter((item) => validateExercise(item).length > 0).length;

  return (
    <PanelShell title="Properties" subtitle="Select an exercise to edit its settings">
      {section && (
        <div className="flow-mb-prop-group">
          <div className="flow-mb-prop-heading">This section</div>
          <dl className="flow-mb-stats">
            <div><dt>Exercises</dt><dd>{exercises.length}</dd></div>
            <div><dt>Points</dt><dd>{exercises.reduce((sum, item) => sum + (Number(item.points) || 0), 0)}</dd></div>
          </dl>
        </div>
      )}
      <div className="flow-mb-prop-group">
        <div className="flow-mb-prop-heading">Material</div>
        <label className="flow-label" htmlFor={levelId}>Level</label>
        <select
          id={levelId}
          className="form-select form-select-sm mb-3"
          value={material.level || 'A1'}
          onChange={(event) => onPatchMaterial({ level: event.target.value })}
        >
          {LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
        </select>
        <dl className="flow-mb-stats">
          <div><dt>Sections</dt><dd>{material.sections.length}</dd></div>
          <div><dt>Exercises</dt><dd>{allExercises.length}</dd></div>
          <div><dt>Required</dt><dd>{required}</dd></div>
          <div><dt>Total points</dt><dd>{totalPoints}</dd></div>
        </dl>
        {needsAttention > 0 ? (
          <div className="flow-mb-issues mt-3 mb-0">
            <i className="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
            <span>{needsAttention} exercise{needsAttention === 1 ? ' needs' : 's need'} attention before publishing.</span>
          </div>
        ) : allExercises.length > 0 && (
          <div className="flow-mb-ready mt-3"><i className="fa-solid fa-circle-check me-2" aria-hidden="true"></i>All exercises are ready</div>
        )}
      </div>
      <div className="flow-mb-tip">
        <i className="fa-regular fa-lightbulb" aria-hidden="true"></i>
        <span>Drag sections and exercises by the <i className="fa-solid fa-grip-vertical mx-1" aria-hidden="true"></i> handle to reorder them. Double-click a section to rename it.</span>
      </div>
    </PanelShell>
  );
}

export default function PropertiesPanel({ material, section, exercise, onPatchMaterial, onPatchExercise, onDuplicateExercise, onDeleteExercise }) {
  if (exercise) {
    return (
      <ExerciseProperties
        key={exercise.id}
        exercise={exercise}
        onChange={onPatchExercise}
        onDuplicate={onDuplicateExercise}
        onDelete={onDeleteExercise}
      />
    );
  }
  return <SectionProperties material={material} section={section} onPatchMaterial={onPatchMaterial} />;
}
