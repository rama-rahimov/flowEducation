'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import ModalShell from '@/components/ModalShell';
import MaterialCard, { sectionLabel, statusLabel } from '@/components/materials/MaterialCard';
import MaterialDetailsModal from '@/components/materials/MaterialDetailsModal';
import {
  adminCreateMaterial,
  adminDeleteMaterial,
  adminListMaterials,
  adminPublishMaterial,
  adminUnpublishMaterial,
  adminUpdateMaterial,
} from '@/lib/materials';
import { useI18n } from '@/components/I18nProvider';

const FILTERS = [
  { id: 'all', label: 'common.all' },
  { id: 'published', label: 'mb.publishedState' },
  { id: 'draft', label: 'admin.drafts' },
];

/** Admin Panel → catalog materials: create, edit, publish and unpublish. */
export default function AdminCatalogView() {
  const { t } = useI18n();
  const router = useRouter();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState('all');
  const [menuId, setMenuId] = useState(null);
  const [modal, setModal] = useState(null); // { mode: 'create' | 'edit', item }
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteState, setDeleteState] = useState({ busy: false, error: '' });
  const [busyId, setBusyId] = useState(null);
  const [toast, setToast] = useState(null); // { text, tone }
  const toastTimer = useRef(null);

  const showToast = useCallback((text, tone = 'info') => {
    window.clearTimeout(toastTimer.current);
    setToast({ text, tone });
    toastTimer.current = window.setTimeout(() => setToast(null), tone === 'error' ? 6000 : 3500);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setItems(await adminListMaterials());
    } catch (error) {
      setLoadError(error.message || t('admin.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    return () => window.clearTimeout(toastTimer.current);
  }, [load]);

  useEffect(() => {
    function closeMenu(event) {
      if (!event.target.closest?.('.flow-board-menu-wrap')) setMenuId(null);
    }
    document.addEventListener('click', closeMenu);
    return () => document.removeEventListener('click', closeMenu);
  }, []);

  const replace = (saved) => setItems((current) => current.map((item) => (item.id === saved.id ? { ...item, ...saved } : item)));

  async function submit(values) {
    if (modal.mode === 'create') {
      const created = await adminCreateMaterial(values);
      setItems((current) => [created, ...current]);
      setModal(null);
      showToast(t('admin.createdDraft', { title: created.title }));
      return;
    }
    replace(await adminUpdateMaterial(modal.item.id, values));
    setModal(null);
    showToast(t('admin.savedPublish'));
  }

  async function setPublished(item, publish) {
    setBusyId(item.id);
    try {
      const saved = publish ? await adminPublishMaterial(item.id) : await adminUnpublishMaterial(item.id);
      replace(saved);
      showToast(publish ? `“${saved.title}” is now in the catalog.` : `“${saved.title}” was removed from the catalog.`);
    } catch (error) {
      showToast(error.message || t('admin.publishFailed'), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    setDeleteState({ busy: true, error: '' });
    try {
      await adminDeleteMaterial(deleteTarget.id);
      setItems((current) => current.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
      setDeleteState({ busy: false, error: '' });
    } catch (error) {
      setDeleteState({ busy: false, error: error.message || t('mat.deleteFailed') });
    }
  }

  const visible = items.filter((item) => filter === 'all' || item.status === filter);

  function menu(item) {
    const published = item.status === 'published';
    const actions = [
      { label: t('mat.editContent'), icon: 'fa-pen-to-square', run: () => router.push(`/admin/catalog/${item.id}?mode=edit`) },
      { label: t('mat.editDetails'), icon: 'fa-pen', run: () => setModal({ mode: 'edit', item }) },
      published && item.unpublishedChanges
        ? { label: t('mb.publishChanges'), icon: 'fa-paper-plane', run: () => setPublished(item, true) }
        : null,
      published
        ? { label: t('admin.unpublish'), icon: 'fa-eye-slash', run: () => setPublished(item, false) }
        : { label: t('mb.publishCatalog'), icon: 'fa-paper-plane', run: () => setPublished(item, true) },
      { label: t('common.delete'), icon: 'fa-trash', danger: true, run: () => { setDeleteState({ busy: false, error: '' }); setDeleteTarget(item); } },
    ].filter(Boolean);
    return (
      <div className="flow-board-menu-wrap">
        <button
          type="button"
          className={`flow-board-more ${menuId === item.id ? 'active' : ''}`}
          aria-label={t('mb.actionsFor', { title: item.title })}
          aria-expanded={menuId === item.id}
          disabled={busyId === item.id}
          onClick={() => setMenuId(menuId === item.id ? null : item.id)}
        >
          {busyId === item.id
            ? <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>
            : <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>}
        </button>
        {menuId === item.id && (
          <div className="flow-board-dropdown">
            {actions.map((action) => (
              <button
                key={action.label}
                type="button"
                className={`flow-board-menu-item ${action.danger ? 'danger' : ''}`}
                onClick={() => { setMenuId(null); action.run(); }}
              >
                <i className={`fa-solid ${action.icon}`} aria-hidden="true"></i>
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div className="d-flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`btn btn-sm ${filter === item.id ? 'btn-primary' : 'btn-outline-primary'}`}
              onClick={() => setFilter(item.id)}
            >
              {t(item.label)}
              {item.id !== 'all' && ` · ${items.filter((entry) => entry.status === item.id).length}`}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="text-secondary small py-3">
          <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
          {t('admin.loading')}
        </div>
      )}

      {!loading && loadError && (
        <div className="alert alert-danger d-flex align-items-center justify-content-between gap-2">
          <span>{loadError}</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={load}>{t('common.tryAgain')}</button>
        </div>
      )}

      {!loading && !loadError && (
        <div className="row g-3 flow-material-grid">
          <div className="col flow-material-col">
            <button type="button" className="flow-card w-100 h-100 flow-create-board flow-material-create" onClick={() => setModal({ mode: 'create' })}>
              <i className="fa-solid fa-plus fa-2x mb-3" aria-hidden="true"></i>
              <span className="fw-semibold">{t('mat.addMaterial')}</span>
              <span className="small text-secondary mt-1">{t('admin.newCatalogMaterial')}</span>
            </button>
          </div>
          {visible.map((item) => (
            <div className="col flow-material-col" key={item.id}>
              <MaterialCard
                item={item}
                href={`/admin/catalog/${item.id}`}
                status={statusLabel(item, t)}
                meta={<span>{t('mat.type.lesson')} · {sectionLabel(item, t)}</span>}
                menu={menu(item)}
              />
            </div>
          ))}
          {visible.length === 0 && items.length > 0 && (
            <div className="col-12 text-secondary small">{t('admin.noMatch')}</div>
          )}
        </div>
      )}

      {modal && (
        <MaterialDetailsModal
          title={modal.mode === 'create' ? t('admin.addCatalogMaterial') : t('admin.editCatalogMaterial')}
          submitLabel={modal.mode === 'create' ? t('admin.createMaterial') : t('common.saveChanges')}
          initial={modal.item}
          showPrice={false}
          onSubmit={submit}
          onClose={() => setModal(null)}
        />
      )}

      {deleteTarget && (
        <ModalShell title={t('admin.deleteCatalogMaterial')} onClose={() => !deleteState.busy && setDeleteTarget(null)}>
          <div className="p-4">
            {deleteState.error && <div className="alert alert-danger py-2 small">{deleteState.error}</div>}
            <p className="mb-2">{t('mat.deleteConfirm', { title: deleteTarget.title })}</p>
            <p className="text-secondary small mb-4">{t('admin.copiesKept')}</p>
            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" disabled={deleteState.busy} onClick={() => setDeleteTarget(null)}>{t('common.cancel')}</button>
              <button type="button" className="btn btn-danger" disabled={deleteState.busy} onClick={confirmDelete}>
                <i className="fa-solid fa-trash me-1" aria-hidden="true"></i>
                {t('common.delete')}
              </button>
            </div>
          </div>
        </ModalShell>
      )}

      {toast && (
        <div className={`flow-mb-toast ${toast.tone === 'error' ? 'is-error' : ''}`} role="status">
          <span>{toast.text}</span>
          <button type="button" className="btn-close btn-close-white" aria-label={t('common.close')} onClick={() => setToast(null)}></button>
        </div>
      )}
    </div>
  );
}
