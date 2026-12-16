'use client';

import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/components/I18nProvider';

/**
 * Kebab menu that reuses the board dropdown styles. The dropdown is positioned
 * with `position: fixed` so it is never clipped by scrolling panels.
 */
export default function ActionMenu({ items, label: labelProp, className = '' }) {
  const { t } = useI18n();
  const label = labelProp ?? t('mb.moreActions');
  const [position, setPosition] = useState(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const open = position !== null;

  useEffect(() => {
    if (!open) return undefined;
    function close(event) {
      if (buttonRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) return;
      setPosition(null);
    }
    function onKey(event) {
      if (event.key === 'Escape') setPosition(null);
    }
    function onScroll(event) {
      if (menuRef.current?.contains(event.target)) return;
      setPosition(null);
    }
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  function toggle(event) {
    event.stopPropagation();
    if (open) {
      setPosition(null);
      return;
    }
    const rect = buttonRef.current.getBoundingClientRect();
    const menuHeight = Math.min(items.length * 38 + 16, 320);
    const below = rect.bottom + 6 + menuHeight < window.innerHeight;
    setPosition({
      right: Math.max(window.innerWidth - rect.right, 8),
      ...(below ? { top: rect.bottom + 6 } : { bottom: window.innerHeight - rect.top + 6 }),
    });
  }

  return (
    <>
      <button
        type="button"
        ref={buttonRef}
        className={`flow-mb-icon-button ${open ? 'active' : ''} ${className}`}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        title={label}
        onClick={toggle}
      >
        <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>
      </button>
      {open && (
        <div
          ref={menuRef}
          className="flow-board-dropdown flow-mb-dropdown"
          role="menu"
          style={position}
          onClick={(event) => event.stopPropagation()}
        >
          {items.filter(Boolean).map((item, index) => (item.divider ? (
            <div className="flow-mb-menu-divider" key={`divider-${index}`} />
          ) : item.heading ? (
            <div className="flow-mb-menu-heading" key={`heading-${index}`}>{item.heading}</div>
          ) : (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={`flow-board-menu-item ${item.danger ? 'danger' : ''}`}
              disabled={item.disabled}
              onClick={() => {
                setPosition(null);
                item.onClick?.();
              }}
            >
              {item.icon && <i className={`fa-solid ${item.icon} fa-fw`} aria-hidden="true"></i>}
              <span className="text-truncate">{item.label}</span>
            </button>
          )))}
        </div>
      )}
    </>
  );
}
