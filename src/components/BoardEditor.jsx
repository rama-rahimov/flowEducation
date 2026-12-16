'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { DEFAULT_BOARD_COVER, getBoard, updateBoard } from '@/lib/materials';
import { useI18n } from '@/components/I18nProvider';

const TOOLS = [
  { id: 'select', icon: 'fa-arrow-pointer', label: 'board.select' },
  { id: 'text', icon: 'fa-font', label: 'mat.type.text' },
  { id: 'rect', icon: 'fa-square', label: 'board.rect' },
  { id: 'circle', icon: 'fa-circle', label: 'board.circle' },
  { id: 'line', icon: 'fa-slash', label: 'board.line' },
  { id: 'pen', icon: 'fa-pen', label: 'board.pencil' },
  { id: 'sticky', icon: 'fa-sticky-note', label: 'board.note' },
  { id: 'image', icon: 'fa-image', label: 'mat.type.image' },
];

const GALLERY_IMAGES = [
  '/boards/board-a2.svg',
  '/boards/board-private.svg',
  '/boards/board-warmup.svg',
];

const DEFAULT_BOARD = {
  id: 'board',
  title: '',
  image: DEFAULT_BOARD_COVER,
};

const DEFAULT_SIZES = {
  text: { width: 140, height: 40 },
  sticky: { width: 140, height: 110 },
  rect: { width: 140, height: 90 },
  circle: { width: 100, height: 100 },
  line: { width: 180, height: 4 },
  image: { width: 180, height: 120 },
};

const MIN_SIZES = {
  text: { width: 60, height: 28 },
  sticky: { width: 90, height: 70 },
  rect: { width: 40, height: 30 },
  circle: { width: 40, height: 40 },
  line: { width: 60, height: 4 },
  image: { width: 60, height: 40 },
};

const RESIZE_HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

const PEN_COLORS = ['#0f172a', '#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6'];
const PEN_SIZES = [2, 4, 8];

function getSize(element) {
  return {
    width: Number(element.width) || DEFAULT_SIZES[element.type]?.width || 100,
    height: Number(element.height) || DEFAULT_SIZES[element.type]?.height || 40,
  };
}

export default function BoardEditor({ boardId }) {
  const { t } = useI18n();
  const router = useRouter();
  const canvas = useRef(null);
  const drag = useRef(null);
  const drawing = useRef(null);
  const [board, setBoard] = useState(DEFAULT_BOARD);
  const [elements, setElements] = useState([]);
  const [tool, setTool] = useState('select');
  const [selectedId, setSelectedId] = useState(null);
  const [pendingImage, setPendingImage] = useState('');
  const [penColor, setPenColor] = useState(PEN_COLORS[0]);
  const [penSize, setPenSize] = useState(PEN_SIZES[1]);
  const [showGallery, setShowGallery] = useState(false);
  const [notice, setNotice] = useState('');
  const [noticeLeaving, setNoticeLeaving] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const loaded = useRef(false);
  const [loadState, setLoadState] = useState({ status: 'loading', message: '' });
  const [reloadKey, setReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const savedSnapshot = useRef('[]');

  useEffect(() => {
    let cancelled = false;
    loaded.current = false;
    setLoadState({ status: 'loading', message: '' });
    getBoard(boardId)
      .then((found) => {
        if (cancelled) return;
        const nextElements = Array.isArray(found.elements) ? found.elements : [];
        setBoard({ ...found, image: found.image || DEFAULT_BOARD_COVER });
        setElements(nextElements);
        savedSnapshot.current = JSON.stringify(nextElements);
        loaded.current = true;
        setIsDirty(false);
        setLoadState({ status: 'ready', message: '' });
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadState({
          status: /not found/i.test(error.message ?? '') ? 'missing' : 'error',
          message: error.message || t('board.loadFailed'),
        });
      });
    return () => { cancelled = true; };
  }, [boardId, reloadKey]);

  useEffect(() => {
    if (!notice) return undefined;

    const fade = setTimeout(() => setNoticeLeaving(true), 2500);
    const clear = setTimeout(() => {
      setNotice('');
      setNoticeLeaving(false);
    }, 2900);

    return () => {
      clearTimeout(fade);
      clearTimeout(clear);
    };
  }, [notice]);

  useEffect(() => {
    if (!loaded.current) return;
    setIsDirty(JSON.stringify(elements) !== savedSnapshot.current);
  }, [elements]);

  useEffect(() => {
    function handleBeforeUnload(event) {
      if (!isDirty) return;
      event.preventDefault();
      event.returnValue = '';
    }

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    function move(event) {
      if (drawing.current) {
        const bounds = canvas.current?.getBoundingClientRect();
        if (!bounds) return;

        const point = {
          x: event.clientX - bounds.left,
          y: event.clientY - bounds.top,
        };
        const id = drawing.current.id;

        setElements((current) =>
          current.map((item) => {
            if (item.id !== id) return item;
            const last = item.points[item.points.length - 1];
            if (last && Math.hypot(point.x - last.x, point.y - last.y) < 2) {
              return item;
            }
            return { ...item, points: [...item.points, point] };
          }),
        );
        return;
      }

      const action = drag.current;
      if (!action) return;

      if (action.mode === 'resize') {
        const dx = event.clientX - action.pointerX;
        const dy = event.clientY - action.pointerY;
        const start = action.startRect;

        let x = start.x;
        let y = start.y;
        let width = start.width;
        let height = start.height;

        if (action.direction.includes('e')) {
          width = Math.max(action.minWidth, start.width + dx);
        }
        if (action.direction.includes('s')) {
          height = Math.max(action.minHeight, start.height + dy);
        }
        if (action.direction.includes('w')) {
          width = Math.max(action.minWidth, start.width - dx);
          x = start.x + (start.width - width);
        }
        if (action.direction.includes('n')) {
          height = Math.max(action.minHeight, start.height - dy);
          y = start.y + (start.height - height);
        }

        setElements((current) =>
          current.map((item) =>
            item.id === action.id ? { ...item, x, y, width, height } : item,
          ),
        );
        return;
      }

      const bounds = canvas.current?.getBoundingClientRect();
      if (!bounds) return;

      const x = event.clientX - bounds.left - action.offsetX;
      const y = event.clientY - bounds.top - action.offsetY;

      setElements((current) =>
        current.map((item) =>
          item.id === action.id ? { ...item, x, y } : item,
        ),
      );
    }

    function stop() {
      const drawingId = drawing.current?.id;
      drag.current = null;
      drawing.current = null;

      if (drawingId) {
        setElements((current) =>
          current.map((item) => {
            if (item.id !== drawingId || item.points.length > 1) return item;
            const point = item.points[0];
            return {
              ...item,
              points: [point, { x: point.x + 0.1, y: point.y + 0.1 }],
            };
          }),
        );
      }
    }

    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', stop);
    return () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', stop);
    };
  }, []);

  const selected = useMemo(
    () => elements.find((item) => item.id === selectedId) ?? null,
    [elements, selectedId],
  );

  function addElement(type, x, y) {
    const id = `el-${Date.now()}`;
    const size = DEFAULT_SIZES[type] ?? { width: 100, height: 40 };
    const base = { id, type, x, y, ...size };

    if (type === 'text') {
      setElements((current) => [...current, { ...base, text: t('mat.type.text') }]);
    } else if (type === 'sticky') {
      setElements((current) => [...current, { ...base, text: t('board.note') }]);
    } else if (type === 'image') {
      if (!pendingImage) return;
      setElements((current) => [...current, { ...base, src: pendingImage }]);
      setPendingImage('');
    } else {
      setElements((current) => [...current, base]);
    }

    setSelectedId(id);
    if (tool !== 'pen') setTool('select');
  }

  function handleCanvasMouseDown(event) {
    if (tool !== 'pen') return;
    event.preventDefault();

    const bounds = canvas.current.getBoundingClientRect();
    const point = {
      x: event.clientX - bounds.left,
      y: event.clientY - bounds.top,
    };
    const id = `el-${Date.now()}`;

    drawing.current = { id };
    setSelectedId(null);
    setElements((current) => [
      ...current,
      { id, type: 'path', points: [point], color: penColor, size: penSize },
    ]);
  }

  function handleCanvasClick(event) {
    if (tool === 'select' || tool === 'pen') return;
    const bounds = canvas.current.getBoundingClientRect();
    addElement(tool, event.clientX - bounds.left, event.clientY - bounds.top);
  }

  function chooseTool(id) {
    if (id === 'image') {
      setShowGallery(true);
      return;
    }

    if (id === 'pen') setSelectedId(null);
    setTool(id);
  }

  function chooseGalleryImage(src) {
    setPendingImage(src);
    setTool('image');
    setShowGallery(false);
  }

  function handleImagePick(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      chooseGalleryImage(String(reader.result ?? ''));
    };
    reader.readAsDataURL(file);
  }

  function bringToFront(id) {
    setElements((current) => {
      const item = current.find((element) => element.id === id);
      if (!item || current[current.length - 1]?.id === id) return current;
      return [...current.filter((element) => element.id !== id), item];
    });
  }

  function startDrag(event, element) {
    if (tool !== 'select') return;
    event.stopPropagation();
    bringToFront(element.id);
    const bounds = canvas.current.getBoundingClientRect();
    drag.current = {
      id: element.id,
      mode: 'move',
      offsetX: event.clientX - bounds.left - element.x,
      offsetY: event.clientY - bounds.top - element.y,
    };
    setSelectedId(element.id);
  }

  function startResize(event, element, direction) {
    if (tool !== 'select') return;
    event.stopPropagation();
    event.preventDefault();
    bringToFront(element.id);

    const size = getSize(element);
    const minimum = MIN_SIZES[element.type] ?? { width: 40, height: 24 };

    drag.current = {
      id: element.id,
      mode: 'resize',
      direction,
      pointerX: event.clientX,
      pointerY: event.clientY,
      startRect: {
        x: element.x,
        y: element.y,
        width: size.width,
        height: size.height,
      },
      minWidth: minimum.width,
      minHeight: minimum.height,
    };
    setSelectedId(element.id);
  }

  function updateText(id, text) {
    setElements((current) =>
      current.map((item) => (item.id === id ? { ...item, text } : item)),
    );
  }

  function deleteSelected() {
    if (!selectedId) return;
    setElements((current) => current.filter((item) => item.id !== selectedId));
    setSelectedId(null);
  }

  function moveSelected(direction) {
    if (!selectedId) return;

    setElements((current) => {
      const index = current.findIndex((item) => item.id === selectedId);
      if (index < 0) return current;

      const next = [...current];
      const [item] = next.splice(index, 1);
      const target =
        direction === 'forward'
          ? Math.min(index + 1, next.length)
          : Math.max(index - 1, 0);
      next.splice(target, 0, item);
      return next;
    });
  }

  async function saveBoard() {
    const snapshot = JSON.stringify(elements);
    setSaving(true);
    setSaveError('');
    try {
      await updateBoard(boardId, { elements });
      savedSnapshot.current = snapshot;
      setIsDirty(JSON.stringify(elements) !== snapshot);
      setNotice(t('board.saved'));
      return true;
    } catch (error) {
      setSaveError(error.message || t('mat.boardSaveFailed'));
      return false;
    } finally {
      setSaving(false);
    }
  }

  function handleBack() {
    if (isDirty) {
      setShowLeaveConfirm(true);
      return;
    }
    router.push('/teacher/materials');
  }

  function leaveWithoutSaving() {
    setIsDirty(false);
    setShowLeaveConfirm(false);
    router.push('/teacher/materials');
  }

  async function saveAndLeave() {
    const ok = await saveBoard();
    setShowLeaveConfirm(false);
    if (ok) router.push('/teacher/materials');
  }

  function renderElement(element, index) {
    const size = getSize(element);
    const isSelected = selectedId === element.id;
    const common = {
      className: `flow-board-element ${isSelected ? 'selected' : ''}`,
      style: {
        left: element.x,
        top: element.y,
        width: size.width,
        height: size.height,
        zIndex: index + 1,
      },
      onMouseDown: (event) => startDrag(event, element),
      onClick: (event) => event.stopPropagation(),
    };
    const handles = isSelected
      ? RESIZE_HANDLES.map((direction) => (
          <span
            key={direction}
            className={`flow-board-resize-handle handle-${direction}`}
            title={t('board.resize')}
            aria-label={`${t('board.resize')} ${direction}`}
            onMouseDown={(event) => startResize(event, element, direction)}
            onClick={(event) => event.stopPropagation()}
          />
        ))
      : null;

    if (element.type === 'path') {
      const points = element.points
        .map((point) => `${point.x},${point.y}`)
        .join(' ');

      return (
        <svg
          key={element.id}
          className="flow-board-path"
          style={{ zIndex: index + 1 }}
        >
          <polyline
            points={points}
            fill="none"
            stroke={element.color}
            strokeWidth={element.size}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    }

    if (element.type === 'text') {
      return (
        <div key={element.id} {...common} className={`${common.className} flow-board-text`}>
          <div
            contentEditable
            suppressContentEditableWarning
            onBlur={(event) => updateText(element.id, event.currentTarget.innerText)}
          >
            {element.text}
          </div>
          {handles}
        </div>
      );
    }

    if (element.type === 'sticky') {
      return (
        <div key={element.id} {...common} className={`${common.className} flow-board-sticky`}>
          <div
            contentEditable
            suppressContentEditableWarning
            onBlur={(event) => updateText(element.id, event.currentTarget.innerText)}
          >
            {element.text}
          </div>
          {handles}
        </div>
      );
    }

    if (element.type === 'image') {
      return (
        <div key={element.id} {...common} className={`${common.className} flow-board-image-element`}>
          <img src={element.src} alt={t('board.addition')} />
          {handles}
        </div>
      );
    }

    return (
      <div key={element.id} {...common} className={`${common.className} flow-board-shape flow-board-${element.type}`}>
        {handles}
      </div>
    );
  }

  if (loadState.status !== 'ready') {
    if (loadState.status === 'loading') {
      return (
        <div className="text-secondary small py-3">
          <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
          {t('board.loading')}
        </div>
      );
    }
    return (
      <div className="flow-card p-4">
        <h1 className="h4">{loadState.status === 'missing' ? t('board.notFound') : t('board.loadFailedTitle')}</h1>
        <p className="text-secondary">
          {loadState.status === 'missing' ? t('board.notFoundText') : loadState.message}
        </p>
        <div className="d-flex gap-2">
          {loadState.status === 'error' && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setReloadKey((value) => value + 1)}>{t('common.tryAgain')}</button>
          )}
          <Link href="/teacher/materials" className="btn btn-outline-primary btn-sm">{t('mat.backToMaterials')}</Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <button type="button" className="btn btn-link text-decoration-none text-secondary small p-0" onClick={handleBack}>
            <i className="fa-solid fa-arrow-left me-2" aria-hidden="true"></i>
            {t('nav.materials')}
          </button>
          <h1 className="h3 mb-0 mt-2">{board.title}</h1>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={saveBoard} disabled={saving}>
          {saving
            ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
            : <i className="fa-solid fa-floppy-disk me-2" aria-hidden="true"></i>}
          {t('common.save')}
        </button>
      </div>

      {saveError && <div className="alert alert-danger py-2 small">{saveError}</div>}

      {notice && (
        <div className={`alert alert-success py-2 small flow-notice ${noticeLeaving ? 'leaving' : ''}`}>
          {notice}
        </div>
      )}

      <div className="flow-card p-3">
        {tool === 'pen' && (
          <div className="flow-board-pen-settings">
            <span className="flow-board-pen-label">{t('board.pencil')}</span>
            <div className="flow-board-pen-colors">
              {PEN_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`flow-board-swatch ${penColor === color ? 'active' : ''}`}
                  style={{ backgroundColor: color }}
                  title={color}
                  aria-label={t('board.penColor', { color })}
                  onClick={() => setPenColor(color)}
                />
              ))}
            </div>
            <span className="flow-board-pen-divider" />
            <div className="flow-board-pen-sizes">
              {PEN_SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  className={`flow-board-size ${penSize === size ? 'active' : ''}`}
                  title={`${size} px`}
                  aria-label={t('board.penSize', { size })}
                  onClick={() => setPenSize(size)}
                >
                  <span
                    className="flow-board-size-dot"
                    style={{ width: size + 2, height: size + 2 }}
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="d-flex gap-3 flow-board-workspace">
          <div className="flow-board-toolbar" role="toolbar" aria-label={t('board.tools')}>
            {TOOLS.map((item) => (
              <button
                key={item.id}
                type="button"
                title={t(item.label)}
                aria-label={t(item.label)}
                className={`flow-board-tool ${tool === item.id ? 'active' : ''}`}
                onClick={() => chooseTool(item.id)}
              >
                <i className={`fa-solid ${item.icon}`} aria-hidden="true"></i>
              </button>
            ))}
            <div className="flow-board-tool-divider"></div>
            <button
              type="button"
              title={t('board.forward')}
              aria-label={t('board.forward')}
              className="flow-board-tool"
              onClick={() => moveSelected('forward')}
              disabled={!selectedId}
            >
              <i className="fa-solid fa-arrow-up" aria-hidden="true"></i>
            </button>
            <button
              type="button"
              title={t('board.backward')}
              aria-label={t('board.backward')}
              className="flow-board-tool"
              onClick={() => moveSelected('backward')}
              disabled={!selectedId}
            >
              <i className="fa-solid fa-arrow-down" aria-hidden="true"></i>
            </button>
            <button
              type="button"
              title={t('board.deleteSelected')}
              aria-label={t('board.deleteSelected')}
              className="flow-board-tool"
              onClick={deleteSelected}
              disabled={!selectedId}
            >
              <i className="fa-solid fa-trash" aria-hidden="true"></i>
            </button>
            <div className="flow-board-tool-divider"></div>
            <label className="flow-board-tool" title={t('media.tab.uploadImage')} aria-label={t('media.tab.uploadImage')}>
              <i className="fa-solid fa-file-image" aria-hidden="true"></i>
              <input type="file" accept="image/*" onChange={handleImagePick} />
            </label>
          </div>

          <div
            className={`flow-board-canvas ${tool === 'pen' ? 'pen-active' : ''}`}
            ref={canvas}
            onMouseDown={handleCanvasMouseDown}
            onClick={handleCanvasClick}
          >
            <img src={board.image} alt="" className="flow-board-canvas-bg" />
            {elements.map((element, index) => renderElement(element, index))}
          </div>
        </div>
      </div>

      {showGallery && (
        <div className="flow-modal-backdrop" onClick={() => setShowGallery(false)}>
          <div className="flow-modal" onClick={(event) => event.stopPropagation()}>
            <div className="d-flex justify-content-between align-items-center p-4 border-bottom">
              <h2 className="h5 mb-0">{t('board.chooseImage')}</h2>
              <button
                type="button"
                className="btn-close"
                aria-label={t('common.close')}
                onClick={() => setShowGallery(false)}
              ></button>
            </div>

            <div className="p-4">
              <div className="flow-board-gallery">
                {GALLERY_IMAGES.map((src) => (
                  <button
                    type="button"
                    key={src}
                    className="flow-board-gallery-item"
                    onClick={() => chooseGalleryImage(src)}
                  >
                    <img src={src} alt={t('board.galleryImage')} />
                  </button>
                ))}
              </div>

              <label className="btn btn-outline-primary btn-sm mt-3">
                <i className="fa-solid fa-upload me-2" aria-hidden="true"></i>
                {t('board.uploadDevice')}
                <input type="file" accept="image/*" onChange={handleImagePick} />
              </label>
            </div>
          </div>
        </div>
      )}

      {showLeaveConfirm && (
        <div className="flow-modal-backdrop" onClick={() => setShowLeaveConfirm(false)}>
          <div className="flow-modal" onClick={(event) => event.stopPropagation()}>
            <div className="p-4">
              <h2 className="h5 mb-2">{t('board.unsavedTitle')}</h2>
              <p className="text-secondary mb-4">{t('board.unsavedText')}</p>
              <div className="d-flex justify-content-end gap-2">
                <button type="button" className="btn btn-outline-secondary" onClick={leaveWithoutSaving}>
                  {t('board.dontSave')}
                </button>
                <button type="button" className="btn btn-primary" onClick={saveAndLeave}>
                  {t('common.save')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
