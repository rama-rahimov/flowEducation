'use client';

import Link from 'next/link';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { useI18n } from '@/components/I18nProvider';

/** Header of the public pages (home, sign in, registration). */
export default function PublicHeader({ links = false }) {
  const { t } = useI18n();
  return (
    <header className="flow-public-header">
      <div className="container d-flex align-items-center justify-content-between gap-3">
        <Link href="/" className="flow-logo text-decoration-none">FlowEdu</Link>
        {links && (
          <nav className="flow-public-nav d-none d-md-flex" aria-label={t('public.sections')}>
            <a href="#teachers">{t('public.forTeachers')}</a>
            <a href="#students">{t('public.forStudents')}</a>
            <a href="#how">{t('public.how')}</a>
          </nav>
        )}
        <div className="d-flex align-items-center gap-2">
          <LanguageSwitcher />
          <Link href="/login" className="btn btn-outline-primary btn-sm">{t('public.signIn')}</Link>
        </div>
      </div>
    </header>
  );
}
