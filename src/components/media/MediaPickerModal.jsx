'use client';

import { useEffect, useRef, useState } from 'react';
import ModalShell from '@/components/ModalShell';
import MediaLibraryPanel from '@/components/media/MediaLibraryPanel';
import { MediaCredit } from '@/components/media/MediaView';
import {
  addYoutube,
  formatBytes,
  generateImages,
  getMediaConfig,
  importSearchImage,
  resolveYoutube,
  searchImages,
  updateMedia,
  uploadMedia,
  validateFile,
} from '@/lib/media';
import { useI18n } from '@/components/I18nProvider';

const TABS = {
  image: [
    { id: 'upload', label: 'media.tab.uploadImage', icon: 'fa-cloud-arrow-up' },
    { id: 'search', label: 'media.tab.search', icon: 'fa-magnifying-glass' },
    { id: 'ai', label: 'media.tab.ai', icon: 'fa-wand-magic-sparkles' },
    { id: 'library', label: 'mat.tab.media', icon: 'fa-photo-film' },
  ],
  video: [
    { id: 'upload', label: 'media.tab.uploadVideo', icon: 'fa-cloud-arrow-up' },
    { id: 'youtube', label: 'media.tab.youtube', icon: 'fa-brands fa-youtube' },
    { id: 'library', label: 'mat.tab.media', icon: 'fa-photo-film' },
  ],
};

function ErrorText({ children }) {
  if (!children) return null;
  return (
    <div className="flow-mb-issues mt-3" role="alert">
      <i className="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
      <span>{children}</span>
    </div>
  );
}

function UploadTab({ kind, config, saveToLibrary, onDone, onBusy }) {
  const { t } = useI18n();
  const inputRef = useRef(null);
  const uploadRef = useRef(null);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [title, setTitle] = useState('');
  const [over, setOver] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => () => uploadRef.current?.abort(), []);

  const rules = config?.[kind];
  const accept = rules ? [...rules.mimes, ...rules.extensions.map((ext) => `.${ext}`)].join(',') : `${kind}/*`;

  function choose(next) {
    if (!next) return;
    const problem = validateFile(next, kind, config, t);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setFile(next);
    setTitle(next.name.replace(/\.[^.]+$/, ''));
    setPreviewUrl(URL.createObjectURL(next));
  }

  async function upload() {
    if (!file) return;
    setError('');
    setProgress(0);
    onBusy(true);
    const job = uploadMedia(file, kind, { title: title.trim(), saveToLibrary }, setProgress);
    uploadRef.current = job;
    try {
      const asset = await job.promise;
      onDone(asset);
    } catch (uploadError) {
      setError(uploadError.message);
      setProgress(null);
    } finally {
      uploadRef.current = null;
      onBusy(false);
    }
  }

  const limitText = rules
    ? `${rules.extensions.filter((ext) => ext !== 'jpeg' && ext !== 'ogg').map((ext) => ext.toUpperCase()).join(', ')} · ${t('media.upTo', { size: formatBytes(rules.maxBytes) })}`
    : '';

  if (!file) {
    return (
      <div>
        <button
          type="button"
          className={`flow-mb-dropzone flow-media-dropzone ${over ? 'over' : ''}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => { event.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setOver(false);
            choose(event.dataTransfer.files?.[0]);
          }}
        >
          <i className={`fa-solid ${kind === 'video' ? 'fa-film' : 'fa-image'}`} aria-hidden="true"></i>
          <span className="fw-semibold">{t(kind === 'video' ? 'media.dropVideo' : 'media.dropImage')}</span>
          <span className="small text-secondary">{limitText}</span>
        </button>
        <input ref={inputRef} type="file" accept={accept} hidden onChange={(event) => { choose(event.target.files?.[0]); event.target.value = ''; }} />
        <ErrorText>{error}</ErrorText>
      </div>
    );
  }

  const uploading = progress !== null;
  return (
    <div>
      <div className="flow-media-preview">
        {kind === 'video'
          ? <video src={previewUrl} controls preload="metadata" playsInline />
          : <img src={previewUrl} alt={t('mb.preview')} />}
      </div>
      <div className="d-flex flex-wrap align-items-center gap-2 small text-secondary mt-2">
        <i className={`fa-solid ${kind === 'video' ? 'fa-file-video' : 'fa-file-image'}`} aria-hidden="true"></i>
        <span className="text-truncate">{file.name}</span>
        <span>· {formatBytes(file.size)}</span>
      </div>
      <label className="flow-label mt-3" htmlFor="media-upload-title">{t('common.title')}</label>
      <input
        id="media-upload-title"
        className="form-control"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        maxLength={200}
        disabled={uploading}
        placeholder="A name to find it later"
      />
      {uploading && (
        <div className="mt-3">
          <div className="d-flex justify-content-between small text-secondary mb-1">
            <span>{progress < 100 ? t('media.uploading') : t('media.checking')}</span>
            <span>{progress}%</span>
          </div>
          <div className="progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={t('media.progress')}>
            <div className="progress-bar" style={{ width: `${progress}%` }}></div>
          </div>
        </div>
      )}
      <ErrorText>{error}</ErrorText>
      <div className="d-flex flex-wrap justify-content-end gap-2 mt-3">
        {uploading ? (
          <button type="button" className="btn btn-outline-secondary" onClick={() => uploadRef.current?.abort()}>{t('media.cancelUpload')}</button>
        ) : (
          <>
            <button type="button" className="btn btn-outline-secondary" onClick={() => { setFile(null); setError(''); }}>{t('media.anotherFile')}</button>
            <button type="button" className="btn btn-primary" onClick={upload}>
              <i className="fa-solid fa-cloud-arrow-up me-2" aria-hidden="true"></i>
              {t('media.uploadAdd')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function SearchTab({ config, saveToLibrary, onDone, onBusy }) {
  const { t } = useI18n();
  const providers = config?.search?.providers ?? [];
  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState(providers[0]?.id ?? '');
  const [results, setResults] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');

  async function run(event, nextPage = 1) {
    event?.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError('');
    if (nextPage === 1) setSelected(null);
    try {
      const data = await searchImages(query.trim(), provider, nextPage);
      setResults((current) => (nextPage === 1 ? data : { ...data, items: [...(current?.items ?? []), ...data.items] }));
      setPage(nextPage);
    } catch (searchError) {
      setError(searchError.message);
    } finally {
      setLoading(false);
    }
  }

  async function add() {
    if (!selected) return;
    setImporting(true);
    onBusy(true);
    setError('');
    try {
      const asset = await importSearchImage({
        provider: selected.provider,
        externalId: selected.externalId,
        title: selected.title,
        saveToLibrary,
      });
      onDone(asset);
    } catch (importError) {
      setError(importError.message);
    } finally {
      setImporting(false);
      onBusy(false);
    }
  }

  if (!providers.length) {
    return <div className="flow-empty-materials">{t('media.searchOff')}</div>;
  }

  return (
    <div>
      <form className="d-flex flex-wrap gap-2" onSubmit={run}>
        <div className="flow-student-search flex-grow-1">
          <i className="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
          <input
            className="form-control"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('media.searchPh')}
            aria-label={t('media.tab.search')}
            autoFocus
          />
        </div>
        {providers.length > 1 && (
          <select className="form-select w-auto" value={provider} onChange={(event) => setProvider(event.target.value)} aria-label={t('media.source')}>
            {providers.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        )}
        <button type="submit" className="btn btn-primary" disabled={loading || !query.trim()}>{t('common.search')}</button>
      </form>
      <div className="flow-mb-help mt-2">
        {t('media.licenseNote')}
      </div>
      <ErrorText>{error}</ErrorText>

      {results && results.items.length === 0 && !loading && (
        <div className="flow-empty-materials mt-3">{t('media.nothingFound')}</div>
      )}
      {results && results.items.length > 0 && (
        <div className="flow-media-grid mt-3">
          {results.items.map((item) => {
            const active = selected?.externalId === item.externalId && selected?.provider === item.provider;
            return (
              <div key={`${item.provider}-${item.externalId}`} className={`flow-media-card ${active ? 'selected' : ''}`}>
                <button type="button" className="flow-media-card-main" onClick={() => setSelected(item)} aria-pressed={active}>
                  <span className="flow-media-thumb">
                    <img src={item.thumbnailUrl} alt={item.title} loading="lazy" referrerPolicy="no-referrer" />
                  </span>
                  <span className="flow-media-card-text">
                    <span className="flow-media-card-title" title={item.title}>{item.title}</span>
                    <span className="flow-media-card-meta">{item.license}</span>
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}
      {loading && (
        <div className="text-center text-secondary small py-3">
          <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
          {t('media.searching')}
        </div>
      )}
      {results?.hasMore && !loading && (
        <div className="text-center mt-3">
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => run(null, page + 1)}>{t('media.loadMore')}</button>
        </div>
      )}

      {selected && (
        <div className="flow-media-selection">
          <div className="min-w-0">
            <div className="fw-semibold text-truncate">{selected.title}</div>
            <MediaCredit credit={selected} compact />
          </div>
          <button type="button" className="btn btn-primary flex-shrink-0" onClick={add} disabled={importing}>
            {importing
              ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
              : <i className="fa-solid fa-plus me-2" aria-hidden="true"></i>}
            {t('mb.addImage')}
          </button>
        </div>
      )}
    </div>
  );
}

const AI_SIZES = [
  { id: '1024x1024', label: 'media.square' },
  { id: '1536x1024', label: 'media.landscape' },
  { id: '1024x1536', label: 'media.portrait' },
];

function AiTab({ config, saveToLibrary, onDone, onBusy }) {
  const { t } = useI18n();
  const [prompt, setPrompt] = useState('');
  const [count, setCount] = useState(2);
  const [size, setSize] = useState('1024x1024');
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  if (!config?.ai?.enabled) {
    return (
      <div className="flow-empty-materials">
        <div>
          <i className="fa-solid fa-wand-magic-sparkles fa-2x mb-2" aria-hidden="true"></i>
          <div>{t('media.aiOff')}</div>
          <div className="small">{t('media.aiOffText')}</div>
        </div>
      </div>
    );
  }

  async function generate(event) {
    event.preventDefault();
    if (prompt.trim().length < 3) return;
    setLoading(true);
    onBusy(true);
    setError('');
    setSelected(null);
    try {
      const data = await generateImages({ prompt: prompt.trim(), count, size });
      setItems(data.items ?? []);
      setSelected(data.items?.[0] ?? null);
    } catch (generateError) {
      setError(generateError.message);
    } finally {
      setLoading(false);
      onBusy(false);
    }
  }

  async function add() {
    if (!selected) return;
    setAdding(true);
    setError('');
    try {
      const asset = saveToLibrary && !selected.inLibrary ? await updateMedia(selected.id, { inLibrary: true }) : selected;
      onDone(asset);
    } catch (addError) {
      setError(addError.message);
    } finally {
      setAdding(false);
    }
  }

  return (
    <div>
      <form onSubmit={generate}>
        <label className="flow-label" htmlFor="media-ai-prompt">{t('media.describe')}</label>
        <textarea
          id="media-ai-prompt"
          className="form-control"
          rows={3}
          maxLength={1000}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder={t('media.describePh')}
          autoFocus
        />
        <div className="d-flex flex-wrap align-items-end gap-3 mt-3">
          <div>
            <span className="flow-label">{t('media.variants')}</span>
            <div className="flow-mb-segmented" role="group" aria-label={t('media.variantsCount')}>
              {[1, 2, 4].map((value) => (
                <button key={value} type="button" className={count === value ? 'active' : ''} onClick={() => setCount(value)}>{value}</button>
              ))}
            </div>
          </div>
          <div>
            <span className="flow-label">{t('media.shape')}</span>
            <div className="flow-mb-segmented" role="group" aria-label={t('media.shape')}>
              {AI_SIZES.map((item) => (
                <button key={item.id} type="button" className={size === item.id ? 'active' : ''} onClick={() => setSize(item.id)}>{t(item.label)}</button>
              ))}
            </div>
          </div>
          <button type="submit" className="btn btn-primary ms-auto" disabled={loading || prompt.trim().length < 3}>
            {loading
              ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
              : <i className="fa-solid fa-wand-magic-sparkles me-2" aria-hidden="true"></i>}
            {items.length ? t('media.generateAgain') : t('media.generate')}
          </button>
        </div>
      </form>
      {loading && <div className="flow-mb-help mt-2">{t('media.generating')}</div>}
      <ErrorText>{error}</ErrorText>

      {items.length > 0 && (
        <>
          <div className="flow-media-grid large mt-3">
            {items.map((item, index) => (
              <div key={item.id} className={`flow-media-card ${selected?.id === item.id ? 'selected' : ''}`}>
                <button type="button" className="flow-media-card-main" onClick={() => setSelected(item)} aria-pressed={selected?.id === item.id}>
                  <span className="flow-media-thumb square">
                    <img src={item.url} alt={`Variant ${index + 1}`} />
                  </span>
                  <span className="flow-media-card-text">
                    <span className="flow-media-card-title">Variant {index + 1}</span>
                  </span>
                </button>
              </div>
            ))}
          </div>
          <div className="flow-mb-help mt-2">{t('media.variantsDeleted')}</div>
          <div className="d-flex justify-content-end mt-3">
            <button type="button" className="btn btn-primary" onClick={add} disabled={!selected || adding}>
              <i className="fa-solid fa-plus me-2" aria-hidden="true"></i>
              {t('media.addSelected')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function YoutubeTab({ saveToLibrary, onDone, onBusy }) {
  const { t } = useI18n();
  const [url, setUrl] = useState('');
  const [info, setInfo] = useState(null);
  const [title, setTitle] = useState('');
  const [checking, setChecking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  async function check(event) {
    event?.preventDefault();
    if (!url.trim()) return;
    setChecking(true);
    setError('');
    setInfo(null);
    try {
      const data = await resolveYoutube(url.trim());
      setInfo(data);
      setTitle(data.title);
    } catch (checkError) {
      setError(checkError.message);
    } finally {
      setChecking(false);
    }
  }

  async function add() {
    setAdding(true);
    onBusy(true);
    setError('');
    try {
      onDone(await addYoutube({ url: url.trim(), title: title.trim() || undefined, saveToLibrary }));
    } catch (addError) {
      setError(addError.message);
    } finally {
      setAdding(false);
      onBusy(false);
    }
  }

  return (
    <div>
      <form className="d-flex flex-wrap gap-2" onSubmit={check}>
        <input
          className="form-control flex-grow-1 w-auto"
          value={url}
          onChange={(event) => { setUrl(event.target.value); setInfo(null); }}
          placeholder="https://www.youtube.com/watch?v=…"
          aria-label={t('media.youtubeLink')}
          inputMode="url"
          autoFocus
        />
        <button type="submit" className="btn btn-outline-primary" disabled={checking || !url.trim()}>
          {checking && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>}
          {t('media.checkLink')}
        </button>
      </form>
      <div className="flow-mb-help mt-2">
        {t('media.youtubeNote')}
      </div>
      <ErrorText>{error}</ErrorText>

      {info && (
        <div className="mt-3">
          <div className="flow-media-embed">
            <iframe
              src={`${info.embedUrl}?rel=0`}
              title={info.title}
              allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            ></iframe>
          </div>
          <label className="flow-label mt-3" htmlFor="media-youtube-title">{t('common.title')}</label>
          <input id="media-youtube-title" className="form-control" value={title} maxLength={200} onChange={(event) => setTitle(event.target.value)} />
          {info.author && <div className="flow-mb-help">Channel: {info.author}</div>}
          <div className="d-flex justify-content-end mt-3">
            <button type="button" className="btn btn-primary" onClick={add} disabled={adding}>
              {adding
                ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
                : <i className="fa-solid fa-plus me-2" aria-hidden="true"></i>}
              {t('media.addVideo')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function LibraryTab({ kind, onDone }) {
  const [selected, setSelected] = useState(null);
  return (
    <div>
      <MediaLibraryPanel kind={kind} mode="select" selectedId={selected?.id} onSelect={setSelected} />
      <div className="d-flex justify-content-end mt-3">
        <button type="button" className="btn btn-primary" disabled={!selected} onClick={() => onDone(selected)}>
          <i className="fa-solid fa-plus me-2" aria-hidden="true"></i>
          Add {kind === 'video' ? 'video' : 'image'}
        </button>
      </div>
    </div>
  );
}

/**
 * Add an image or a video. Images and videos have their own set of sources.
 * "Save to Media Library" is off by default: the file is then used only in this material.
 */
export default function MediaPickerModal({ kind = 'image', title, onPick, onClose, libraryOnly = false, forceLibrary = false }) {
  const { t } = useI18n();
  const tabs = TABS[kind].filter((tab) => !(forceLibrary && tab.id === 'library'));
  const [tab, setTab] = useState(libraryOnly ? 'library' : tabs[0].id);
  const [saveToLibrary, setSaveToLibrary] = useState(forceLibrary);
  const [config, setConfig] = useState(null);
  const [configError, setConfigError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getMediaConfig().then(setConfig).catch((error) => setConfigError(error.message || t('media.serviceOff')));
  }, []);

  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape' && !busy) onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const props = { kind, config, saveToLibrary, onDone: onPick, onBusy: setBusy };

  return (
    <ModalShell title={title ?? (kind === 'video' ? t('media.addVideo') : t('mb.addImage'))} onClose={() => !busy && onClose()} wide>
      <div className="p-4 flow-media-picker">
        {!libraryOnly && (
          <div className="flow-mb-chips mb-3" role="tablist" aria-label={t('media.howToAdd')}>
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`flow-mb-chip ${tab === item.id ? 'active' : ''}`}
                onClick={() => !busy && setTab(item.id)}
                disabled={busy && tab !== item.id}
              >
                <i className={`${item.icon.startsWith('fa-brands') ? item.icon : `fa-solid ${item.icon}`} me-1`} aria-hidden="true"></i>
                {t(item.label)}
              </button>
            ))}
          </div>
        )}

        {configError ? (
          <div className="alert alert-danger small mb-0">{configError}</div>
        ) : !config ? (
          <div className="text-center text-secondary small py-4">
            <span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>
            {t('common.loading')}
          </div>
        ) : (
          <>
            {tab === 'upload' && <UploadTab {...props} />}
            {tab === 'search' && <SearchTab {...props} />}
            {tab === 'ai' && <AiTab {...props} />}
            {tab === 'youtube' && <YoutubeTab {...props} />}
            {tab === 'library' && <LibraryTab kind={kind} onDone={onPick} />}
          </>
        )}
      </div>
      {tab !== 'library' && !forceLibrary && (
        <div className="flow-media-picker-footer">
          <div className="form-check form-switch mb-0">
            <input
              className="form-check-input"
              type="checkbox"
              role="switch"
              id="media-save-library"
              checked={saveToLibrary}
              onChange={(event) => setSaveToLibrary(event.target.checked)}
              disabled={busy}
            />
            <label className="form-check-label small" htmlFor="media-save-library">{t('media.saveToLibrary')}</label>
          </div>
          <span className="flow-mb-help mt-0">
            {saveToLibrary ? t('media.reuse') : t('media.onlyHere')}
          </span>
        </div>
      )}
    </ModalShell>
  );
}
