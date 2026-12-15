'use client';

import { useState } from 'react';
import Avatar from '@/components/Avatar';
import { apiRequest, deleteJson, patchJson, postJson } from '@/lib/client-api';

const LESSON_TYPES = [
  { value: 'individual', label: 'Individual', icon: 'fa-user' },
  { value: 'group', label: 'Group', icon: 'fa-users' },
  { value: 'marathons', label: 'Marathons', icon: 'fa-fire' },
];

function normalizeMembers(members = []) {
  return members.map((member) =>
    typeof member === 'string' ? { name: member } : member,
  );
}

function displayType(item) {
  if (!item) return '';
  if (item.lessonType) return item.lessonType;
  const value = String(item.type ?? '').toLowerCase();
  if (value.includes('private') || value.includes('individual')) return 'individual';
  if (value.includes('marathon')) return 'marathons';
  return 'group';
}

function memberName(member) {
  return member.name ?? member.title ?? 'Student';
}

export default function ClassForm({
  mode = 'create',
  initial = null,
  students = [],
  existingClasses = [],
  onSuccess,
  onCancel,
}) {
  const initialMembers = normalizeMembers(initial?.members ?? []);
  const initialIds = initialMembers
    .map((member) => {
      if (member.id) return member.id;
      return students.find(
        (student) =>
          student.name === memberName(member) ||
          student.email === memberName(member),
      )?.id;
    })
    .filter(Boolean);

  const [name, setName] = useState(initial?.name ?? initial?.title ?? '');
  const [lessonType, setLessonType] = useState(displayType(initial));
  const [image, setImage] = useState(initial?.image ?? '');
  const [selectedStudents, setSelectedStudents] = useState(initialIds);
  const [studentQuery, setStudentQuery] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const visibleStudents = students.filter((student) => {
    const query = studentQuery.trim().toLowerCase();
    if (!query) return true;
    return `${student.name ?? ''} ${student.email ?? ''}`
      .toLowerCase()
      .includes(query);
  });

  function pickImage(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => setImage(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  }

  const isIndividual = lessonType === 'individual';

  function toggleStudent(id) {
    setError('');
    setSelectedStudents((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      // An individual class has one student: picking another replaces the choice.
      return isIndividual ? [id] : [...current, id];
    });
  }

  function validate() {
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Enter a class name.');
      return null;
    }

    const duplicate = existingClasses.some(
      (item) =>
        item.id !== initial?.id &&
        String(item.name ?? item.title ?? '').trim().toLowerCase() ===
          cleanName.toLowerCase(),
    );
    if (duplicate) {
      setError('A class with this name already exists.');
      return null;
    }

    if (!LESSON_TYPES.some((item) => item.value === lessonType)) {
      setError('Choose a lesson type.');
      return null;
    }

    if (lessonType === 'individual' && selectedStudents.length > 1) {
      setError('An individual class can have only one student. Leave one student selected.');
      return null;
    }

    return { name: cleanName, lessonType, image: image || null };
  }

  // Removals go first, so a class switched to "individual" never has
  // more than one student on the server while it is being saved.
  async function removeMembers(classId) {
    const next = new Set(selectedStudents);
    for (const studentId of initialIds) {
      if (!next.has(studentId)) {
        await deleteJson(`/api/classes/${classId}/members/${studentId}`);
      }
    }
  }

  async function addMembers(classId, original = []) {
    const before = new Set(original);
    for (const studentId of selectedStudents) {
      if (!before.has(studentId)) {
        await postJson(`/api/classes/${classId}/members`, { studentId });
      }
    }

    const items = await apiRequest('/api/classes');
    return (Array.isArray(items) ? items : []).find((item) => item.id === classId);
  }

  async function submit(event) {
    event.preventDefault();
    const payload = validate();
    if (!payload) return;

    setSaving(true);
    setError('');

    try {
      let summary;

      if (mode === 'create') {
        summary = await postJson('/api/classes', payload);
        summary = (await addMembers(summary.id)) ?? summary;
      } else {
        await removeMembers(initial.id);
        await patchJson(`/api/classes/${initial.id}`, payload);
        const fallback = { ...initial, ...payload };
        summary = (await addMembers(initial.id, initialIds)) ?? fallback;
      }

      onSuccess?.(summary);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="p-4">
      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      <label className="flow-label" htmlFor="class-name">Class name</label>
      <input
        id="class-name"
        className="form-control"
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          setError('');
        }}
        placeholder="Unique class name"
        maxLength={80}
        required
      />

      <div className="flow-label mt-3">Lesson type</div>
      <div className="row g-2">
        {LESSON_TYPES.map((item) => (
          <div className="col-sm-4" key={item.value}>
            <label
              className={`flow-class-option border rounded-3 h-100 ${
                lessonType === item.value ? 'border-primary bg-primary-subtle' : ''
              }`}
            >
              <input
                type="radio"
                name="lesson-type"
                className="form-check-input m-0"
                value={item.value}
                checked={lessonType === item.value}
                onChange={() => {
                  setLessonType(item.value);
                  setError('');
                }}
              />
              <i className={`fa-solid ${item.icon} text-primary`} aria-hidden="true"></i>
              <span>{item.label}</span>
            </label>
          </div>
        ))}
      </div>

      <label className="flow-label mt-3" htmlFor="class-photo">Class photo (optional)</label>
      <input
        id="class-photo"
        type="file"
        accept="image/*"
        className="form-control"
        onChange={pickImage}
      />
      <div className="flow-class-photo-preview mt-3">
        {image ? (
          <img src={image} alt="Class photo preview" />
        ) : (
          <span>
            <i className="fa-solid fa-image me-2" aria-hidden="true"></i>
            No photo selected
          </span>
        )}
      </div>

      <div className="flow-label mt-3">Students</div>
      {isIndividual && students.length > 0 && (
        <div className={`small mb-2 ${selectedStudents.length > 1 ? 'text-danger' : 'text-secondary'}`}>
          <i className="fa-solid fa-circle-info me-1" aria-hidden="true"></i>
          {selectedStudents.length > 1
            ? `An individual class can have only one student. ${selectedStudents.length} are selected: uncheck the extra ones.`
            : 'An individual class has one student.'}
        </div>
      )}
      {students.length === 0 ? (
        <div className="small text-secondary">
          No students yet. You can create the class now and add students later, or{" "}
          <a href="/teacher/students">invite students</a> first.
        </div>
      ) : (
        <>
          <div className="flow-student-search mb-2">
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
            <input
              type="search"
              className="form-control"
              placeholder="Search students by name"
              aria-label="Search students by name"
              value={studentQuery}
              onChange={(event) => setStudentQuery(event.target.value)}
            />
          </div>

          <div className="flow-student-options">
            {visibleStudents.length === 0 ? (
              <div className="small text-secondary">No students match this search.</div>
            ) : (
              visibleStudents.map((student) => {
                const checked = selectedStudents.includes(student.id);
                return (
                  <label
                    key={student.id}
                    className={`flow-student-option ${checked ? 'selected' : ''}`}
                  >
                    <input
                      type="checkbox"
                      className="form-check-input m-0"
                      checked={checked}
                      onChange={() => toggleStudent(student.id)}
                    />
                    <span className="flow-conversation-avatar flow-student-avatar">
                      <Avatar
                        userId={student.id}
                        name={student.name}
                        className="flow-avatar-initials"
                      />
                    </span>
                    <span className="flex-grow-1">
                      <span className="d-block fw-semibold">{student.name}</span>
                      <span className="d-block text-secondary small">{student.email}</span>
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </>
      )}

      <div className="d-flex justify-content-end gap-2 mt-4">
        <button type="button" className="btn btn-outline-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          <i
            className={`fa-solid ${saving ? 'fa-spinner fa-spin' : mode === 'create' ? 'fa-plus' : 'fa-check'} me-1`}
            aria-hidden="true"
          ></i>
          {saving
            ? 'Saving'
            : mode === 'create'
              ? 'Create class'
              : 'Save changes'}
        </button>
      </div>
    </form>
  );
}
