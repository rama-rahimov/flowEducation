'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import LessonPlayer from '@/components/LessonPlayer';
import ModalShell from '@/components/ModalShell';
import { normalizeMaterial } from '@/lib/lesson-content';
import { DEFAULT_COVER, copyCatalogMaterial, getMaterial, listMaterials } from '@/lib/materials';
import { useI18n } from '@/components/I18nProvider';

/** Teacher view of one published catalog material: preview and "Add to my materials". */
export default function CatalogMaterialView({ catalogId, user }) {
  const { t } = useI18n();
  const [material, setMaterial] = useState(null);
  const [state, setState] = useState({ status: 'loading', message: '' });
  const [copy, setCopy] = useState(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [rename, setRename] = useState(null); // new name when the catalog name is taken

  useEffect(() => {
    let cancelled = false;
    Promise.all([getMaterial(catalogId), listMaterials().catch(() => [])])
      .then(([found, mine]) => {
        if (cancelled) return;
        if (found.scope !== 'catalog') throw new Error('Material not found');
        setMaterial(normalizeMaterial(found));
        setCopy(mine.find((item) => item.sourceId === catalogId) ?? null);
        setState({ status: 'ready', message: '' });
      })
      .catch((loadError) => {
        if (!cancelled) setState({ status: /not found/i.test(loadError.message ?? '') ? 'missing' : 'error', message: loadError.message });
      });
    return () => { cancelled = true; };
  }, [catalogId]);

  async function add(title) {
    setAdding(true);
    setError('');
    try {
      setCopy(await copyCatalogMaterial(catalogId, title));
      setRename(null);
    } catch (copyError) {
      if (!title && /already have/i.test(copyError.message ?? '')) setRename(`${material.title} (copy)`);
      setError(copyError.message || t('mat.addFailed'));
    } finally {
      setAdding(false);
    }
  }

  if (state.status === 'loading') {
    return (
      <div className="text-secondary small py-3">
        <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
        {t('mat.loadingMaterial')}
      </div>
    );
  }

  if (state.status !== 'ready') {
    return (
      <div className="flow-card p-4">
        <h1 className="h4">{state.status === 'missing' ? t('mb.notFound') : t('mb.loadFailedTitle')}</h1>
        <p className="text-secondary">
          {state.status === 'missing' ? t('mat.catalogGone') : state.message}
        </p>
        <Link href="/teacher/materials" className="btn btn-outline-primary btn-sm">{t('mat.backToMaterials')}</Link>
      </div>
    );
  }

  return (
    <div>
      <Link href="/teacher/materials" className="btn btn-link text-decoration-none text-secondary small p-0 mb-3">
        <i className="fa-solid fa-arrow-left me-2" aria-hidden="true"></i>
        {t('nav.materials')}
      </Link>

      <div className="flow-card p-3 p-md-4 mb-3 flow-catalog-hero">
        <img src={material.image || DEFAULT_COVER} alt="" className="flow-catalog-hero-cover" />
        <div className="flex-grow-1 min-w-0">
          <span className="flow-badge-soft d-inline-block mb-2">Catalog{material.level ? ` · ${material.level}` : ''}</span>
          <h1 className="h3 mb-2">{material.title}</h1>
          {material.description && <p className="text-secondary mb-3">{material.description}</p>}
          {error && !rename && <div className="alert alert-danger py-2 small">{error}</div>}
          {copy ? (
            <div className="d-flex flex-wrap align-items-center gap-2">
              <span className="text-success small fw-semibold">
                <i className="fa-solid fa-check me-1" aria-hidden="true"></i>
                {t('mat.inYourMaterials', { title: copy.title })}
              </span>
              <Link href={`/teacher/materials/lessons/${copy.id}?mode=edit`} className="btn btn-sm btn-outline-primary">{t('mat.openCopy')}</Link>
            </div>
          ) : (
            <button type="button" className="btn btn-primary btn-sm" disabled={adding} onClick={() => add()}>
              {adding ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span> : <i className="fa-solid fa-plus me-2" aria-hidden="true"></i>}
              {t('mat.addToMine')}
            </button>
          )}
        </div>
      </div>

      <div className="flow-mb-preview-frame desktop">
        <div className="flow-mb-preview-banner">
          <span>
            <i className="fa-solid fa-eye me-2" aria-hidden="true"></i>
            {t('mat.previewNote')}
          </span>
        </div>
        <LessonPlayer material={material} userId={user?.id} />
      </div>

      {rename !== null && (
        <ModalShell title={t('mat.addToMine')} onClose={() => !adding && setRename(null)}>
          <form className="p-4" noValidate onSubmit={(event) => {
            event.preventDefault();
            if (!rename.trim()) { setError(t('mat.enterName')); return; }
            add(rename.trim());
          }}>
            {error && <div className="alert alert-danger py-2 small" role="alert">{error}</div>}
            <label className="flow-label" htmlFor="catalog-copy-name">{t('mat.nameInMine')}</label>
            <input id="catalog-copy-name" className="form-control" value={rename} maxLength={200} autoFocus
              onChange={(event) => { setRename(event.target.value); setError(''); }} />
            <div className="d-flex justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-outline-secondary" disabled={adding} onClick={() => setRename(null)}>{t('common.cancel')}</button>
              <button type="submit" className="btn btn-primary" disabled={adding}>{t('mat.addMaterial')}</button>
            </div>
          </form>
        </ModalShell>
      )}
    </div>
  );
}
