'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ModalShell from '@/components/ModalShell';
import AssignHomeworkModal from '@/components/teacher/AssignHomeworkModal';
import { HomeworkRow } from '@/components/teacher/TeacherAssignmentsList';
import { apiRequest } from '@/lib/client-api';
import { getMaterial, listClassMaterials, listMaterials } from '@/lib/materials';
import { useI18n } from '@/components/I18nProvider';

/**
 * Step before Assign Homework from a class: pick one of your lessons and one of
 * its Homework sections. Lessons already added to the class come first.
 */
function PickHomework({ classItem, onPick, onClose }) {
  const { t } = useI18n();
  const [lessons, setLessons] = useState(null);
  const [materialId, setMaterialId] = useState('');
  const [material, setMaterial] = useState(null);
  const [sectionId, setSectionId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([listMaterials(), listClassMaterials(classItem.id).catch(() => [])])
      .then(([mine, inClass]) => {
        const inClassIds = new Set((inClass ?? []).map((item) => item.id));
        const items = (mine ?? [])
          .filter((item) => item.kind === 'lesson' && item.source !== 'catalog' && item.homeworkCount > 0)
          .sort((a, b) => Number(inClassIds.has(b.id)) - Number(inClassIds.has(a.id)))
          .map((item) => ({ ...item, inClass: inClassIds.has(item.id) }));
        setLessons(items);
        if (items[0]) setMaterialId(items[0].id);
      })
      .catch((loadError) => setError(loadError.message));
  }, [classItem.id]);

  useEffect(() => {
    if (!materialId) return;
    setMaterial(null);
    setSectionId('');
    getMaterial(materialId)
      .then((value) => {
        setMaterial(value);
        const first = (value.sections ?? []).find((section) => section.kind === 'homework');
        setSectionId(first ? String(first.id) : '');
      })
      .catch((loadError) => setError(loadError.message));
  }, [materialId]);

  const homework = (material?.sections ?? []).filter((section) => section.kind === 'homework');
  const section = homework.find((item) => String(item.id) === sectionId);
  const empty = section && !(section.exercises ?? []).length;

  return (
    <ModalShell title={t('hw.assign')} onClose={onClose}>
      <div className="p-4">
        {error && <div className="alert alert-danger py-2 small">{error}</div>}
        {!lessons && !error && <div className="text-secondary small">{t('common.loading')}</div>}
        {lessons?.length === 0 && (
          <div className="text-secondary">
            {t('hw.noSections')}
            <div className="mt-3"><Link href="/teacher/materials" className="btn btn-primary btn-sm">{t('hw.openMaterials')}</Link></div>
          </div>
        )}
        {lessons?.length > 0 && (
          <>
            <label className="form-label fw-semibold" htmlFor="hw-pick-material">{t('hw.lesson')}</label>
            <select id="hw-pick-material" className="form-select mb-3" value={materialId} onChange={(event) => setMaterialId(event.target.value)}>
              {lessons.map((item) => (
                <option key={item.id} value={item.id}>{item.title}{item.inClass ? ` · ${t('hw.inThisClass')}` : ''}</option>
              ))}
            </select>
            <div className="form-label fw-semibold">{t('hw.section')}</div>
            {!material && <div className="text-secondary small">{t('common.loading')}</div>}
            <div className="flow-hw-choices flow-hw-choices-column">
              {homework.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`flow-hw-choice text-start ${sectionId === String(item.id) ? 'active' : ''}`}
                  onClick={() => setSectionId(String(item.id))}
                  aria-pressed={sectionId === String(item.id)}
                >
                  <i className="fa-solid fa-house-laptop me-2" aria-hidden="true"></i>
                  {item.title || t('hw.homework')}
                  <span className="text-secondary small ms-2">{t('st.exerciseCount', { count: (item.exercises ?? []).length })}</span>
                </button>
              ))}
            </div>
            {empty && <div className="small text-danger mt-2">{t('hw.sectionEmpty')}</div>}
          </>
        )}
        <div className="d-flex justify-content-end gap-2 mt-4">
          <button type="button" className="btn btn-outline-secondary" onClick={onClose}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-primary" disabled={!section || empty} onClick={() => onPick(material, section)}>
            {t('common.next')}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

/**
 * Assignments tab of a class: the homework given to it, with progress.
 * Rows open Homework Progress; new homework comes from a lesson's Homework section.
 */
export default function TeacherAssignmentsPanel({ classItem }) {
  const { t } = useI18n();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [picking, setPicking] = useState(false);
  const [assigning, setAssigning] = useState(null);
  const [notice, setNotice] = useState('');
  const load = useCallback(() => {
    apiRequest(`/api/assignments?classId=${encodeURIComponent(classItem.id)}`)
      .then((list) => setItems(Array.isArray(list) ? list : []))
      .catch((loadError) => setError(loadError.message));
  }, [classItem.id]);

  useEffect(() => {
    setItems(null);
    setNotice('');
    load();
  }, [load]);

  return (
    <div className="p-3 flex-grow-1">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div className="text-secondary small">{t('hw.panelHint')}</div>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => setPicking(true)}>
          <i className="fa-solid fa-house-laptop me-1" aria-hidden="true"></i>{t('hw.assign')}
        </button>
      </div>
      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {notice && <div className="alert alert-success py-2 small">{notice}</div>}
      {!items && !error && <div className="text-secondary small">{t('common.loading')}</div>}
      {items?.length === 0 && (
        <div className="flow-empty-materials">
          <div>
            <i className="fa-solid fa-list-check fa-2x mb-3" aria-hidden="true"></i>
            <div>{t('hw.noneInClass')}</div>
          </div>
        </div>
      )}
      {items?.length > 0 && (
        <div className="d-flex flex-column gap-1">
          {items.map((item) => <HomeworkRow key={item.id} item={item} showClass={false} />)}
        </div>
      )}
      {picking && (
        <PickHomework
          classItem={classItem}
          onClose={() => setPicking(false)}
          onPick={(material, section) => {
            setPicking(false);
            setAssigning({ material, section });
          }}
        />
      )}
      {assigning && (
        <AssignHomeworkModal
          material={assigning.material}
          section={assigning.section}
          presetClassId={classItem.id}
          onClose={() => setAssigning(null)}
          onAssigned={(count) => {
            setNotice(count > 1 ? t('hw.givenTo', { n: count }) : t('hw.givenOne'));
            load();
          }}
        />
      )}
    </div>
  );
}
