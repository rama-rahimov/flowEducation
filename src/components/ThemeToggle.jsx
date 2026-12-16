'use client';

import { useEffect, useState } from 'react';
import { useI18n } from '@/components/I18nProvider';

export default function ThemeToggle() {
  const { t } = useI18n();
  const [theme, setTheme] = useState('light');

  useEffect(() => {
    const saved = localStorage.getItem('flowedu_theme') ?? 'light';
    setTheme(saved);
    document.documentElement.dataset.theme = saved;
  }, []);

  function toggle() {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    localStorage.setItem('flowedu_theme', next);
    document.documentElement.dataset.theme = next;
  }

  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      className="flow-theme-toggle"
      onClick={toggle}
      title={isDark ? t('theme.light') : t('theme.dark')}
      aria-label={isDark ? t('theme.light') : t('theme.dark')}
      aria-pressed={isDark}
    >
      <i className={`fa-solid ${isDark ? 'fa-sun' : 'fa-moon'}`} aria-hidden="true"></i>
    </button>
  );
}
