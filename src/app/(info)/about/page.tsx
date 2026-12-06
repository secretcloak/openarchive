import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';
import { formatCount } from '@/lib/library';
import { siteTotals } from '@/lib/server/stats';

export const metadata: Metadata = {
  title: 'About',
  description: 'OpenArchive is a free, ad-free digital library and web archive built so that sources stay findable, citable and verifiable.',
  alternates: { canonical: '/about' },
};

const PRINCIPLES = [
  { icon: 'access', title: 'Free for everyone', text: 'No paywalls, no ads and no account needed to read, watch, listen or download.' },
  { icon: 'shield', title: 'Private by design', text: 'No third-party trackers or analytics. We keep only the data the site needs to work.' },
  { icon: 'check', title: 'Open licences only', text: 'Every upload carries a Creative Commons or public-domain licence, checked before it goes live.' },
  { icon: 'link', title: 'Links that last', text: 'Archived pages get a permanent, dated address you can cite in essays, articles and papers.' },
] as const;

const TEAM = [
  { name: 'Luqman Shahzad', role: 'Project lead and back end', text: 'Database, search, web archive capture and replay, security and deployment.' },
  { name: 'Ahmed Ali', role: 'Front end and quality', text: 'Page design, accessibility, responsive layouts and end-to-end testing.' },
];

/** About page (FR-29): what the site is for, how it works and who builds it. */
export default async function AboutPage() {
  const totals = await siteTotals();
  const numbers = [
    { value: totals.published_items, label: 'open items in the library' },
    { value: totals.snapshots, label: 'archived web pages' },
    { value: totals.public_collections, label: 'public collections' },
  ];
  return (
    <article className="info-article">
      <header className="info-head">
        <span className="eyebrow"><span className="dot" /> About us</span>
        <h1>A library that keeps its sources.</h1>
        <p className="lead">
          Links break. Pages change without notice. Books and recordings disappear behind paywalls. OpenArchive is a free
          digital library and web archive that keeps knowledge findable, citable and verifiable, for anyone, for good.
        </p>
      </header>

      <ul className="info-stats" aria-label="OpenArchive in numbers">
        {numbers.map((n) => (
          <li key={n.label}><strong>{formatCount(n.value)}</strong><span>{n.label}</span></li>
        ))}
      </ul>

      <section aria-labelledby="what-heading">
        <h2 id="what-heading">What you can do here</h2>
        <div className="info-two">
          <div>
            <h3>Use the library</h3>
            <p>
              Search and browse openly licensed <Link href="/library/texts">texts</Link>, <Link href="/library/audio">audio</Link>,{' '}
              <Link href="/library/video">video</Link>, <Link href="/library/images">images</Link> and{' '}
              <Link href="/library/software">software</Link>. Read or play them in the browser, download the original file and copy a
              ready-made citation. Signed-in members can <Link href="/upload">upload their own work</Link> and gather items into{' '}
              <Link href="/collections">collections</Link>.
            </p>
          </div>
          <div>
            <h3>Archive the web</h3>
            <p>
              Paste any public address on the <Link href="/archive">archive page</Link> and we save a dated copy of how it looks right now,
              with its images and styles. Browse every saved copy of a site on the <Link href="/web">web archive</Link>, step through
              its timeline and compare two dates side by side.
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="principles-heading">
        <h2 id="principles-heading">What we stand for</h2>
        <ul className="feature-grid">
          {PRINCIPLES.map((p) => (
            <li key={p.title} className="feature">
              <span className="feature-icon"><Icon name={p.icon} /></span>
              <h3>{p.title}</h3>
              <p>{p.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="trust-heading">
        <h2 id="trust-heading">How we keep it trustworthy</h2>
        <ul className="info-list">
          <li><strong>Every upload is reviewed</strong> by a moderator before it appears, so the library only holds work that may be shared.</li>
          <li><strong>Every archived copy has a fingerprint</strong> (a SHA-256 hash) recorded when it was saved, so a citation can name exactly which copy it means.</li>
          <li><strong>Anyone can report a problem</strong> with an item or a copy, without an account. We aim to handle each report within 48 hours. See <Link href="/copyright">Copyright &amp; takedowns</Link>.</li>
          <li><strong>Site owners stay in control.</strong> We respect robots.txt and remove a site’s copies when its owner asks.</li>
        </ul>
      </section>

      <section aria-labelledby="team-heading">
        <h2 id="team-heading">Who builds it</h2>
        <p>
          OpenArchive is built by <strong>Folk Valley</strong>, a two-person team, as the group project for the Web Engineering course
          (313). The code is open, so you can see exactly how it works.
        </p>
        <ul className="team-grid">
          {TEAM.map((m) => (
            <li key={m.name} className="side-card team-card">
              <span className="team-avatar" aria-hidden="true">{m.name.split(' ').map((w) => w[0]).join('')}</span>
              <div>
                <h3>{m.name}</h3>
                <p className="team-role">{m.role}</p>
                <p>{m.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <div className="cta-band">
        <div>
          <h2>Questions or ideas?</h2>
          <p>Read the answers to common questions, or write to the team directly.</p>
        </div>
        <div className="actions-row">
          <Link className="btn" href="/help">Help &amp; FAQ</Link>
          <Link className="btn btn-ghost-light" href="/contact">Contact us</Link>
        </div>
      </div>
    </article>
  );
}
