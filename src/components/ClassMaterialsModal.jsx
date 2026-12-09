'use client';

import { useEffect, useState } from 'react';
import ModalShell from '@/components/ModalShell';
import {
  DEFAULT_COVER,
  copyCatalogMaterial,
  createMaterial as createMaterialRequest,
  importLegacyData,
  listBoards,
  listCatalog,
  listClassMaterials,
  listMaterials,
  saveClassMaterials,
} from '@/lib/materials';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EMPTY_MATERIAL = {
  title: '',
  type: 'Text',
  text: '',
  url: '',
};

function resolveMaterial(id, boards = [], mine = [], catalog = []) {
  const board = boards.find((item) => item.id === id);
  if (board) {
    return {
      id: board.id,
      title: board.title,
      type: 'Board',
      image: board.image || DEFAULT_COVER,
      source: 'board',
    };
  }

  const own = mine.find((item) => item.id === id);
  if (own) return own;

  const fromCatalog = catalog.find((item) => item.id === id);
  if (fromCatalog) return { ...fromCatalog, source: 'catalog' };

  return {
    id,
    title: id,
    type: 'Material',
    image: DEFAULT_COVER,
    source: 'board',
  };
}

function sourceLabel(source) {
  if (source === 'own') return 'My material';
  if (source === 'catalog') return 'Catalog';
  return 'Board';
}

function fileToDataUrl(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  });
}

function readArray(key, fallback) {
  try {
    const saved = localStorage.getItem(key);
    const parsed = saved ? JSON.parse(saved) : null;
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export default function ClassMaterialsModal({ classItem, onClose, onSaved }) {
  const storageKey = `flowedu_class_materials_${classItem?.id}`;
  // Real classes keep their materials in the database (students see them);
  // demo classes still use this browser's storage.
  const inDatabase = UUID.test(String(classItem?.id ?? ''));
  const [view, setView] = useState('selected');
  const [selected, setSelected] = useState([]);
  const [boards, setBoards] = useState([]);
  const [myMaterials, setMyMaterials] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [form, setForm] = useState(EMPTY_MATERIAL);
  const [file, setFile] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!inDatabase) setSelected(readArray(storageKey, []).map((item) => (typeof item === 'string' ? resolveMaterial(item) : item)).filter(Boolean));
    (async () => {
      try {
        await importLegacyData().catch(() => 0);
        const [loadedBoards, loadedMine, loadedCatalog] = await Promise.all([
          listBoards(),
          listMaterials(),
          listCatalog().catch(() => []),
        ]);
        if (cancelled) return;
        setBoards(loadedBoards);
        setMyMaterials(loadedMine);
        setCatalog(loadedCatalog);
        const legacy = readArray(storageKey, [])
          .map((item) => (typeof item === 'string' ? resolveMaterial(item, loadedBoards, loadedMine, loadedCatalog) : item))
          .filter(Boolean);
        if (!inDatabase) {
          setSelected(legacy);
          return;
        }
        let stored = await listClassMaterials(classItem.id);
        // One-time move of a selection made in this browser before it was saved on the server.
        const importFlag = `${storageKey}_imported`;
        if (!stored.length && legacy.length && !localStorage.getItem(importFlag)) {
          const own = legacy.filter((item) => loadedMine.some((mine) => mine.id === item.id) || loadedBoards.some((board) => board.id === item.id));
          if (own.length) stored = await saveClassMaterials(classItem.id, own);
          localStorage.setItem(importFlag, '1');
        }
        if (cancelled) return;
        setSelected(stored.map((item) => ({ ...item, image: item.image || DEFAULT_COVER })));
      } catch (loadFailure) {
        if (!cancelled) setLoadError(loadFailure.message || 'Materials could not be loaded.');
      }
    })();
    return () => { cancelled = true; };
  }, [storageKey, inDatabase, classItem?.id]);

  function persist(next) {
    const previous = selected;
    setSelected(next);
    onSaved?.(next);
    if (!inDatabase) {
      localStorage.setItem(storageKey, JSON.stringify(next));
      return;
    }
    saveClassMaterials(classItem.id, next).catch((saveError) => {
      setSelected(previous);
      onSaved?.(previous);
      setNotice('');
      setError(saveError.message || 'The materials could not be saved.');
      setLoadError(saveError.message || 'The materials could not be saved.');
    });
  }

  function addSelected(material) {
    if (selected.some((item) => item.id === material.id)) {
      setNotice('This material is already added.');
      setView('selected');
      return;
    }

    persist([...selected, material]);
    setNotice('Material added.');
    setError('');
    setView('selected');
  }

  function removeSelected(id) {
    persist(selected.filter((item) => item.id !== id));
    setNotice('Material removed.');
  }

  /** Catalog materials are added to My materials first (an own copy), then to the class. */
  async function addCatalog(item) {
    setNotice('');
    setError('');
    const existing = myMaterials.find((material) => material.sourceId === item.id);
    if (existing) {
      addSelected(existing);
      return;
    }
    setBusy(true);
    try {
      const copy = await copyCatalogMaterial(item.id);
      setMyMaterials((current) => [...current, copy]);
      addSelected(copy);
      setNotice('Material added to this class and to My materials.');
    } catch (copyError) {
      setError(copyError.message || 'Could not add the material.');
    } finally {
      setBusy(false);
    }
  }

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setError('');
  }

  async function createMaterial(event) {
    event.preventDefault();

    const title = form.title.trim();
    if (!title) {
      setError('Enter a material name.');
      return;
    }

    setBusy(true);
    setError('');

    let content = '';
    if (form.type === 'Text') {
      content = form.text.trim();
      if (!content) {
        setError('Enter the text of the material.');
        setBusy(false);
        return;
      }
    } else if (form.type === 'Link') {
      content = form.url.trim();
      if (!content) {
        setError('Enter a link.');
        setBusy(false);
        return;
      }
    } else if (form.type === 'File') {
      if (!file) {
        setError('Choose a file.');
        setBusy(false);
        return;
      }
      content = await fileToDataUrl(file);
    }

    try {
      const material = await createMaterialRequest({
        kind: form.type.toLowerCase(),
        title,
        body: content,
        fileName: file?.name,
      });
      setMyMaterials((current) => [...current, material]);
      setForm(EMPTY_MATERIAL);
      setFile(null);
      addSelected(material);
      setNotice('Material created and added.');
    } catch (createError) {
      setError(createError.message || 'The material could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  function renderSelected() {
    return (
      <div className="p-4">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div className="text-secondary small">
            Materials selected for {classItem?.name ?? classItem?.title ?? 'this class'}.
          </div>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => {
              setNotice('');
              setError('');
              setView('add');
            }}
          >
            <i className="fa-solid fa-plus me-1" aria-hidden="true"></i>
            Add material
          </button>
        </div>

        {notice && <div className="alert alert-success py-2 small">{notice}</div>}

        {selected.length === 0 ? (
          <div className="flow-empty-materials">
            <i className="fa-solid fa-folder-open fa-2x mb-3" aria-hidden="true"></i>
            <div>No materials selected for this class yet.</div>
          </div>
        ) : (
          <div className="d-flex flex-column gap-2">
            {selected.map((item) => (
              <div className="flow-selected-material" key={item.id}>
                <img src={item.image || DEFAULT_COVER} alt="" />
                <div className="flex-grow-1">
                  <div className="fw-semibold">{item.title}</div>
                  <div className="text-secondary small">
                    {item.type} · {sourceLabel(item.source)}
                  </div>
                </div>
                <button
                  type="button"
                  className="flow-material-remove"
                  title={`Remove ${item.title}`}
                  aria-label={`Remove ${item.title}`}
                  onClick={() => removeSelected(item.id)}
                >
                  <i className="fa-solid fa-trash" aria-hidden="true"></i>
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="d-flex justify-content-end mt-4">
          <button type="button" className="btn btn-outline-secondary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    );
  }

  function renderAddChoice() {
    return (
      <div className="p-4">
        <button
          type="button"
          className="btn btn-link btn-sm p-0 mb-3 text-decoration-none"
          onClick={() => setView('selected')}
        >
          <i className="fa-solid fa-arrow-left me-1" aria-hidden="true"></i>
          Back to materials
        </button>

        <div className="row g-3">
          <div className="col-md-6">
            <button
              type="button"
              className="flow-material-choice-card"
              onClick={() => {
                setNotice('');
                setView('catalog');
              }}
            >
              <span className="flow-material-choice-icon">
                <i className="fa-solid fa-store" aria-hidden="true"></i>
              </span>
              <span className="fw-semibold h6 mb-1">Catalog</span>
              <span className="text-secondary small">
                Ready-made materials from the FlowEducation catalog.
              </span>
            </button>
          </div>
          <div className="col-md-6">
            <button
              type="button"
              className="flow-material-choice-card"
              onClick={() => {
                setNotice('');
                setError('');
                setView('create');
              }}
            >
              <span className="flow-material-choice-icon">
                <i className="fa-solid fa-pen-to-square" aria-hidden="true"></i>
              </span>
              <span className="fw-semibold h6 mb-1">Create my material</span>
              <span className="text-secondary small">
                Add your own text, file or link for this lesson.
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  function renderCatalog() {
    return (
      <div className="p-4">
        <button
          type="button"
          className="btn btn-link btn-sm p-0 mb-3 text-decoration-none"
          onClick={() => setView('add')}
        >
          <i className="fa-solid fa-arrow-left me-1" aria-hidden="true"></i>
          Back
        </button>

        <div className="text-secondary small mb-3">
          Ready-made materials from the FlowEducation catalog. Adding one also puts a copy into My materials.
        </div>
        {notice && <div className="alert alert-success py-2 small">{notice}</div>}
        {error && <div className="alert alert-danger py-2 small">{error}</div>}

        {catalog.length === 0 ? (
          <div className="flow-empty-materials">
            <i className="fa-solid fa-store fa-2x mb-3" aria-hidden="true"></i>
            <div>The catalog is empty for now.</div>
          </div>
        ) : (
          <div className="d-flex flex-column gap-2">
            {catalog.map((item) => (
              <div className="flow-selected-material" key={item.id}>
                <img src={item.image || DEFAULT_COVER} alt="" />
                <div className="flex-grow-1">
                  <div className="fw-semibold">{item.title}</div>
                  <div className="text-secondary small">{item.type}{item.level ? ` · ${item.level}` : ''}</div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  disabled={busy}
                  onClick={() => addCatalog(item)}
                >
                  Add
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  function renderCreate() {
    return (
      <form onSubmit={createMaterial} className="p-4">
        <button
          type="button"
          className="btn btn-link btn-sm p-0 mb-3 text-decoration-none"
          onClick={() => setView('add')}
        >
          <i className="fa-solid fa-arrow-left me-1" aria-hidden="true"></i>
          Back
        </button>

        {error && <div className="alert alert-danger py-2 small">{error}</div>}

        {(boards.length > 0 || myMaterials.length > 0) && (
          <div className="mb-4">
            <div className="flow-label">Your materials</div>
            <div className="d-flex flex-column gap-2">
              {boards.map((board) => (
                <div className="flow-selected-material" key={board.id}>
                  <img src={board.image || DEFAULT_COVER} alt="" />
                  <div className="flex-grow-1">
                    <div className="fw-semibold">{board.title}</div>
                    <div className="text-secondary small">Board</div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary"
                    onClick={() =>
                      addSelected({
                        id: board.id,
                        title: board.title,
                        type: 'Board',
                        image: board.image || DEFAULT_COVER,
                        source: 'board',
                      })
                    }
                  >
                    Add
                  </button>
                </div>
              ))}
              {myMaterials.map((item) => (
                <div className="flow-selected-material" key={item.id}>
                  <img src={item.image || DEFAULT_COVER} alt="" />
                  <div className="flex-grow-1">
                    <div className="fw-semibold">{item.title}</div>
                    <div className="text-secondary small">{item.type}</div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary"
                    onClick={() => addSelected(item)}
                  >
                    Add
                  </button>
                </div>
              ))}
            </div>
            <div className="flow-divider-text mt-3 mb-2">or create new</div>
          </div>
        )}

        <div className="row g-3">
          <div className="col-sm-6">
            <label className="flow-label" htmlFor="material-title">Material name</label>
            <input
              id="material-title"
              className="form-control"
              value={form.title}
              onChange={(event) => updateForm('title', event.target.value)}
              placeholder="Your material name"
            />
          </div>
          <div className="col-sm-6">
            <label className="flow-label" htmlFor="material-type">Type</label>
            <select
              id="material-type"
              className="form-select"
              value={form.type}
              onChange={(event) => updateForm('type', event.target.value)}
            >
              <option>Text</option>
              <option>File</option>
              <option>Link</option>
            </select>
          </div>
        </div>

        {form.type === 'Text' && (
          <div className="mt-3">
            <label className="flow-label" htmlFor="material-text">Text</label>
            <textarea
              id="material-text"
              className="form-control"
              rows={4}
              value={form.text}
              onChange={(event) => updateForm('text', event.target.value)}
              placeholder="Paste the material text"
            />
          </div>
        )}

        {form.type === 'Link' && (
          <div className="mt-3">
            <label className="flow-label" htmlFor="material-url">Link</label>
            <input
              id="material-url"
              type="url"
              className="form-control"
              value={form.url}
              onChange={(event) => updateForm('url', event.target.value)}
              placeholder="https://"
            />
          </div>
        )}

        {form.type === 'File' && (
          <div className="mt-3">
            <label className="flow-label" htmlFor="material-file">File</label>
            <input
              id="material-file"
              type="file"
              className="form-control"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setError('');
              }}
            />
          </div>
        )}

        <div className="d-flex justify-content-end gap-2 mt-4">
          <button type="button" className="btn btn-outline-secondary" onClick={() => setView('add')}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <i className="fa-solid fa-check me-1" aria-hidden="true"></i>
            {busy ? 'Saving' : 'Create and add'}
          </button>
        </div>
      </form>
    );
  }

  return (
    <ModalShell title="Lesson materials" onClose={onClose} wide>
      {loadError && <div className="alert alert-danger m-4 mb-0 py-2 small">{loadError}</div>}
      {view === 'selected' && renderSelected()}
      {view === 'add' && renderAddChoice()}
      {view === 'catalog' && renderCatalog()}
      {view === 'create' && renderCreate()}
    </ModalShell>
  );
}
