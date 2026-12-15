'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Context menu for one chat message. Opens at a point (right click, long
 * press) or under a button, and reuses the dropdown styles of the materials
 * menus so it looks like the rest of FlowEducation.
 *
 * variant "row" lays the actions out horizontally (icon above label), the
 * quick-action bar for Copy / Reply / Edit / Delete.
 */
export default function MessageContextMenu({ anchor, items, onClose, variant = 'list', className = '' }) {
  const isRow = variant === 'row';
  const menuRef = useRef(null);
  const [style, setStyle] = useState({ top: anchor.y, left: anchor.x, visibility: 'hidden' });

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const { width, height } = menu.getBoundingClientRect();
    const margin = 8;
    // On phones the bottom tab bar covers the last 62px of the screen.
    const navHeight = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--flow-bottom-nav-height'),
    ) || 0;
    const bottomLimit = window.innerHeight - navHeight - margin;
    let left = anchor.alignRight ? anchor.x - width : anchor.x;
    let top = anchor.y;
    if (left + width > window.innerWidth - margin) left = window.innerWidth - width - margin;
    if (left < margin) left = margin;
    if (top + height > bottomLimit) {
      top = Math.max(margin, (anchor.top ?? anchor.y) - height - 6);
    }
    setStyle({ top, left });
  }, [anchor]);

  useEffect(() => {
    function onPointer(event) {
      if (!menuRef.current?.contains(event.target)) onClose();
    }
    function onKey(event) {
      if (event.key === 'Escape') onClose();
    }
    function onScroll(event) {
      if (!menuRef.current?.contains(event.target)) onClose();
    }
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('touchstart', onPointer, { passive: true });
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onClose);
    menuRef.current?.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('touchstart', onPointer);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      className={`flow-board-dropdown flow-mb-dropdown ${isRow ? 'flow-message-actions' : 'flow-message-menu'} ${className}`.trim()}
      role="menu"
      aria-orientation={isRow ? 'horizontal' : 'vertical'}
      onKeyDown={(event) => {
        if (!isRow || (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')) return;
        const buttons = Array.from(menuRef.current?.querySelectorAll('button:not(:disabled)') ?? []);
        const index = buttons.indexOf(document.activeElement);
        const next = buttons[(index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length];
        next?.focus();
        event.preventDefault();
      }}
      style={style}
      onContextMenu={(event) => event.preventDefault()}
    >
      {isRow ? items.filter((item) => !item.divider).map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          className={`flow-message-action ${item.danger ? 'danger' : ''}`}
          disabled={item.disabled}
          title={item.hint ?? item.label}
          onClick={() => {
            onClose();
            item.onClick?.();
          }}
        >
          {item.icon && <i className={`fa-solid ${item.icon}`} aria-hidden="true"></i>}
          <span>{item.label}</span>
        </button>
      )) : items.map((item, index) => (item.divider ? (
        <div className="flow-mb-menu-divider" key={`divider-${index}`} />
      ) : (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          className={`flow-board-menu-item ${item.danger ? 'danger' : ''}`}
          disabled={item.disabled}
          title={item.hint}
          onClick={() => {
            onClose();
            item.onClick?.();
          }}
        >
          {item.icon && <i className={`fa-solid ${item.icon} fa-fw`} aria-hidden="true"></i>}
          <span className="text-truncate">{item.label}</span>
        </button>
      )))}
    </div>
  );
}
