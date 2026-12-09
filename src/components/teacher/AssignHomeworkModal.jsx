'use client';

import { useEffect, useMemo, useState } from 'react';
import Avatar from '@/components/Avatar';
import ModalShell from '@/components/ModalShell';
import { apiRequest, patchJson, postJson } from '@/lib/client-api';
import { DEFAULT_HOMEWORK_SETTINGS, SHOW_ANSWERS, toLocalInput } from '@/lib/homework';

/**
 * Assign Homework: gives one Homework section of a material to one or more
 * classes, or to chosen students of one class, with a deadline and settings.
 * With `initial` it edits an existing assignment (title, deadline, instructions,
 * settings); who got it and the copied section do not change.
 */
export default function AssignHomeworkModal({ material, section, presetClassId, initial, onClose, onAssigned, onSaved }) {
  const editing = Boolean(initial);
  const [classes, setClasses] = useState(null);
  const [classIds, setClassIds] = useState(presetClassId ? [presetClassId] : []);
  const [audience, setAudience] = useState('class');
  const [studentIds, setStudentIds] = useState([]);
  const sectionTitle = section?.title || initial?.sectionTitle || 'Homework';
  const [form, setForm] = useState({
    title: initial?.title ?? '',
    dueAt: toLocalInput(initial?.dueAt),
    instructions: initial?.instructions ?? '',
    ...(initial?.settings ?? DEFAULT_HOMEWORK_SETTINGS),
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const exerciseCount = section?.exercises?.length ?? 0;

  useEffect(() => {
    if (editing) return;
    apiRequest('/api/assignments/classes')
      .then((items) => setClasses(Array.isArray(items) ? items : []))
      .catch((loadError) => {
        setClasses([]);
        setError(loadError.message);
      });
  }, [editing]);

  const oneClass = classIds.length === 1 ? classes?.find((item) => item.id === classIds[0]) : null;

  // Choosing students works inside one class.
  useEffect(() => {
    if (!oneClass) setAudience('class');
    setStudentIds([]);
  }, [oneClass?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const defaultTitle = useMemo(() => `${material?.title || 'Homework'} · ${sectionTitle}`, [material?.title, sectionTitle]);

  function patch(next) {
    setForm((current) => ({ ...current, ...next }));
    setError('');
  }

  function toggle(list, setList, id) {
    setList(list.includes(id) ? list.filter((value) => value !== id) : [...list, id]);
    setError('');
  }

  const settings = {
    allowRetry: Boolean(form.allowRetry),
    maxAttempts: form.allowRetry ? Math.max(0, Math.min(20, Math.floor(Number(form.maxAttempts) || 0))) : 1,
    showAnswers: form.showAnswers,
  };

  async function submit(event) {
    event.preventDefault();
    if (!editing) {
      if (!classIds.length) return setError('Choose a class.');
      if (audience === 'students' && !studentIds.length) return setError('Choose at least one student.');
    }
    if (form.dueAt && new Date(form.dueAt).getTime() < Date.now() && !editing) {
      return setError('The deadline is in the past. Choose a later date.');
    }
    setBusy(true);
    const body = {
      title: form.title.trim() || undefined,
      instructions: form.instructions,
      dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : null,
      settings,
    };
    try {
      if (editing) {
        const saved = await patchJson(`/api/assignments/${initial.id}`, { ...body, title: form.title.trim() || initial.title });
        onSaved?.(saved);
        onClose();
        return;
      }
      const created = [];
      // One assignment per class: each class keeps its own deadline and progress.
      for (const classId of classIds) {
        created.push(await postJson('/api/assignments', {
          ...body,
          classId,
          materialId: material.id,
          sectionId: section.id,
          ...(audience === 'students' ? { studentIds } : {}),
        }));
      }
      onAssigned?.(created.length, created);
      onClose();
    } catch (saveError) {
      setError(saveError.message);
      setBusy(false);
    }
  }

  return (
    <ModalShell title={editing ? 'Edit homework' : 'Assign Homework'} onClose={onClose} wide>
      <form onSubmit={submit}>
        <div className="p-4 d-flex flex-column gap-3 flow-hw-assign">
          {error && <div className="alert alert-danger py-2 small mb-0">{error}</div>}

          <div className="flow-mb-homework-note mb-0">
            <i className="fa-solid fa-house-laptop" aria-hidden="true"></i>
            <div className="flex-grow-1 min-w-0">
              <div className="fw-semibold text-truncate">{sectionTitle}</div>
              <div className="small text-secondary text-truncate">
                {material?.title || initial?.material?.title}
                {!editing && ` · ${exerciseCount} exercise${exerciseCount === 1 ? '' : 's'}`}
                {editing && initial?.className ? ` · ${initial.className}` : ''}
              </div>
            </div>
          </div>
          {!editing && (
            <div className="small text-secondary">
              Students get the section as it is now. Later changes to the material apply to new assignments only.
            </div>
          )}

          {!editing && (
            <div>
              <div className="flow-label">Classes</div>
              {classes === null ? (
                <div className="text-secondary small">Loading your classes…</div>
              ) : classes.length === 0 ? (
                <div className="text-secondary small">You have no classes yet. Create a class first.</div>
              ) : (
                <div className="flow-hw-choices">
                  {classes.map((item) => (
                    <label key={item.id} className={`flow-hw-choice ${classIds.includes(item.id) ? 'active' : ''}`}>
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={classIds.includes(item.id)}
                        onChange={() => toggle(classIds, setClassIds, item.id)}
                      />
                      <span className="d-flex flex-column flow-min-0">
                        <span className="fw-semibold text-truncate" title={item.name}>{item.name}</span>
                        <span className="small text-secondary">{item.students.length} student{item.students.length === 1 ? '' : 's'}</span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {!editing && oneClass && (
            <div>
              <div className="flow-label">Who gets it</div>
              <div className="flow-mb-segmented" role="group" aria-label="Who gets it">
                <button type="button" className={audience === 'class' ? 'active' : ''} onClick={() => setAudience('class')}>
                  <i className="fa-solid fa-users me-1" aria-hidden="true"></i>Whole class
                </button>
                <button type="button" className={audience === 'students' ? 'active' : ''} onClick={() => setAudience('students')}>
                  <i className="fa-solid fa-user-check me-1" aria-hidden="true"></i>Chosen students
                </button>
              </div>
              {audience === 'students' && (
                <div className="flow-hw-choices mt-2">
                  {oneClass.students.length === 0 && <div className="text-secondary small">No students in this class.</div>}
                  {oneClass.students.map((student) => (
                    <label key={student.id} className={`flow-hw-choice ${studentIds.includes(student.id) ? 'active' : ''}`}>
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={studentIds.includes(student.id)}
                        onChange={() => toggle(studentIds, setStudentIds, student.id)}
                      />
                      <Avatar userId={student.id} name={student.name} photo={student.avatarUrl} className="flow-st-avatar-sm" />
                      <span className="text-truncate">{student.name}</span>
                    </label>
                  ))}
                </div>
              )}
              {audience === 'class' && (
                <div className="small text-secondary mt-1">Students who join the class later get it too.</div>
              )}
            </div>
          )}

          <div className="row g-3">
            <div className="col-md-7">
              <label className="flow-label" htmlFor="hw-title">Title</label>
              <input
                id="hw-title"
                className="form-control"
                maxLength={200}
                placeholder={defaultTitle}
                value={form.title}
                onChange={(event) => patch({ title: event.target.value })}
              />
            </div>
            <div className="col-md-5">
              <label className="flow-label" htmlFor="hw-due">Deadline</label>
              <input
                id="hw-due"
                type="datetime-local"
                className="form-control"
                value={form.dueAt}
                onChange={(event) => patch({ dueAt: event.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="flow-label" htmlFor="hw-instructions">Instructions</label>
            <textarea
              id="hw-instructions"
              className="form-control"
              rows={3}
              maxLength={4000}
              placeholder="What should students pay attention to?"
              value={form.instructions}
              onChange={(event) => patch({ instructions: event.target.value })}
            />
          </div>

          <div className="row g-3 align-items-start">
            <div className="col-md-6">
              <div className="form-check form-switch">
                <input
                  id="hw-retry"
                  className="form-check-input"
                  type="checkbox"
                  role="switch"
                  checked={Boolean(form.allowRetry)}
                  onChange={(event) => patch({ allowRetry: event.target.checked, maxAttempts: event.target.checked ? Math.max(2, Number(form.maxAttempts) || 2) : 1 })}
                />
                <label className="form-check-label" htmlFor="hw-retry">Allow doing it again</label>
              </div>
              {form.allowRetry ? (
                <div className="d-flex align-items-center gap-2 mt-2">
                  <label className="small text-secondary" htmlFor="hw-attempts">Attempts</label>
                  <input
                    id="hw-attempts"
                    type="number"
                    min={0}
                    max={20}
                    className="form-control form-control-sm flow-hw-number"
                    value={form.maxAttempts}
                    onChange={(event) => patch({ maxAttempts: event.target.value })}
                  />
                  <span className="small text-secondary">0 = no limit</span>
                </div>
              ) : (
                <div className="small text-secondary mt-1">One attempt. A submitted work can&apos;t be changed unless you return it.</div>
              )}
            </div>
            <div className="col-md-6">
              <label className="flow-label" htmlFor="hw-answers">Show correct answers</label>
              <select
                id="hw-answers"
                className="form-select"
                value={form.showAnswers}
                onChange={(event) => patch({ showAnswers: event.target.value })}
              >
                {SHOW_ANSWERS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </div>
          </div>
        </div>
        <div className="d-flex justify-content-end gap-2 p-4 border-top">
          <button type="button" className="btn btn-outline-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy || (!editing && (!classes?.length || exerciseCount === 0))}>
            <i className="fa-solid fa-paper-plane me-2" aria-hidden="true"></i>
            {busy ? 'Saving…' : editing ? 'Save changes' : classIds.length > 1 ? `Assign to ${classIds.length} classes` : 'Assign'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
