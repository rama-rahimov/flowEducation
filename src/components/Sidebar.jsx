'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import useMenuAlerts from '@/components/useMenuAlerts';
import { useI18n } from '@/components/I18nProvider';

const MENUS = {
  teacher: [
    { href: '/teacher/dashboard', label: 'nav.dashboard', icon: 'fa-gauge-high' },
    { href: '/teacher/classes', label: 'nav.classes', icon: 'fa-users' },
    { href: '/teacher/students', label: 'nav.students', icon: 'fa-user-group' },
    { href: '/teacher/schedule', label: 'nav.schedule', icon: 'fa-calendar-days' },
    { href: '/teacher/materials', label: 'nav.materials', icon: 'fa-folder-open' },
    { href: '/teacher/assignments', label: 'nav.assignments', icon: 'fa-list-check' },
    { href: '/messages', label: 'nav.messages', icon: 'fa-comments' },
  ],
  student: [
    { href: '/student/dashboard', label: 'nav.dashboard', icon: 'fa-house' },
    { href: '/student/classes', label: 'nav.myClasses', icon: 'fa-users' },
    { href: '/student/lessons', label: 'nav.myLessons', icon: 'fa-graduation-cap' },
    { href: '/student/words', label: 'nav.myWords', icon: 'fa-book-open' },
    { href: '/student/assignments', label: 'nav.assignments', icon: 'fa-list-check' },
    { href: '/messages', label: 'nav.messages', icon: 'fa-comments' },
    { href: '/student/settings', label: 'nav.settings', icon: 'fa-gear' },
  ],
  admin: [
    { href: '/admin/dashboard', label: 'nav.dashboard', icon: 'fa-gauge-high' },
    { href: '/admin/catalog', label: 'nav.catalog', icon: 'fa-store' },
    { href: '/admin/users', label: 'nav.users', icon: 'fa-users' },
    { href: '/admin/teachers', label: 'nav.teachers', icon: 'fa-chalkboard-user' },
    { href: '/admin/payments', label: 'nav.payments', icon: 'fa-credit-card' },
    { href: '/admin/payouts', label: 'nav.payouts', icon: 'fa-money-bill-transfer' },
    { href: '/admin/plans', label: 'nav.plans', icon: 'fa-layer-group' },
    { href: '/admin/promotions', label: 'nav.promotions', icon: 'fa-bullhorn' },
    { href: '/admin/support', label: 'nav.support', icon: 'fa-headset' },
    { href: '/admin/settings', label: 'nav.settings', icon: 'fa-gear' },
  ],
};

const ROLE_KEYS = {
  1: 'student',
  2: 'teacher',
  3: 'admin',
};

// Admin and student sections keep their menu item active on nested pages
// (e.g. /admin/catalog/<id>, /student/lessons/<id>).
function isActive(pathname, href) {
  if (pathname === href) return true;
  return (href.startsWith('/admin/') || href.startsWith('/student/') || href === '/teacher/assignments') && pathname.startsWith(`${href}/`);
}

function roleFromPath(pathname) {
  if (pathname.startsWith('/teacher')) return 'teacher';
  if (pathname.startsWith('/admin')) return 'admin';
  return 'student';
}

export default function Sidebar({ user }) {
  const pathname = usePathname();
  const role = ROLE_KEYS[user?.role] ?? roleFromPath(pathname);
  const items = MENUS[role] ?? MENUS.student;
  const [mobileOpen, setMobileOpen] = useState(false);
  const badges = useMenuAlerts(user);
  const { t } = useI18n();

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    function handleKey(event) {
      if (event.key === 'Escape') setMobileOpen(false);
    }

    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, []);

  return (
    <>
      <button
        type="button"
        className="flow-sidebar-toggle"
        aria-label={t('nav.openMenu')}
        aria-expanded={mobileOpen}
        aria-controls="flow-sidebar"
        onClick={() => setMobileOpen(true)}
      >
        <i className="fa-solid fa-bars" aria-hidden="true"></i>
        {Object.values(badges).some((count) => count > 0) && <span className="flow-nav-badge flow-nav-badge-dot" aria-hidden="true"></span>}
      </button>

      {mobileOpen && (
        <div
          className="flow-sidebar-backdrop"
          role="presentation"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        id="flow-sidebar"
        className={`flow-sidebar d-flex flex-column${items.length > 6 ? ' flow-sidebar-scroll' : ''}${mobileOpen ? ' is-mobile-open' : ''}`}
      >
        <button
          type="button"
          className="flow-sidebar-close"
          aria-label={t('nav.closeMenu')}
          onClick={() => setMobileOpen(false)}
        >
          <i className="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>

        <nav className="d-flex flex-column gap-1">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`flow-nav-link ${isActive(pathname, item.href) ? 'active' : ''}`}
              onClick={() => setMobileOpen(false)}
            >
              <span className="flow-nav-icon-wrap">
                <i className={`fa-solid ${item.icon} flow-nav-icon`} aria-hidden="true"></i>
                {badges[item.href] > 0 && (
                  <span className="flow-nav-badge" aria-label={`${badges[item.href]} new`}>
                    {badges[item.href] > 99 ? '99+' : badges[item.href]}
                  </span>
                )}
              </span>
              <span className="flow-nav-label">{t(item.label)}</span>
            </Link>
          ))}
        </nav>
      </aside>
    </>
  );
}
