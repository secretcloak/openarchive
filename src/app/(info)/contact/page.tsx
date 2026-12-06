import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';
import { CONTACT_TOPICS } from '@/db/schema';
import { getCurrentUser } from '@/lib/server/dal';
import { CONTACT_REPLY_DAYS, TOPIC_LABELS } from '@/lib/server/contact';
import ContactForm from './ContactForm';

export const metadata: Metadata = {
  title: 'Contact us',
  description: 'Write to the OpenArchive team with questions, accessibility problems, press or partnership enquiries.',
  alternates: { canonical: '/contact' },
};

/** Contact page (FR-29). Reports about specific content go through the Report form instead. */
export default async function ContactPage({ searchParams }: PageProps<'/contact'>) {
  const [user, sp] = await Promise.all([getCurrentUser(), searchParams]);
  const topic = typeof sp.topic === 'string' && (CONTACT_TOPICS as readonly string[]).includes(sp.topic) ? sp.topic : undefined;
  return (
    <article className="info-article">
      <header className="info-head">
        <h1>Contact us</h1>
        <p className="lead">
          Questions, ideas or problems: the team reads every message and replies within {CONTACT_REPLY_DAYS} working days.
        </p>
      </header>
      <div className="contact-layout">
        <ContactForm
          topics={CONTACT_TOPICS.map((id) => ({ id, label: TOPIC_LABELS[id] }))}
          defaults={{ name: user?.username, email: user?.email, topic }}
        />
        <aside className="stack" aria-label="Other ways to get help">
          <div className="side-card">
            <h2 className="h-small"><Icon name="flag" className="inline-icon" /> Reporting content?</h2>
            <p>
              For copyright, harmful content or private information in a specific item or archived page, use the
              <strong> Report</strong> link on that page. It gets a reference number and a 48-hour response target.
            </p>
            <Link href="/copyright">How takedowns work</Link>
          </div>
          <div className="side-card">
            <h2 className="h-small"><Icon name="search" className="inline-icon" /> Quick answers</h2>
            <p>Many questions are already answered in the help pages.</p>
            <Link href="/help">Help &amp; FAQ</Link>
          </div>
        </aside>
      </div>
    </article>
  );
}
