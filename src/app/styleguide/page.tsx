import type { Metadata } from 'next';
import Link from 'next/link';
import CitePanel from '@/components/CitePanel';
import { CollectionGrid } from '@/components/CollectionCard';
import CopyField from '@/components/CopyField';
import Field from '@/components/Field';
import Icon, { ICON_NAMES } from '@/components/Icon';
import { ItemGrid } from '@/components/ItemCard';
import Notice from '@/components/Notice';
import Pagination from '@/components/Pagination';
import { SnapshotGrid } from '@/components/SnapshotCard';
import { LicenseBadge, StatusBadge } from '@/components/Badges';
import { citeAll } from '@/lib/citation';
import { parseSearchParams } from '@/lib/library';
import { SPACING_TOKENS } from '@/lib/design-tokens';
import { itemSource } from '@/lib/server/citations';
import { listPublicCollections } from '@/lib/server/collections';
import { recentSnapshots } from '@/lib/server/archive';
import { search } from '@/lib/server/items';
import TokenTable from './TokenTable';

export const metadata: Metadata = {
  title: 'Style guide',
  description: 'The OpenArchive design system: colours, type, components and icons.',
  robots: { index: false, follow: false },
};

const SECTIONS = [
  ['colours', 'Colours'],
  ['type', 'Type'],
  ['buttons', 'Buttons'],
  ['forms', 'Forms'],
  ['feedback', 'Notices and badges'],
  ['cards', 'Cards'],
  ['navigation', 'Navigation'],
  ['citing', 'Copy and cite'],
  ['icons', 'Icons'],
  ['spacing', 'Spacing and shape'],
] as const;

/**
 * The living style guide (issue #18). Every example uses the real components and the real CSS,
 * with real library data where a component needs it, so this page cannot drift from the site.
 * See docs/DESIGN.md for when to use what.
 */
export default async function StyleGuidePage() {
  const [{ items }, { collections }, snaps] = await Promise.all([
    search(parseSearchParams({ limit: '2', sort: 'views' })),
    listPublicCollections({ limit: 1 }),
    recentSnapshots(1),
  ]);
  const citations = items[0] ? citeAll(itemSource(items[0] as Parameters<typeof itemSource>[0])) : null;

  return (
    <div className="container styleguide">
      <header className="page-head">
        <p className="eyebrow">Design system</p>
        <h1>Style guide</h1>
        <p className="lead">
          Paper and ink: warm backgrounds, dark text, a serif for headings and one accent colour for actions. Everything here is
          the real thing, so it always matches the site. The rules for using it are in <code>docs/DESIGN.md</code>.
        </p>
      </header>

      <nav aria-label="Style guide sections" className="styleguide-toc">
        <ul className="chip-row">
          {SECTIONS.map(([id, label]) => <li key={id}><a className="chip" href={`#${id}`}>{label}</a></li>)}
        </ul>
      </nav>

      <section id="colours" aria-labelledby="colours-h" className="sg-section">
        <h2 id="colours-h">Colours</h2>
        <p>Use the tokens, never raw hex values, so dark mode and Reading preferences keep working. Each token has a light and a dark value.</p>
        <TokenTable />
      </section>

      <section id="type" aria-labelledby="type-h" className="sg-section">
        <h2 id="type-h">Type</h2>
        <p>Headings use the serif (<code>--font-serif</code>), everything else the system sans (<code>--font-sans</code>). Code and fingerprints use <code>--font-mono</code>. Sizes follow the reader&rsquo;s text-size choice.</p>
        <div className="sg-type">
          <p className="h1-like">Heading 1: Keep knowledge alive</p>
          <p className="h2-like">Heading 2: Archived copies</p>
          <p className="h3-like">Heading 3: File details</p>
          <p>Body: Reading and downloading never need an account. Links look <a href="#type">like this</a>.</p>
          <p className="lead">Lead: a short introduction under a page title.</p>
          <p className="small muted">Small and muted: hints, dates and captions.</p>
          <p><code>Mono: 54eeb7dfa04b0e859735ec57e718f7b8</code></p>
        </div>
      </section>

      <section id="buttons" aria-labelledby="buttons-h" className="sg-section">
        <h2 id="buttons-h">Buttons</h2>
        <p>One primary button per form. Use secondary for other choices and danger only for actions that remove something. Write what happens: &ldquo;Archive now&rdquo;, not &ldquo;Submit&rdquo;.</p>
        <div className="sg-row">
          <button type="button" className="btn">Primary</button>
          <button type="button" className="btn btn-accent">Accent</button>
          <button type="button" className="btn btn-secondary">Secondary</button>
          <button type="button" className="btn btn-danger">Danger</button>
          <button type="button" className="btn btn-sm">Small</button>
          <button type="button" className="btn" disabled aria-disabled="true">Disabled</button>
          <button type="button" className="btn" aria-disabled="true"><span className="spinner" aria-hidden="true" /> Saving…</button>
          <button type="button" className="btn btn-secondary"><Icon name="download" /> With icon</button>
        </div>
      </section>

      <section id="forms" aria-labelledby="forms-h" className="sg-section">
        <h2 id="forms-h">Forms</h2>
        <p>Every field has a visible label. Put help under the label, and errors under the field in plain words that say how to fix it.</p>
        <div className="form-card sg-form">
          <Field label="Title" name="sg-title" hint="Shown on the item page and in search results." defaultValue="The Gettysburg Address" />
          <Field label="Email" name="sg-email" type="email" error="Enter an email address like name@example.com." defaultValue="not-an-email" />
          <Field label="Creator" name="sg-creator" optional />
          <div className="field">
            <label htmlFor="sg-select">Category</label>
            <select id="sg-select" name="sg-select" defaultValue="texts">
              <option value="texts">Texts &amp; Books</option>
              <option value="audio">Audio</option>
            </select>
          </div>
          <div className="field">
            <label className="checkbox"><input type="checkbox" name="sg-check" defaultChecked /> <span>A checkbox with its label</span></label>
          </div>
        </div>
      </section>

      <section id="feedback" aria-labelledby="feedback-h" className="sg-section">
        <h2 id="feedback-h">Notices and badges</h2>
        <div className="stack">
          <Notice kind="success">Your profile is saved.</Notice>
          <Notice kind="info">Capturing usually takes under a minute.</Notice>
          <Notice kind="warning">This copy was saved more than a year ago.</Notice>
          <Notice kind="error">That file is too large. Choose one under 50 MB.</Notice>
        </div>
        <div className="sg-row">
          <StatusBadge status="approved" />
          <StatusBadge status="pending" />
          <StatusBadge status="rejected" />
          <LicenseBadge id="cc-by-4.0" />
          <LicenseBadge id="public-domain" />
          <span className="badge badge-neutral"><Icon name="texts" /> Text</span>
          <span className="chip">A chip</span>
        </div>
      </section>

      <section id="cards" aria-labelledby="cards-h" className="sg-section">
        <h2 id="cards-h">Cards</h2>
        <p>Cards show real items, collections and archived copies from the library.</p>
        {items.length > 0 ? <ItemGrid items={items} /> : <p className="muted">No published items yet.</p>}
        {collections.length > 0 && <CollectionGrid collections={collections} />}
        {snaps.length > 0 && <SnapshotGrid snaps={snaps} />}
      </section>

      <section id="navigation" aria-labelledby="navigation-h" className="sg-section">
        <h2 id="navigation-h">Navigation</h2>
        <nav aria-label="Breadcrumb example" className="breadcrumbs">
          <ol><li><Link href="/">Home</Link></li><li><Link href="/library">Library</Link></li><li aria-current="page">Item</li></ol>
        </nav>
        <Pagination page={2} pages={5} href={(p) => `/styleguide?page=${p}#navigation`} />
      </section>

      <section id="citing" aria-labelledby="citing-h" className="sg-section">
        <h2 id="citing-h">Copy and cite</h2>
        <div className="sg-narrow side-card">
          <CopyField label="Permanent link" value="https://example.org/items/the-gettysburg-address" />
          {citations && <CitePanel citations={citations} />}
        </div>
      </section>

      <section id="icons" aria-labelledby="icons-h" className="sg-section">
        <h2 id="icons-h">Icons</h2>
        <p>Line icons on a 24 px grid, 1.8 px stroke, from <code>src/components/Icon.tsx</code>. They are decorative: always put a word next to them.</p>
        <ul className="icon-grid">
          {ICON_NAMES.map((n) => <li key={n}><Icon name={n} /><code>{n}</code></li>)}
        </ul>
      </section>

      <section id="spacing" aria-labelledby="spacing-h" className="sg-section">
        <h2 id="spacing-h">Spacing and shape</h2>
        <ul className="radius-row">
          {SPACING_TOKENS.slice(0, 3).map((t) => <li key={t}><span className={`radius-demo r-${t.slice(2)}`} aria-hidden="true" /><code>{t}</code></li>)}
        </ul>
        <p><code>--gap</code> sets the space between grid cards (16 to 24 px, growing with the screen) and <code>--container</code> the widest the content gets (1180 px). Touch targets are at least 44 px high.</p>
      </section>
    </div>
  );
}
