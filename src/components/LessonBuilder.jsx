'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import LessonPlayer from '@/components/LessonPlayer';
import ModalShell from '@/components/ModalShell';
import { ConfirmProvider, quote, useConfirm } from '@/components/material-builder/ConfirmDialog';
import ExerciseTypePicker from '@/components/material-builder/ExerciseTypePicker';
import PropertiesPanel from '@/components/material-builder/PropertiesPanel';
import SectionEditor from '@/components/material-builder/SectionEditor';
import SectionsPanel from '@/components/material-builder/SectionsPanel';
import AssignHomeworkModal from '@/components/teacher/AssignHomeworkModal';
import {
  LEVELS,
  cloneWithNewIds,
  createExercise,
  createSection,
  exerciseMeta,
  moveItem,
  normalizeMaterial,
  validateExercise,
} from '@/lib/lesson-content';
import { getMaterial, publishMaterial, updateMaterial } from '@/lib/materials';

const AUTOSAVE_DELAY = 700;

/** The fields of a material that the builder edits and saves to the server. */
function savePayload(material) {
  return { title: material.title, level: material.level || 'A1', sections: material.sections };
}

function timeLabel(date) {
  if (!date) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function SaveStatus({ state }) {
  if (state.status === 'saving') {
    return (
      <span className="flow-mb-save-status saving">
        <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>
        Saving…
      </span>
    );
  }
  if (state.status === 'error') {
    return (
      <span className="flow-mb-save-status error" title={state.message}>
        <i className="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
        Not saved
      </span>
    );
  }
  return (
    <span className="flow-mb-save-status saved">
      <i className="fa-solid fa-cloud" aria-hidden="true"></i>
      {state.at ? `Saved at ${timeLabel(state.at)}` : 'All changes saved'}
    </span>
  );
}

export default function LessonBuilder(props) {
  return (
    <ConfirmProvider>
      <Builder {...props} />
    </ConfirmProvider>
  );
}

function Builder({ materialId, user, initialMode = 'preview' }) {
  const confirm = useConfirm();
  const [material, setMaterial] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState(initialMode === 'edit' ? 'edit' : 'preview');
  const [previewDevice, setPreviewDevice] = useState('desktop');
  const [selectedSectionId, setSelectedSectionId] = useState(null);
  const [selectedExerciseId, setSelectedExerciseId] = useState(null);
  const [expandedExerciseId, setExpandedExerciseId] = useState(null);
  const [saveState, setSaveState] = useState({ status: 'saved', at: null });
  const [toast, setToast] = useState(null);
  const [pickerSectionId, setPickerSectionId] = useState(null);
  const [publishIssues, setPublishIssues] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [assignSectionId, setAssignSectionId] = useState(null);
  const [assigned, setAssigned] = useState([]);
  const changeCount = useRef(0);
  const toastTimer = useRef(null);
  const latest = useRef(null);
  const saving = useRef(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    setLoadError('');
    getMaterial(materialId)
      .then((found) => {
        if (cancelled) return;
        const normalized = normalizeMaterial(found);
        changeCount.current = 0;
        setMaterial(normalized);
        setSelectedSectionId(normalized?.sections[0]?.id ?? null);
      })
      .catch((error) => {
        if (cancelled) return;
        // A real 404 means the material does not exist or is not this user's.
        if (/not found/i.test(error.message ?? '')) setMaterial(null);
        else setLoadError(error.message || 'The material could not be loaded.');
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => { cancelled = true; };
  }, [materialId, reloadKey]);

  const loadAssigned = useCallback(() => {
    if (!materialId || Number(user?.role) !== 2) return;
    fetch(`/api/assignments?materialId=${encodeURIComponent(materialId)}`, { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : []))
      .then((items) => setAssigned(Array.isArray(items) ? items : []))
      .catch(() => setAssigned([]));
  }, [materialId, user?.role]);

  useEffect(() => { loadAssigned(); }, [loadAssigned]);

  /** Saves the newest version; saves never overlap and run in order. */
  const saveNow = useCallback(() => {
    const snapshot = latest.current;
    if (!snapshot) return saving.current;
    latest.current = null;
    setSaveState((current) => ({ ...current, status: 'saving' }));
    saving.current = saving.current
      .catch(() => undefined)
      .then(() => updateMaterial(snapshot.id, savePayload(snapshot)))
      .then((saved) => {
        if (!latest.current) setSaveState({ status: 'saved', at: new Date() });
        return saved;
      })
      .catch((error) => {
        setSaveState({ status: 'error', at: null, message: error.message || 'Changes could not be saved.' });
        throw error;
      });
    return saving.current;
  }, []);

  // Autosave every change to the server after a short pause.
  useEffect(() => {
    if (!material || changeCount.current === 0) return undefined;
    latest.current = material;
    setSaveState((current) => ({ ...current, status: 'saving' }));
    const timer = window.setTimeout(() => { saveNow().catch(() => undefined); }, AUTOSAVE_DELAY);
    return () => window.clearTimeout(timer);
  }, [material, saveNow]);

  useEffect(() => {
    function warn(event) {
      if (saveState.status === 'saved') return;
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveState.status]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const showToast = useCallback((message, undo) => {
    window.clearTimeout(toastTimer.current);
    setToast({ message, undo });
    toastTimer.current = window.setTimeout(() => setToast(null), undo ? 6000 : 3000);
  }, []);

  const update = useCallback((updater) => {
    changeCount.current += 1;
    setMaterial((current) => {
      const next = updater(current);
      return current.status === 'published' ? { ...next, unpublishedChanges: true } : next;
    });
  }, []);

  function updateWithUndo(updater, message) {
    const snapshot = material;
    update(updater);
    showToast(message, () => {
      changeCount.current += 1;
      setMaterial(snapshot);
      setToast(null);
    });
  }

  function mapSection(sectionId, fn) {
    return (current) => ({
      ...current,
      sections: current.sections.map((section) => (section.id === sectionId ? fn(section) : section)),
    });
  }

  // Material
  const patchMaterial = (patch) => update((current) => ({ ...current, ...patch }));

  // Sections
  function addSection(kind = 'lesson') {
    const section = createSection(material.sections.length + 1, kind);
    update((current) => ({ ...current, sections: [...current.sections, section] }));
    setSelectedSectionId(section.id);
    setSelectedExerciseId(null);
  }

  /** Saves pending edits first: the assignment copies the section as it is on the server. */
  async function openAssign(sectionId) {
    try {
      if (latest.current) await saveNow();
      else await saving.current;
      setAssignSectionId(sectionId);
    } catch (error) {
      showToast(error.message || 'Save the material before assigning it.');
    }
  }

  const patchSection = (sectionId, patch) => update(mapSection(sectionId, (section) => ({ ...section, ...patch })));

  function duplicateSection(sectionId) {
    const index = material.sections.findIndex((section) => section.id === sectionId);
    const copy = cloneWithNewIds(material.sections[index]);
    copy.title = `${copy.title} (copy)`;
    update((current) => {
      const sections = [...current.sections];
      sections.splice(index + 1, 0, copy);
      return { ...current, sections };
    });
    setSelectedSectionId(copy.id);
    setSelectedExerciseId(null);
    showToast('Section duplicated.');
  }

  function deleteSection(sectionId) {
    const index = material.sections.findIndex((section) => section.id === sectionId);
    const title = material.sections[index]?.title || 'Section';
    const remaining = material.sections.filter((section) => section.id !== sectionId);
    updateWithUndo((current) => ({ ...current, sections: current.sections.filter((section) => section.id !== sectionId) }), `“${title}” deleted.`);
    if (selectedSectionId === sectionId) {
      setSelectedSectionId(remaining[Math.min(index, remaining.length - 1)]?.id ?? null);
      setSelectedExerciseId(null);
    }
  }

  async function requestDeleteSection(sectionId) {
    const section = material.sections.find((item) => item.id === sectionId);
    if (!section) return;
    const count = section.exercises?.length ?? 0;
    const ok = await confirm({
      title: 'Delete section?',
      message: `The section ${quote(section.title, '(untitled)')} will be deleted.`,
      detail: count
        ? `All ${count} exercise${count === 1 ? '' : 's'} in it will be deleted too: ${section.exercises.map((item) => item.title || 'Untitled').join(', ')}.`
        : 'This section has no exercises.',
      confirmLabel: 'Delete section',
    });
    if (ok) deleteSection(sectionId);
  }

  const moveSection = (from, to) => update((current) => ({ ...current, sections: moveItem(current.sections, from, to) }));

  // Exercises
  function addExercise(sectionId, type) {
    const exercise = createExercise(type);
    update(mapSection(sectionId, (section) => ({ ...section, exercises: [...section.exercises, exercise] })));
    setSelectedExerciseId(exercise.id);
    setExpandedExerciseId(exercise.id);
    setPickerSectionId(null);
    window.setTimeout(() => {
      document.getElementById(`title-${exercise.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }

  const patchExercise = (sectionId, exerciseId, patch) => update(mapSection(sectionId, (section) => ({
    ...section,
    exercises: section.exercises.map((exercise) => (exercise.id === exerciseId ? { ...exercise, ...patch } : exercise)),
  })));

  function duplicateExercise(sectionId, exerciseId) {
    const section = material.sections.find((item) => item.id === sectionId);
    const index = section.exercises.findIndex((item) => item.id === exerciseId);
    const copy = cloneWithNewIds(section.exercises[index]);
    copy.title = `${copy.title} (copy)`;
    update(mapSection(sectionId, (current) => {
      const exercises = [...current.exercises];
      exercises.splice(index + 1, 0, copy);
      return { ...current, exercises };
    }));
    setSelectedExerciseId(copy.id);
    showToast('Exercise duplicated.');
  }

  async function deleteExercise(sectionId, exerciseId) {
    const section = material.sections.find((item) => item.id === sectionId);
    const exercise = section?.exercises.find((item) => item.id === exerciseId);
    if (!exercise) return;
    const title = exercise.title || 'Exercise';
    const ok = await confirm({
      title: 'Delete exercise?',
      message: `The exercise ${quote(exercise.title, '(untitled)')} will be deleted.`,
      detail: `Type: ${exerciseMeta(exercise.type).label}. Section: ${section.title || 'Untitled section'}. All its content will be deleted too.`,
      confirmLabel: 'Delete exercise',
    });
    if (!ok) return;
    updateWithUndo(
      mapSection(sectionId, (current) => ({ ...current, exercises: current.exercises.filter((item) => item.id !== exerciseId) })),
      `“${title}” deleted.`,
    );
    if (selectedExerciseId === exerciseId) setSelectedExerciseId(null);
    if (expandedExerciseId === exerciseId) setExpandedExerciseId(null);
  }

  const moveExercise = (sectionId, from, to) => update(mapSection(sectionId, (section) => ({
    ...section,
    exercises: moveItem(section.exercises, from, to),
  })));

  function moveExerciseToSection(fromSectionId, exerciseId, toSectionId) {
    const exercise = material.sections.find((item) => item.id === fromSectionId)?.exercises.find((item) => item.id === exerciseId);
    if (!exercise) return;
    update((current) => ({
      ...current,
      sections: current.sections.map((section) => {
        if (section.id === fromSectionId) return { ...section, exercises: section.exercises.filter((item) => item.id !== exerciseId) };
        if (section.id === toSectionId) return { ...section, exercises: [...section.exercises, exercise] };
        return section;
      }),
    }));
    setSelectedSectionId(toSectionId);
    setSelectedExerciseId(exerciseId);
    const target = material.sections.find((item) => item.id === toSectionId);
    showToast(`Moved to “${target?.title || 'section'}”.`);
  }

  // Publishing
  function publish(force = false) {
    const all = material.sections.flatMap((section) => section.exercises.map((exercise) => ({ section, exercise })));
    if (all.length === 0) {
      showToast('Add at least one exercise before publishing.');
      return;
    }
    const issues = all
      .map(({ section, exercise }) => ({ section, exercise, problems: validateExercise(exercise) }))
      .filter((item) => item.problems.length > 0);
    if (issues.length && !force) {
      setPublishIssues(issues);
      return;
    }
    setPublishIssues(null);
    setPublishing(true);
    // Save pending edits first, then publish the saved version on the server.
    latest.current = latest.current ?? material;
    saveNow()
      .then(() => publishMaterial(material.id))
      .then((saved) => {
        setMaterial((current) => ({
          ...current,
          status: saved.status,
          publishedAt: saved.publishedAt,
          unpublishedChanges: false,
        }));
        showToast(isCatalog
          ? 'Published to the catalog. Teachers will see this version.'
          : 'Material published. Students will see the latest version.');
      })
      .catch((error) => showToast(error.message || 'The material could not be published.'))
      .finally(() => setPublishing(false));
  }

  const isCatalog = material?.scope === 'catalog' || user?.role === 3;
  // Teachers assign Homework from their own saved materials (not from the catalog editor).
  const canAssign = !isCatalog && Number(user?.role) === 2 && /^[0-9a-f-]{36}$/i.test(String(material?.id ?? ''));
  const backHref = isCatalog ? '/admin/catalog' : '/teacher/materials';

  const issuesBySection = useMemo(() => {
    const result = {};
    material?.sections.forEach((section) => {
      result[section.id] = section.exercises.filter((exercise) => validateExercise(exercise).length > 0).length;
    });
    return result;
  }, [material]);

  if (!loaded) {
    return (
      <div className="flow-mb-loading">
        <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
        Loading material…
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flow-card p-4">
        <h1 className="h4">The material could not be loaded</h1>
        <p className="text-secondary">{loadError}</p>
        <div className="d-flex gap-2">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setReloadKey((value) => value + 1)}>Try again</button>
          <Link href={backHref} className="btn btn-outline-primary btn-sm">Back to materials</Link>
        </div>
      </div>
    );
  }

  if (!material) {
    return (
      <div className="flow-card p-4">
        <h1 className="h4">Material not found</h1>
        <p className="text-secondary">This material does not exist or you do not have access to it.</p>
        <Link href={backHref} className="btn btn-outline-primary btn-sm">Back to materials</Link>
      </div>
    );
  }

  const sectionIndex = material.sections.findIndex((section) => section.id === selectedSectionId);
  const section = material.sections[sectionIndex] ?? null;
  const selectedExercise = section?.exercises.find((exercise) => exercise.id === selectedExerciseId) ?? null;
  const pickerSection = material.sections.find((item) => item.id === pickerSectionId);
  const isPublished = material.status === 'published';

  return (
    <div className={`flow-mb ${mode === 'preview' ? 'is-preview' : ''}`}>
      <header className="flow-mb-topbar">
        <div className="flow-mb-topbar-left">
          <Link href={backHref} className="flow-mb-icon-button" aria-label="Back to materials" title="Back to materials">
            <i className="fa-solid fa-arrow-left" aria-hidden="true"></i>
          </Link>
          <div className="flow-mb-title-wrap">
            <input
              className="flow-mb-material-title"
              value={material.title}
              onChange={(event) => patchMaterial({ title: event.target.value })}
              placeholder="Untitled material"
              aria-label="Material title"
              readOnly={mode === 'preview'}
            />
            <div className="flow-mb-title-meta">
              <span className={`flow-mb-status-pill ${isPublished ? 'published' : 'draft'}`}>
                {isPublished ? (material.unpublishedChanges ? 'Published · edited' : 'Published') : 'Draft'}
              </span>
              <SaveStatus state={saveState} />
            </div>
          </div>
        </div>

        <div className="flow-mb-topbar-right">
          <select
            className="form-select form-select-sm flow-mb-level"
            value={material.level || 'A1'}
            onChange={(event) => patchMaterial({ level: event.target.value })}
            aria-label="Level"
          >
            {LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
          </select>
          {mode === 'preview' ? (
            <>
              <div className="flow-mb-segmented d-none d-md-inline-flex" role="group" aria-label="Preview size">
                <button type="button" className={previewDevice === 'desktop' ? 'active' : ''} onClick={() => setPreviewDevice('desktop')} aria-label="Desktop preview" title="Desktop">
                  <i className="fa-solid fa-desktop" aria-hidden="true"></i>
                </button>
                <button type="button" className={previewDevice === 'mobile' ? 'active' : ''} onClick={() => setPreviewDevice('mobile')} aria-label="Mobile preview" title="Mobile">
                  <i className="fa-solid fa-mobile-screen" aria-hidden="true"></i>
                </button>
              </div>
              <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setMode('edit')}>
                <i className="fa-solid fa-pen-to-square me-md-2" aria-hidden="true"></i>
                <span className="d-none d-md-inline">Edit material</span>
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setMode('preview')}>
              <i className="fa-solid fa-eye me-md-2" aria-hidden="true"></i>
              <span className="d-none d-md-inline">Preview</span>
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => publish(false)}
            disabled={publishing || (isPublished && !material.unpublishedChanges)}
          >
            <i className={`fa-solid ${isPublished && !material.unpublishedChanges ? 'fa-check' : 'fa-paper-plane'} me-md-2`} aria-hidden="true"></i>
            <span className="d-none d-md-inline">
              {isPublished
                ? (material.unpublishedChanges ? 'Publish changes' : 'Published')
                : (isCatalog ? 'Publish to catalog' : 'Publish')}
            </span>
          </button>
        </div>
      </header>

      {mode === 'preview' ? (
        <div className="flow-mb-preview">
          <div className={`flow-mb-preview-frame ${previewDevice}`}>
            <div className="flow-mb-preview-banner">
              <span>
                <i className="fa-solid fa-eye me-2" aria-hidden="true"></i>
                Student view. Answers here are not saved.
              </span>
              <button type="button" className="btn btn-sm btn-link text-decoration-none p-0" onClick={() => setMode('edit')}>
                <i className="fa-solid fa-pen me-1" aria-hidden="true"></i>
                Make changes
              </button>
            </div>
            <LessonPlayer material={material} userId={user?.id} />
          </div>
        </div>
      ) : (
        <div className="flow-mb-workspace">
          <SectionsPanel
            sections={material.sections}
            selectedId={selectedSectionId}
            issuesBySection={issuesBySection}
            onSelect={(id) => {
              setSelectedSectionId(id);
              setSelectedExerciseId(null);
              setExpandedExerciseId(null);
            }}
            onAdd={() => addSection('lesson')}
            onAddHomework={() => addSection('homework')}
            onSetKind={(id, kind) => patchSection(id, { kind })}
            onAssign={canAssign ? openAssign : null}
            onRename={(id, title) => patchSection(id, { title })}
            onDuplicate={duplicateSection}
            onDelete={requestDeleteSection}
            onMove={moveSection}
          />

          <SectionEditor
            section={section}
            sectionIndex={sectionIndex}
            sections={material.sections}
            selectedExerciseId={selectedExerciseId}
            expandedExerciseId={expandedExerciseId}
            onPatchSection={patchSection}
            onSelectExercise={setSelectedExerciseId}
            onToggleExercise={(id) => setExpandedExerciseId((current) => (current === id ? null : id))}
            onPatchExercise={patchExercise}
            onAddExercise={setPickerSectionId}
            onDuplicateExercise={duplicateExercise}
            onDeleteExercise={deleteExercise}
            onMoveExercise={moveExercise}
            onMoveExerciseToSection={moveExerciseToSection}
            onAddSection={() => addSection('lesson')}
            onAssign={canAssign ? openAssign : null}
            assignNote={(() => {
              const given = assigned.filter((item) => item.sectionId === section?.id);
              if (!given.length) return '';
              const classes = [...new Set(given.map((item) => item.className))];
              return `Given ${given.length} time${given.length === 1 ? '' : 's'}: ${classes.join(', ')}.`;
            })()}
          />

          <PropertiesPanel
            material={material}
            section={section}
            exercise={selectedExercise}
            onPatchMaterial={patchMaterial}
            onPatchExercise={(patch) => patchExercise(section.id, selectedExercise.id, patch)}
            onDuplicateExercise={() => duplicateExercise(section.id, selectedExercise.id)}
            onDeleteExercise={() => deleteExercise(section.id, selectedExercise.id)}
          />
        </div>
      )}

      {assignSectionId && (
        <AssignHomeworkModal
          material={material}
          section={material.sections.find((item) => item.id === assignSectionId)}
          onClose={() => setAssignSectionId(null)}
          onAssigned={(count) => {
            loadAssigned();
            showToast(`Homework assigned${count > 1 ? ` to ${count} classes` : ''}.`);
          }}
        />
      )}

      {pickerSectionId && (
        <ExerciseTypePicker
          sectionTitle={pickerSection?.title}
          onPick={(type) => addExercise(pickerSectionId, type)}
          onClose={() => setPickerSectionId(null)}
        />
      )}

      {publishIssues && (
        <ModalShell title="Some exercises need attention" onClose={() => setPublishIssues(null)} wide>
          <div className="p-4">
            <p className="text-secondary small">Students may get stuck on these exercises. Fix them or publish anyway.</p>
            <ul className="flow-mb-publish-issues">
              {publishIssues.map(({ section: issueSection, exercise, problems }) => (
                <li key={exercise.id}>
                  <button
                    type="button"
                    className="flow-mb-publish-issue"
                    onClick={() => {
                      setSelectedSectionId(issueSection.id);
                      setSelectedExerciseId(exercise.id);
                      setExpandedExerciseId(exercise.id);
                      setPublishIssues(null);
                    }}
                  >
                    <span className="fw-semibold">{exercise.title || 'Untitled exercise'}</span>
                    <span className="text-secondary small">{issueSection.title} · {problems.join(' ')}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="d-flex justify-content-end gap-2 p-4 border-top">
            <button type="button" className="btn btn-outline-secondary" onClick={() => setPublishIssues(null)}>Keep editing</button>
            <button type="button" className="btn btn-primary" onClick={() => publish(true)}>Publish anyway</button>
          </div>
        </ModalShell>
      )}

      {toast && (
        <div className="flow-mb-toast" role="status">
          <span>{toast.message}</span>
          {toast.undo && (
            <button type="button" className="btn btn-sm btn-link text-decoration-none" onClick={toast.undo}>Undo</button>
          )}
          <button type="button" className="btn-close btn-close-white" aria-label="Dismiss" onClick={() => setToast(null)}></button>
        </div>
      )}
    </div>
  );
}
