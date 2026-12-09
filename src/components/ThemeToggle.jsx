'use client';

import { useEffect, useState } from 'react';

export default function ThemeToggle() {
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
      title={isDark ? 'Switch to light mode' : 'Switch to evening mode'}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to evening mode'}
      aria-pressed={isDark}
    >
      <i className={`fa-solid ${isDark ? 'fa-sun' : 'fa-moon'}`} aria-hidden="true"></i>
    </button>
  );
}
