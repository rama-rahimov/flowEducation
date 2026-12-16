import Link from 'next/link';
import PublicHeader from '@/components/landing/PublicHeader';
import { ENTRY_ROLES } from '@/lib/roles';
import { getT } from '@/lib/i18n/server';

const TEACHER_FEATURES = [
  { icon: 'fa-users', key: 'landing.t1' },
  { icon: 'fa-layer-group', key: 'landing.t2' },
  { icon: 'fa-book', key: 'landing.t3' },
  { icon: 'fa-calendar-days', key: 'landing.t4' },
  { icon: 'fa-list-check', key: 'landing.t5' },
  { icon: 'fa-comments', key: 'landing.t6' },
];

const STUDENT_FEATURES = [
  { icon: 'fa-book-open', key: 'landing.s1' },
  { icon: 'fa-spell-check', key: 'landing.s2' },
  { icon: 'fa-fire', key: 'landing.s3' },
  { icon: 'fa-pen-to-square', key: 'landing.s4' },
  { icon: 'fa-calendar-check', key: 'landing.s5' },
  { icon: 'fa-comment-dots', key: 'landing.s6' },
];

const STEPS = [
  { key: 'landing.step1' },
  { key: 'landing.step2' },
  { key: 'landing.step3' },
];

function RoleCard({ item, t }) {
  return (
    <div className={`flow-role-card flow-role-card-${item.id}`}>
      <span className="flow-role-icon"><i className={`fa-solid ${item.icon}`} aria-hidden="true"></i></span>
      <h2 className="h4 mb-2">{t(`roles.${item.id}.title`)}</h2>
      <p className="text-secondary mb-4">{t(`roles.${item.id}.text`)}</p>
      <div className="flow-role-actions">
        {item.canRegister ? (
          <>
            <Link href="/register" className="btn btn-primary">{t('landing.createAccount')}</Link>
            <Link href={`/login?as=${item.id}`} className="btn btn-outline-primary">{t('public.signIn')}</Link>
          </>
        ) : (
          <Link href={`/login?as=${item.id}`} className="btn btn-primary">{t('public.signIn')}</Link>
        )}
      </div>
      {item.note && (
        <p className="flow-role-note">
          <i className="fa-solid fa-envelope-open-text me-2" aria-hidden="true"></i>
          {t(`roles.${item.id}.note`)}
        </p>
      )}
    </div>
  );
}

function FeatureGrid({ items, t }) {
  return (
    <div className="flow-feature-grid">
      {items.map((item) => (
        <div className="flow-feature" key={item.key}>
          <span className="flow-feature-icon"><i className={`fa-solid ${item.icon}`} aria-hidden="true"></i></span>
          <div>
            <h3 className="h6 mb-1">{t(`${item.key}.title`)}</h3>
            <p className="mb-0">{t(`${item.key}.text`)}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export default async function LandingPage() {
  const t = await getT();
  return (
    <div className="flow-landing">
      <PublicHeader links />

      <main>
        <section className="flow-hero">
          <div className="container">
            <div className="flow-hero-text">
              <span className="flow-badge-soft d-inline-block mb-3">{t('landing.badge')}</span>
              <h1 className="flow-hero-title">{t('landing.title')}</h1>
              <p className="flow-hero-lead">
                {t('landing.lead')}
              </p>
            </div>
            <div className="flow-role-grid" aria-label={t('landing.chooseRole')}>
              {ENTRY_ROLES.map((item) => <RoleCard item={item} t={t} key={item.id} />)}
            </div>
          </div>
        </section>

        <section className="flow-landing-section" id="teachers">
          <div className="container">
            <div className="flow-section-head">
              <span className="flow-section-kicker">{t('public.forTeachers')}</span>
              <h2>{t('landing.teachersTitle')}</h2>
            </div>
            <FeatureGrid items={TEACHER_FEATURES} t={t} />
          </div>
        </section>

        <section className="flow-landing-section flow-landing-section-soft" id="students">
          <div className="container">
            <div className="flow-section-head">
              <span className="flow-section-kicker">{t('public.forStudents')}</span>
              <h2>{t('landing.studentsTitle')}</h2>
            </div>
            <FeatureGrid items={STUDENT_FEATURES} t={t} />
          </div>
        </section>

        <section className="flow-landing-section" id="how">
          <div className="container">
            <div className="flow-section-head">
              <span className="flow-section-kicker">{t('public.how')}</span>
              <h2>{t('landing.howTitle')}</h2>
            </div>
            <ol className="flow-steps">
              {STEPS.map((step, index) => (
                <li className="flow-step" key={step.key}>
                  <span className="flow-step-number">{index + 1}</span>
                  <h3 className="h6 mb-1">{t(`${step.key}.title`)}</h3>
                  <p className="mb-0">{t(`${step.key}.text`)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="flow-landing-section pt-0">
          <div className="container">
            <div className="flow-cta">
              <div>
                <h2 className="h3 mb-2">{t('landing.ctaTitle')}</h2>
                <p className="mb-0">{t('landing.ctaText')}</p>
              </div>
              <div className="d-flex flex-wrap gap-2">
                <Link href="/register" className="btn btn-light">{t('landing.ctaButton')}</Link>
                <Link href="/login" className="btn btn-outline-light">{t('public.signIn')}</Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="flow-public-footer">
        <div className="container d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span className="flow-logo">FlowEdu</span>
          <span className="small">© {new Date().getFullYear()} FlowEdu</span>
        </div>
      </footer>
    </div>
  );
}
