'use client';

export default function ModalShell({ title, onClose, children, wide = false }) {
  return (
    <div className="flow-modal-backdrop" onClick={onClose}>
      <div
        className={`flow-modal ${wide ? 'flow-modal-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="d-flex justify-content-between align-items-center p-4 border-bottom">
          <h2 className="h5 mb-0">{title}</h2>
          <button
            type="button"
            className="btn-close"
            aria-label="Close"
            onClick={onClose}
          ></button>
        </div>
        {children}
      </div>
    </div>
  );
}
