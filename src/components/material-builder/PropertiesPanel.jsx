'use client';

import { useId } from 'react';
import { LEVELS, exerciseMeta, validateExercise } from '@/lib/lesson-content';
import { useI18n } from '@/components/I18nProvider';

const SETTINGS_FIELDS = {
  words: [
    { key: 'showAudio', kind: 'switch', label: 'ps.pronunciation', help: 'ps.pronunciationHelp' },
    { key: 'pictureGame', kind: 'switch', label: 'ps.pictureGame', help: 'ps.pictureGameHelp' },
  ],
  pairs: [
    { key: 'shuffle', kind: 'switch', label: 'ps.shuffleCards', help: 'ps.shuffleCardsHelp' },
  ],
  matching: [
    { key: 'shuffle', kind: 'switch', label: 'ps.shuffleRight' },
  ],
  story: [
    { key: 'translation', kind: 'switch', label: 'ps.translate', help: 'ps.translateHelp' },
    { key: 'dictionary', kind: 'switch', label: 'ps.dictionary', help: 'ps.dictionaryHelp' },
  ],
  reading: [
    { key: 'translation', kind: 'switch', label: 'ps.translate' },
    { key: 'dictionary', kind: 'switch', label: 'ps.dictionary' },
    { key: 'shuffle', kind: 'switch', label: 'ps.shuffleAnswers' },
  ],
  trueFalse: [
    { key: 'shuffle', kind: 'switch', label: 'ps.shuffleStatements' },
  ],
  choice: [
    { key: 'shuffle', kind: 'switch', label: 'ps.shuffleAnswers' },
  ],
  inlineChoice: [
    { key: 'shuffle', kind: 'switch', label: 'ps.shuffleOptions' },
  ],
  gaps: [
    { key: 'wordBank', kind: 'switch', label: 'ps.wordBank', help: 'ps.wordBankHelp' },
  ],
  listening: [
    { key: 'maxPlays', kind: 'number', label: 'ps.maxPlays', min: 0, max: 10, suffix: 'ps.plays', help: 'ps.maxPlaysHelp' },
    { key: 'showTranscript', kind: 'switch', label: 'ps.showTranscript' },
    { key: 'shuffle', kind: 'switch', label: 'ps.shuffleAnswers' },
  ],
  speaking: [
    { key: 'timeLimit', kind: 'number', label: 'ps.timeLimit', min: 0, max: 600, suffix: 'ps.sec', help: 'ps.zeroNoLimit' },
    { key: 'allowRetry', kind: 'switch', label: 'ps.allowRetry' },
  ],
  writing: [
    { key: 'minWords', kind: 'number', label: 'ps.minWords', min: 0, max: 2000 },
    { key: 'maxWords', kind: 'number', label: 'ps.maxWords', min: 0, max: 5000, help: 'ps.zeroNoLimit' },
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
  const { t } = useI18n();
  return (
    <aside className="flow-mb-panel flow-mb-properties" aria-label={t('mb.properties')}>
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
  const { t } = useI18n();
  const meta = exerciseMeta(exercise.type);
  const fields = SETTINGS_FIELDS[exercise.type] ?? [];
  const issues = validateExercise(exercise, t);
  const instructionsId = useId();
  const settings = exercise.settings ?? {};

  function patchSettings(patch) {
    onChange({ settings: { ...settings, ...patch } });
  }

  return (
    <PanelShell
      title={t('mb.properties')}
      subtitle={t(meta.label)}
      icon={(
        <span className={`flow-mb-type-icon small group-${meta.group}`}>
          <i className={`fa-solid ${meta.icon}`} aria-hidden="true"></i>
        </span>
      )}
    >
      <div className="flow-mb-prop-group">
        <div className="flow-mb-prop-heading">{t('mb.general')}</div>
        <label className="flow-label" htmlFor={instructionsId}>{t('hw.instructions')}</label>
        <textarea
          id={instructionsId}
          className="form-control form-control-sm"
          rows={3}
          value={exercise.instructions ?? ''}
          onChange={(event) => onChange({ instructions: event.target.value })}
          placeholder={t('mb.instructionsPh')}
        />
        <div className="mt-3">
          <NumberField
            label={t('mb.pointsLabel')}
            value={exercise.points}
            min={0}
            max={1000}
            suffix={t('mb.pts')}
            help={t('mb.pointsHelp')}
            onChange={(points) => onChange({ points })}
          />
          <div className="flow-mb-setting">
            <span className="flow-label">{t('common.status')}</span>
            <div className="flow-mb-segmented" role="group" aria-label={t('mb.requiredOrOptional')}>
              <button type="button" className={exercise.required ? 'active' : ''} onClick={() => onChange({ required: true })}>{t('mb.required')}</button>
              <button type="button" className={!exercise.required ? 'active' : ''} onClick={() => onChange({ required: false })}>{t('mb.optional')}</button>
            </div>
            <div className="flow-mb-help">
              {exercise.required
                ? t('mb.requiredHint')
                : t('mb.optionalHint')}
            </div>
          </div>
        </div>
      </div>

      <div className="flow-mb-prop-group">
        <div className="flow-mb-prop-heading">{t('mb.typeSettings', { type: t(meta.label) })}</div>
        {fields.length === 0 ? (
          <div className="flow-mb-help">{t('mb.noSettings')}</div>
        ) : fields.map((field) => (field.kind === 'switch' ? (
          <Switch
            key={field.key}
            label={t(field.label)}
            help={field.help ? t(field.help) : undefined}
            checked={settings[field.key]}
            onChange={(value) => patchSettings({ [field.key]: value })}
          />
        ) : (
          <NumberField
            key={field.key}
            label={t(field.label)}
            help={field.help ? t(field.help) : undefined}
            value={settings[field.key]}
            min={field.min}
            max={field.max}
            suffix={field.suffix ? t(field.suffix) : undefined}
            onChange={(value) => patchSettings({ [field.key]: value })}
          />
        )))}
      </div>

      <div className="flow-mb-prop-group">
        <div className="flow-mb-prop-heading">{t('mb.check')}</div>
        {issues.length === 0 ? (
          <div className="flow-mb-ready"><i className="fa-solid fa-circle-check me-2" aria-hidden="true"></i>{t('mb.ready')}</div>
        ) : (
          <ul className="flow-mb-issue-list">
            {issues.map((issue) => <li key={issue}>{issue}</li>)}
          </ul>
        )}
      </div>

      <div className="d-flex gap-2">
        <button type="button" className="btn btn-sm btn-outline-secondary flex-fill" onClick={onDuplicate}>
          <i className="fa-solid fa-copy me-1" aria-hidden="true"></i>
          {t('mb.duplicate')}
        </button>
        <button type="button" className="btn btn-sm btn-outline-danger flex-fill" onClick={onDelete}>
          <i className="fa-solid fa-trash-can me-1" aria-hidden="true"></i>
          {t('common.delete')}
        </button>
      </div>
    </PanelShell>
  );
}

function SectionProperties({ material, section, onPatchMaterial }) {
  const { t } = useI18n();
  const levelId = useId();
  const exercises = section?.exercises ?? [];
  const allExercises = material.sections.flatMap((item) => item.exercises ?? []);
  const totalPoints = allExercises.reduce((sum, item) => sum + (Number(item.points) || 0), 0);
  const required = allExercises.filter((item) => item.required).length;
  const needsAttention = allExercises.filter((item) => validateExercise(item, t).length > 0).length;

  return (
    <PanelShell title={t('mb.properties')} subtitle={t('mb.selectExercise')}>
      {section && (
        <div className="flow-mb-prop-group">
          <div className="flow-mb-prop-heading">{t('mb.thisSection')}</div>
          <dl className="flow-mb-stats">
            <div><dt>{t('mb.exercises')}</dt><dd>{exercises.length}</dd></div>
            <div><dt>{t('mb.pointsLabel')}</dt><dd>{exercises.reduce((sum, item) => sum + (Number(item.points) || 0), 0)}</dd></div>
          </dl>
        </div>
      )}
      <div className="flow-mb-prop-group">
        <div className="flow-mb-prop-heading">{t('mb.material')}</div>
        <label className="flow-label" htmlFor={levelId}>{t('mb.level')}</label>
        <select
          id={levelId}
          className="form-select form-select-sm mb-3"
          value={material.level || 'A1'}
          onChange={(event) => onPatchMaterial({ level: event.target.value })}
        >
          {LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
        </select>
        <dl className="flow-mb-stats">
          <div><dt>{t('mb.sections')}</dt><dd>{material.sections.length}</dd></div>
          <div><dt>{t('mb.exercises')}</dt><dd>{allExercises.length}</dd></div>
          <div><dt>{t('mb.required')}</dt><dd>{required}</dd></div>
          <div><dt>{t('mb.totalPoints')}</dt><dd>{totalPoints}</dd></div>
        </dl>
        {needsAttention > 0 ? (
          <div className="flow-mb-issues mt-3 mb-0">
            <i className="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
            <span>{t('mb.needAttention', { count: needsAttention })}</span>
          </div>
        ) : allExercises.length > 0 && (
          <div className="flow-mb-ready mt-3"><i className="fa-solid fa-circle-check me-2" aria-hidden="true"></i>{t('mb.allReady')}</div>
        )}
      </div>
      <div className="flow-mb-tip">
        <i className="fa-regular fa-lightbulb" aria-hidden="true"></i>
        <span>{t('mb.tipBefore')} <i className="fa-solid fa-grip-vertical mx-1" aria-hidden="true"></i> {t('mb.tipAfter')}</span>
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
