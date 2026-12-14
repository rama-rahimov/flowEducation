import Link from 'next/link';
import PublicHeader from '@/components/landing/PublicHeader';
import { ENTRY_ROLES } from '@/lib/roles';

const TEACHER_FEATURES = [
  { icon: 'fa-users', title: 'Classes and students', text: 'Group and one-to-one classes. Invite students by email: they activate the account and choose their own password.' },
  { icon: 'fa-layer-group', title: 'Lesson builder', text: 'Lessons made of sections and exercises: words, matching, fill in the blanks, word order, speaking cards, with images and video.' },
  { icon: 'fa-book', title: 'Materials catalog', text: 'Ready-made materials from the FlowEdu team. Copy one to your materials and change it as you like.' },
  { icon: 'fa-calendar-days', title: 'Schedule', text: 'Plan lessons for each class and see your day at a glance.' },
  { icon: 'fa-list-check', title: 'Homework and review', text: 'Give homework from any lesson and review answers in one place.' },
  { icon: 'fa-comments', title: 'Chat', text: 'Private chats with students and a group chat for each class.' },
];

const STUDENT_FEATURES = [
  { icon: 'fa-book-open', title: 'Lessons', text: 'Interactive lessons from your teacher, step by step.' },
  { icon: 'fa-spell-check', title: 'Words', text: 'Your words from every lesson, repeated at the right time so they stay with you.' },
  { icon: 'fa-fire', title: 'Daily streak', text: 'A little every day: the streak shows how regular you are.' },
  { icon: 'fa-pen-to-square', title: 'Homework', text: 'See what is due, do it online and read your teacher’s feedback.' },
  { icon: 'fa-calendar-check', title: 'Schedule', text: 'Your next lessons, in your own time zone.' },
  { icon: 'fa-comment-dots', title: 'Chat with the teacher', text: 'Ask a question any time, in private or in your class chat.' },
];

const STEPS = [
  { title: 'The teacher signs up', text: 'Create a teacher account in a minute.' },
  { title: 'Prepare classes and lessons', text: 'Make a class, build lessons or take them from the catalog.' },
  { title: 'Invite students', text: 'Students get an activation link by email, choose a password and start learning.' },
];

function RoleCard({ item }) {
  return (
    <div className={`flow-role-card flow-role-card-${item.id}`}>
      <span className="flow-role-icon"><i className={`fa-solid ${item.icon}`} aria-hidden="true"></i></span>
      <h2 className="h4 mb-2">{item.title}</h2>
      <p className="text-secondary mb-4">{item.text}</p>
      <div className="flow-role-actions">
        {item.canRegister ? (
          <>
            <Link href="/register" className="btn btn-primary">Create account</Link>
            <Link href={`/login?as=${item.id}`} className="btn btn-outline-primary">Sign in</Link>
          </>
        ) : (
          <Link href={`/login?as=${item.id}`} className="btn btn-primary">Sign in</Link>
        )}
      </div>
      {item.note && (
        <p className="flow-role-note">
          <i className="fa-solid fa-envelope-open-text me-2" aria-hidden="true"></i>
          {item.note}
        </p>
      )}
    </div>
  );
}

function FeatureGrid({ items }) {
  return (
    <div className="flow-feature-grid">
      {items.map((item) => (
        <div className="flow-feature" key={item.title}>
          <span className="flow-feature-icon"><i className={`fa-solid ${item.icon}`} aria-hidden="true"></i></span>
          <div>
            <h3 className="h6 mb-1">{item.title}</h3>
            <p className="mb-0">{item.text}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="flow-landing">
      <PublicHeader links />

      <main>
        <section className="flow-hero">
          <div className="container">
            <div className="flow-hero-text">
              <span className="flow-badge-soft d-inline-block mb-3">Language learning platform</span>
              <h1 className="flow-hero-title">Teach and learn languages in one place</h1>
              <p className="flow-hero-lead">
                Classes, interactive lessons, vocabulary, schedule and homework — for teachers and their students.
              </p>
            </div>
            <div className="flow-role-grid" aria-label="Choose how you use FlowEdu">
              {ENTRY_ROLES.map((item) => <RoleCard item={item} key={item.id} />)}
            </div>
          </div>
        </section>

        <section className="flow-landing-section" id="teachers">
          <div className="container">
            <div className="flow-section-head">
              <span className="flow-section-kicker">For teachers</span>
              <h2>Everything for your lessons, without extra tools</h2>
            </div>
            <FeatureGrid items={TEACHER_FEATURES} />
          </div>
        </section>

        <section className="flow-landing-section flow-landing-section-soft" id="students">
          <div className="container">
            <div className="flow-section-head">
              <span className="flow-section-kicker">For students</span>
              <h2>Learn between lessons, not only during them</h2>
            </div>
            <FeatureGrid items={STUDENT_FEATURES} />
          </div>
        </section>

        <section className="flow-landing-section" id="how">
          <div className="container">
            <div className="flow-section-head">
              <span className="flow-section-kicker">How it works</span>
              <h2>Three steps to the first lesson</h2>
            </div>
            <ol className="flow-steps">
              {STEPS.map((step, index) => (
                <li className="flow-step" key={step.title}>
                  <span className="flow-step-number">{index + 1}</span>
                  <h3 className="h6 mb-1">{step.title}</h3>
                  <p className="mb-0">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="flow-landing-section pt-0">
          <div className="container">
            <div className="flow-cta">
              <div>
                <h2 className="h3 mb-2">Ready to start teaching?</h2>
                <p className="mb-0">Create your teacher account and invite your first students.</p>
              </div>
              <div className="d-flex flex-wrap gap-2">
                <Link href="/register" className="btn btn-light">Create teacher account</Link>
                <Link href="/login" className="btn btn-outline-light">Sign in</Link>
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
