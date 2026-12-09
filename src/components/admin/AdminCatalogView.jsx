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

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'published', label: 'Published' },
  { id: 'draft', label: 'Drafts' },
];

/** Admin Panel → catalog materials: create, edit, publish and unpublish. */
export default function AdminCatalogView() {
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
      setLoadError(error.message || 'Catalog materials could not be loaded.');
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
      showToast(`“${created.title}” created as a draft. Add content, then publish it.`);
      return;
    }
    replace(await adminUpdateMaterial(modal.item.id, values));
    setModal(null);
    showToast('Changes saved. Publish them to update the catalog.');
  }

  async function setPublished(item, publish) {
    setBusyId(item.id);
    try {
      const saved = publish ? await adminPublishMaterial(item.id) : await adminUnpublishMaterial(item.id);
      replace(saved);
      showToast(publish ? `“${saved.title}” is now in the catalog.` : `“${saved.title}” was removed from the catalog.`);
    } catch (error) {
      showToast(error.message || 'Could not change the publication.', 'error');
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
      setDeleteState({ busy: false, error: error.message || 'Could not delete. Try again.' });
    }
  }

  const visible = items.filter((item) => filter === 'all' || item.status === filter);

  function menu(item) {
    const published = item.status === 'published';
    const actions = [
      { label: 'Edit content', icon: 'fa-pen-to-square', run: () => router.push(`/admin/catalog/${item.id}?mode=edit`) },
      { label: 'Edit details', icon: 'fa-pen', run: () => setModal({ mode: 'edit', item }) },
      published && item.unpublishedChanges
        ? { label: 'Publish changes', icon: 'fa-paper-plane', run: () => setPublished(item, true) }
        : null,
      published
        ? { label: 'Unpublish', icon: 'fa-eye-slash', run: () => setPublished(item, false) }
        : { label: 'Publish to catalog', icon: 'fa-paper-plane', run: () => setPublished(item, true) },
      { label: 'Delete', icon: 'fa-trash', danger: true, run: () => { setDeleteState({ busy: false, error: '' }); setDeleteTarget(item); } },
    ].filter(Boolean);
    return (
      <div className="flow-board-menu-wrap">
        <button
          type="button"
          className={`flow-board-more ${menuId === item.id ? 'active' : ''}`}
          aria-label={`Actions for ${item.title}`}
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
              {item.label}
              {item.id !== 'all' && ` · ${items.filter((entry) => entry.status === item.id).length}`}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="text-secondary small py-3">
          <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
          Loading catalog materials…
        </div>
      )}

      {!loading && loadError && (
        <div className="alert alert-danger d-flex align-items-center justify-content-between gap-2">
          <span>{loadError}</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={load}>Try again</button>
        </div>
      )}

      {!loading && !loadError && (
        <div className="row g-3 flow-material-grid">
          <div className="col flow-material-col">
            <button type="button" className="flow-card w-100 h-100 flow-create-board flow-material-create" onClick={() => setModal({ mode: 'create' })}>
              <i className="fa-solid fa-plus fa-2x mb-3" aria-hidden="true"></i>
              <span className="fw-semibold">Add material</span>
              <span className="small text-secondary mt-1">New catalog material</span>
            </button>
          </div>
          {visible.map((item) => (
            <div className="col flow-material-col" key={item.id}>
              <MaterialCard
                item={item}
                href={`/admin/catalog/${item.id}`}
                status={statusLabel(item)}
                meta={<span>Lesson · {sectionLabel(item)}</span>}
                menu={menu(item)}
              />
            </div>
          ))}
          {visible.length === 0 && items.length > 0 && (
            <div className="col-12 text-secondary small">No materials match this filter.</div>
          )}
        </div>
      )}

      {modal && (
        <MaterialDetailsModal
          title={modal.mode === 'create' ? 'Add catalog material' : 'Edit catalog material'}
          submitLabel={modal.mode === 'create' ? 'Create material' : 'Save changes'}
          initial={modal.item}
          showPrice={false}
          onSubmit={submit}
          onClose={() => setModal(null)}
        />
      )}

      {deleteTarget && (
        <ModalShell title="Delete catalog material" onClose={() => !deleteState.busy && setDeleteTarget(null)}>
          <div className="p-4">
            {deleteState.error && <div className="alert alert-danger py-2 small">{deleteState.error}</div>}
            <p className="mb-2">Delete <strong>{deleteTarget.title}</strong>? This cannot be undone.</p>
            <p className="text-secondary small mb-4">Teachers who already added it keep their own copies.</p>
            <div className="d-flex justify-content-end gap-2">
              <button type="button" className="btn btn-outline-secondary" disabled={deleteState.busy} onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button type="button" className="btn btn-danger" disabled={deleteState.busy} onClick={confirmDelete}>
                <i className="fa-solid fa-trash me-1" aria-hidden="true"></i>
                Delete
              </button>
            </div>
          </div>
        </ModalShell>
      )}

      {toast && (
        <div className={`flow-mb-toast ${toast.tone === 'error' ? 'is-error' : ''}`} role="status">
          <span>{toast.text}</span>
          <button type="button" className="btn-close btn-close-white" aria-label="Dismiss" onClick={() => setToast(null)}></button>
        </div>
      )}
    </div>
  );
}
