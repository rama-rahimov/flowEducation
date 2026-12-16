'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Avatar from '@/components/Avatar';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { useI18n } from '@/components/I18nProvider';
import { normalizeLocale } from '@/lib/i18n/config';

function readTheme() {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export default function Topbar({ user }) {
  const router = useRouter();
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [visible, setVisible] = useState(false);
  const [theme, setTheme] = useState('light');
  const { t, locale, setLocale } = useI18n();
  const syncedLanguage = useRef(false);

  // The language saved in the profile wins on a new device or browser (once,
  // on load; later the switcher itself keeps both in step).
  useEffect(() => {
    if (syncedLanguage.current) return;
    syncedLanguage.current = true;
    const saved = normalizeLocale(user?.preferences?.language);
    if (saved && saved !== locale) setLocale(saved, { save: false });
  }, [user?.preferences?.language, locale, setLocale]);
  const name = user?.displayName || [user?.firstName, user?.lastName].filter(Boolean).join(' ') || user?.email || 'User';

  useEffect(() => {
    const saved = localStorage.getItem('flowedu_theme') ?? readTheme();
    setTheme(saved);
    document.documentElement.dataset.theme = saved;
  }, []);

  useEffect(() => {
    function handleClick(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) closeMenu();
    }

    function handleKey(event) {
      if (event.key === 'Escape') closeMenu();
    }

    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  function closeMenu() {
    setOpen(false);
    window.setTimeout(() => setVisible(false), 180);
  }

  function toggleMenu() {
    if (open) {
      closeMenu();
      return;
    }
    setVisible(true);
    requestAnimationFrame(() => setOpen(true));
  }

  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    localStorage.setItem('flowedu_theme', next);
    document.documentElement.dataset.theme = next;
  }

  async function logout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.push('/login');
      router.refresh();
    }
  }

  const isDark = theme === 'dark';

  return (
    <header className="flow-topbar">
      <span className="flow-logo flow-topbar-logo text-decoration-none" role="img" aria-label="FlowEdu">
        FlowEdu
      </span>

      <div className="flow-topbar-actions">
      <LanguageSwitcher save />
      <div className="flow-topbar-menu-wrap" ref={rootRef}>
        <button
          type="button"
          className="flow-topbar-user"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={toggleMenu}
        >
          <Avatar userId={user?.id} name={name} photo={user?.avatarUrl} className="flow-topbar-avatar" icon="fa-circle-user" />
          <span className="flow-topbar-chevron">
            <i className={`fa-solid fa-chevron-${open ? 'up' : 'down'}`} aria-hidden="true"></i>
          </span>
        </button>

        {visible && (
          <div className={`flow-topbar-menu ${open ? 'open' : ''}`} role="menu">
            <Link href={Number(user?.role) === 1 ? '/student/settings' : '/profile'} className="flow-topbar-menu-item" role="menuitem" onClick={closeMenu}>
              <i className="fa-solid fa-gear" aria-hidden="true"></i>
              <span>{t('topbar.profile')}</span>
            </Link>
            <Link href="/pricing" className="flow-topbar-menu-item" role="menuitem" onClick={closeMenu}>
              <i className="fa-solid fa-tag" aria-hidden="true"></i>
              <span>{t('topbar.pricing')}</span>
            </Link>

            <div className="flow-topbar-divider" />

            <button type="button" className="flow-topbar-menu-item" role="menuitem" onClick={toggleTheme}>
              <i className={`fa-solid ${isDark ? 'fa-sun' : 'fa-moon'}`} aria-hidden="true"></i>
              <span>{isDark ? t('topbar.light') : t('topbar.dark')}</span>
            </button>

            <button type="button" className="flow-topbar-menu-item danger" role="menuitem" onClick={logout}>
              <i className="fa-solid fa-right-from-bracket" aria-hidden="true"></i>
              <span>{t('topbar.logout')}</span>
            </button>
          </div>
        )}
      </div>
      </div>
    </header>
  );
}
