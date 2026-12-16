'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import ModalShell from '@/components/ModalShell';
import MediaLibraryView from '@/components/media/MediaLibraryView';
import BoardFormModal from '@/components/materials/BoardFormModal';
import MaterialCard, { sectionLabel, statusLabel } from '@/components/materials/MaterialCard';
import MaterialDetailsModal from '@/components/materials/MaterialDetailsModal';
import {
  DEFAULT_BOARD_COVER,
  DEFAULT_COVER,
  materialTypeLabel,
  copyCatalogMaterial,
  createBoard,
  createMaterial,
  deleteBoard,
  deleteMaterial,
  importLegacyData,
  listBoards,
  listCatalog,
  listMaterials,
  updateBoard,
  updateMaterial,
} from '@/lib/materials';
import { useI18n } from '@/components/I18nProvider';

const TABS = [
  { id: 'mine', label: 'mat.tab.mine' },
  { id: 'catalog', label: 'nav.catalog' },
  { id: 'boards', label: 'mat.tab.boards' },
  { id: 'media', label: 'mat.tab.media' },
];

export default function MaterialsTabs() {
  const { t } = useI18n();
  const router = useRouter();
  const [active, setActive] = useState('mine');
  const [myMaterials, setMyMaterials] = useState([]);
  const [boards, setBoards] = useState([]);
  const [catalog, setCatalog] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [menuId, setMenuId] = useState(null);
  const [materialModal, setMaterialModal] = useState(null); // { mode: 'create' | 'edit', item }
  const [boardModal, setBoardModal] = useState(null); // { mode: 'create' | 'edit', item }
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'material' | 'board', item }
  const [deleteState, setDeleteState] = useState({ busy: false, error: '' });
  const [copyTarget, setCopyTarget] = useState(null); // catalog item that needs another name
  const [copyName, setCopyName] = useState('');
  const [copyState, setCopyState] = useState({ busy: false, error: '' });
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);

  const showToast = useCallback((message) => {
    window.clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = window.setTimeout(() => setToast(''), 3500);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const moved = await importLegacyData().catch(() => 0);
      const [materials, savedBoards] = await Promise.all([listMaterials(), listBoards()]);
      setMyMaterials(materials);
      setBoards(savedBoards);
      if (moved) showToast(t('mat.movedItems', { count: moved }));
    } catch (error) {
      setLoadError(error.message || t('mat.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
    return () => window.clearTimeout(toastTimer.current);
  }, [load]);

  const loadCatalog = useCallback(async () => {
    try {
      setCatalog(await listCatalog());
    } catch (error) {
      setCatalog({ error: error.message || t('mat.catalogLoadFailed') });
    }
  }, []);

  useEffect(() => {
    if (active === 'catalog' && catalog === null) loadCatalog();
  }, [active, catalog, loadCatalog]);

  useEffect(() => {
    function closeMenu(event) {
      if (!event.target.closest?.('.flow-board-menu-wrap')) setMenuId(null);
    }
    document.addEventListener('click', closeMenu);
    return () => document.removeEventListener('click', closeMenu);
  }, []);

  // ------------------------------------------------------------ materials

  async function submitMaterial(values) {
    if (materialModal.mode === 'create') {
      const created = await createMaterial({ kind: 'lesson', ...values });
      setMyMaterials((current) => [...current, created]);
      setMaterialModal(null);
      showToast(t('mat.addedToMine', { title: created.title }));
      return;
    }
    const saved = await updateMaterial(materialModal.item.id, values);
    setMyMaterials((current) => current.map((item) => (item.id === saved.id ? { ...item, ...saved } : item)));
    setMaterialModal(null);
    showToast(t('mat.changesSaved'));
  }

  // ------------------------------------------------------------ boards

  async function submitBoard(values) {
    if (boardModal.mode === 'create') {
      const created = await createBoard(values);
      setBoards((current) => [...current, created]);
      setBoardModal(null);
      showToast(t('mat.boardCreated', { title: created.title }));
      return;
    }
    const saved = await updateBoard(boardModal.item.id, values);
    setBoards((current) => current.map((item) => (item.id === saved.id ? { ...item, ...saved } : item)));
    setBoardModal(null);
    showToast(t('mat.changesSaved'));
  }

  // ------------------------------------------------------------ delete

  async function confirmDelete() {
    const { type, item } = deleteTarget;
    setDeleteState({ busy: true, error: '' });
    try {
      if (type === 'board') {
        await deleteBoard(item.id);
        setBoards((current) => current.filter((board) => board.id !== item.id));
      } else {
        await deleteMaterial(item.id);
        setMyMaterials((current) => current.filter((material) => material.id !== item.id));
      }
      setDeleteTarget(null);
      setDeleteState({ busy: false, error: '' });
    } catch (error) {
      setDeleteState({ busy: false, error: error.message || t('mat.deleteFailed') });
    }
  }

  // ------------------------------------------------------------ catalog

  async function addFromCatalog(item, title) {
    setCopyState({ busy: true, error: '' });
    try {
      const copy = await copyCatalogMaterial(item.id, title);
      setMyMaterials((current) => [...current, copy]);
      setCatalog((current) => (Array.isArray(current)
        ? current.map((entry) => (entry.id === item.id ? { ...entry, added: true } : entry))
        : current));
      setCopyTarget(null);
      setCopyState({ busy: false, error: '' });
      showToast(t('mat.addedToMine', { title: copy.title }));
    } catch (error) {
      if (!title && /already have/i.test(error.message ?? '')) {
        // The teacher already has a material with this name: ask for another one.
        setCopyTarget(item);
        setCopyName(`${item.title} (copy)`);
      }
      setCopyState({ busy: false, error: error.message || t('mat.addFailed') });
      if (!title && !/already have/i.test(error.message ?? '')) showToast(error.message || t('mat.addFailed'));
    }
  }

  function submitCopyName(event) {
    event.preventDefault();
    const name = copyName.trim();
    if (!name) {
      setCopyState({ busy: false, error: t('mat.enterName') });
      return;
    }
    addFromCatalog(copyTarget, name);
  }

  // ------------------------------------------------------------ render

  function cardMenu(item, actions) {
    return (
      <div className="flow-board-menu-wrap">
        <button
          type="button"
          className={`flow-board-more ${menuId === item.id ? 'active' : ''}`}
          aria-label={t('mb.actionsFor', { title: item.title })}
          aria-expanded={menuId === item.id}
          onClick={() => setMenuId(menuId === item.id ? null : item.id)}
        >
          <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>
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

  function renderMine() {
    return (
      <>
        <div className="col flow-material-col">
          <button type="button" className="flow-card w-100 h-100 flow-create-board flow-material-create" onClick={() => setMaterialModal({ mode: 'create' })}>
            <i className="fa-solid fa-plus fa-2x mb-3" aria-hidden="true"></i>
            <span className="fw-semibold">{t('mat.addMaterial')}</span>
          </button>
        </div>
        {myMaterials.map((item) => (
          <div className="col flow-material-col" key={item.id}>
            <MaterialCard
              item={item}
              href={`/teacher/materials/lessons/${item.id}`}
              status={item.kind === 'lesson' && item.status === 'published' ? statusLabel(item, t) : null}
              meta={(
                <>
                  <span>{item.kind === 'lesson' ? `${t('mat.type.lesson')} · ${sectionLabel(item, t)}` : materialTypeLabel(item.type, t) || t('mat.type.material')}</span>
                  {item.price && <span>{item.price}</span>}
                </>
              )}
              menu={cardMenu(item, [
                { label: t('mat.openLesson'), icon: 'fa-book-open', run: () => router.push(`/teacher/materials/lessons/${item.id}`) },
                { label: t('mat.editContent'), icon: 'fa-pen-to-square', run: () => router.push(`/teacher/materials/lessons/${item.id}?mode=edit`) },
                { label: t('mat.editDetails'), icon: 'fa-pen', run: () => setMaterialModal({ mode: 'edit', item }) },
                { label: t('common.delete'), icon: 'fa-trash', danger: true, run: () => { setDeleteState({ busy: false, error: '' }); setDeleteTarget({ type: 'material', item }); } },
              ])}
            />
          </div>
        ))}
      </>
    );
  }

  function renderCatalog() {
    if (catalog === null) {
      return <div className="col-12 text-secondary small"><span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>{t('mat.loadingCatalog')}</div>;
    }
    if (!Array.isArray(catalog)) {
      return (
        <div className="col-12">
          <div className="alert alert-danger d-flex align-items-center justify-content-between gap-2">
            <span>{catalog.error}</span>
            <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => { setCatalog(null); }}>{t('common.tryAgain')}</button>
          </div>
        </div>
      );
    }
    if (catalog.length === 0) {
      return (
        <div className="col-12">
          <div className="flow-card flow-empty-materials">
            <i className="fa-solid fa-store fa-2x mb-3" aria-hidden="true"></i>
            <div className="fw-semibold mb-1">{t('mat.catalogEmptyTitle')}</div>
            <div className="small">{t('mat.catalogEmptyText')}</div>
          </div>
        </div>
      );
    }
    return catalog.map((item) => (
      <div className="col flow-material-col" key={item.id}>
        <MaterialCard
          item={item}
          href={`/teacher/materials/catalog/${item.id}`}
          meta={<span>{t('mat.type.lesson')} · {sectionLabel(item, t)}</span>}
          footer={item.added ? (
            <span className="btn btn-sm btn-outline-success w-100 disabled" aria-disabled="true">
              <i className="fa-solid fa-check me-1" aria-hidden="true"></i>
              {t('mat.addedState')}
            </span>
          ) : (
            <button type="button" className="btn btn-sm btn-outline-primary w-100" disabled={copyState.busy} onClick={() => addFromCatalog(item)}>
              <i className="fa-solid fa-plus me-1" aria-hidden="true"></i>
              {t('mat.addToMine')}
            </button>
          )}
        />
      </div>
    ));
  }

  function renderBoards() {
    if (boards.length === 0) {
      return (
        <div className="col-12">
          <div className="flow-card flow-empty-materials">
            <i className="fa-solid fa-chalkboard fa-2x mb-3" aria-hidden="true"></i>
            <div className="fw-semibold mb-1">{t('mat.noBoards')}</div>
            <div className="small mb-3">{t('mat.noBoardsText')}</div>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setBoardModal({ mode: 'create' })}>
              <i className="fa-solid fa-plus me-2" aria-hidden="true"></i>
              {t('mat.createBoard')}
            </button>
          </div>
        </div>
      );
    }
    return (
      <>
        {boards.map((board) => (
          <div className="col-md-4" key={board.id}>
            <div className="flow-card h-100 overflow-hidden flow-board-card position-relative">
              <Link href={`/teacher/materials/boards/${board.id}`} className="flow-board-link d-block text-decoration-none">
                <img src={board.image || DEFAULT_BOARD_COVER} alt="" className="flow-board-image" />
                <div className="p-3">
                  <h2 className="h6 mb-0 text-body">{board.title}</h2>
                </div>
              </Link>
              {cardMenu(board, [
                { label: t('common.edit'), icon: 'fa-pen', run: () => setBoardModal({ mode: 'edit', item: board }) },
                { label: t('common.delete'), icon: 'fa-trash', danger: true, run: () => { setDeleteState({ busy: false, error: '' }); setDeleteTarget({ type: 'board', item: board }); } },
              ])}
            </div>
          </div>
        ))}
        <div className="col-md-4">
          <button type="button" className="flow-card w-100 h-100 flow-create-board" onClick={() => setBoardModal({ mode: 'create' })}>
            <i className="fa-solid fa-plus fa-2x mb-3" aria-hidden="true"></i>
            <span className="fw-semibold">{t('mat.createBoard')}</span>
          </button>
        </div>
      </>
    );
  }

  return (
    <div>
      <div className="d-flex flex-wrap gap-2 mb-3">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`btn btn-sm ${active === tab.id ? 'btn-primary' : 'btn-outline-primary'}`}
            onClick={() => setActive(tab.id)}
          >
            {t(tab.label)}
          </button>
        ))}
      </div>

      {active === 'media' && <MediaLibraryView />}

      {active !== 'media' && loading && active !== 'catalog' && (
        <div className="text-secondary small py-3">
          <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
          {t('mat.loadingMaterials')}
        </div>
      )}

      {active !== 'media' && !loading && loadError && active !== 'catalog' && (
        <div className="alert alert-danger d-flex align-items-center justify-content-between gap-2">
          <span>{loadError}</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={load}>{t('common.tryAgain')}</button>
        </div>
      )}

      <div className={`row g-3 ${active === 'boards' ? '' : 'flow-material-grid'}`}>
        {active === 'mine' && !loading && !loadError && renderMine()}
        {active === 'catalog' && renderCatalog()}
        {active === 'boards' && !loading && !loadError && renderBoards()}
      </div>

      {materialModal && (
        <MaterialDetailsModal
          title={materialModal.mode === 'create' ? t('mat.addMaterial') : t('mat.editMaterial')}
          submitLabel={materialModal.mode === 'create' ? t('mat.addMaterial') : t('common.saveChanges')}
          initial={materialModal.item}
          onSubmit={submitMaterial}
          onClose={() => setMaterialModal(null)}
        />
      )}

      {boardModal && (
        <BoardFormModal
          title={boardModal.mode === 'create' ? t('mat.createBoard') : t('mat.editBoard')}
          submitLabel={boardModal.mode === 'create' ? t('mat.createBoard') : t('common.saveChanges')}
          initial={boardModal.item}
          onSubmit={submitBoard}
          onClose={() => setBoardModal(null)}
        />
      )}

      {deleteTarget && (
        <ModalShell
          title={deleteTarget.type === 'board' ? t('mat.deleteBoard') : t('mat.deleteMaterial')}
          onClose={() => !deleteState.busy && setDeleteTarget(null)}
        >
          <div className="p-4">
            {deleteState.error && <div className="alert alert-danger py-2 small">{deleteState.error}</div>}
            <p className="mb-4">{t('mat.deleteConfirm', { title: deleteTarget.item.title })}</p>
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

      {copyTarget && (
        <ModalShell title={t('mat.addToMine')} onClose={() => !copyState.busy && setCopyTarget(null)}>
          <form className="p-4" onSubmit={submitCopyName} noValidate>
            {copyState.error && <div className="alert alert-danger py-2 small" role="alert">{copyState.error}</div>}
            <label className="flow-label" htmlFor="copy-name">{t('mat.nameInMine')}</label>
            <input
              id="copy-name"
              className="form-control"
              value={copyName}
              onChange={(event) => { setCopyName(event.target.value); setCopyState({ busy: false, error: '' }); }}
              maxLength={200}
              autoFocus
            />
            <div className="d-flex justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-outline-secondary" disabled={copyState.busy} onClick={() => setCopyTarget(null)}>{t('common.cancel')}</button>
              <button type="submit" className="btn btn-primary" disabled={copyState.busy}>{t('mat.addMaterial')}</button>
            </div>
          </form>
        </ModalShell>
      )}

      {toast && (
        <div className="flow-mb-toast" role="status">
          <span>{toast}</span>
          <button type="button" className="btn-close btn-close-white" aria-label={t('common.close')} onClick={() => setToast('')}></button>
        </div>
      )}
    </div>
  );
}
