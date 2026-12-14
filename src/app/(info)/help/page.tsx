import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ACCEPTED_TYPES, LICENSES, MAX_UPLOAD_BYTES, formatBytes } from '@/lib/library';
import { DAILY_QUOTA } from '@/lib/server/archive';

export const metadata: Metadata = {
  title: 'Help & FAQ',
  description: 'Answers to common questions about searching, uploading, licences, archiving web pages, citing and reporting on OpenArchive.',
  alternates: { canonical: '/help' },
};

type Faq = { id: string; q: string; a: ReactNode };
type Group = { id: string; title: string; items: Faq[] };

const fileTypes = [...new Set(Object.values(ACCEPTED_TYPES).map((t) => t.ext.toUpperCase()))].join(', ');

const GROUPS: Group[] = [
  {
    id: 'start',
    title: 'Getting started',
    items: [
      { id: 'account-needed', q: 'Do I need an account?', a: <p>No. Anyone can search, read, play, download and cite items, and browse the web archive. You need a free account to upload, save favourites, build collections and archive new pages.</p> },
      { id: 'reading', q: 'Can I make the text bigger, use dark mode or a dyslexia-friendly font?', a: <p>Yes. Open <Link href="/reading">Reading preferences</Link> from the <strong>Aa</strong> button at the top of every page. You can choose light or dark colours, four text sizes, the Atkinson Hyperlegible or OpenDyslexic typefaces and wider spacing. Your choices are saved on this device, with or without an account.</p> },
      { id: 'shortcuts', q: 'Are there keyboard shortcuts?', a: (
        <>
          <p>Yes. Press <kbd>?</kbd> on any page to see them all. They are off while you type in a box and never use Ctrl, Alt or ⌘.</p>
          <ul>
            <li><kbd>/</kbd> jumps to the search box.</li>
            <li><kbd>g</kbd> then <kbd>h</kbd>, <kbd>l</kbd>, <kbd>a</kbd> or <kbd>r</kbd> goes to Home, the Library, the Web Archive or Reading preferences.</li>
            <li>On an archived page, <kbd>[</kbd> opens the older copy and <kbd>]</kbd> the newer one.</li>
          </ul>
        </>
      ) },
      { id: 'install', q: 'Can I install OpenArchive as an app?', a: <p>Yes. In Chrome or Edge, use the install icon in the address bar. On an iPhone or iPad, tap Share, then Add to Home Screen. On Android, open the browser menu, then Install app. The app opens in its own window and shows a helpful page when you are offline.</p> },
      { id: 'cost', q: 'Does it cost anything?', a: <p>No. OpenArchive is free, has no adverts and no paid tiers.</p> },
      { id: 'verify-email', q: 'I did not get the confirmation email', a: <p>Check your spam folder first. Emails can take a few minutes. If it still has not arrived, <Link href="/check-email">send a new confirmation link</Link> or <Link href="/contact">contact us</Link>.</p> },
      { id: 'forgot-password', q: 'I forgot my password', a: <p>Use <Link href="/forgot-password">Forgot password</Link>. We email you a link that works once, for one hour. For your safety, resetting your password signs you out everywhere else.</p> },
    ],
  },
  {
    id: 'library',
    title: 'Finding things in the library',
    items: [
      { id: 'search-tips', q: 'How do I search well?', a: (
        <>
          <p>Type a few words into the search box. Results match titles, creators, descriptions and tags, and words like “running” also find “run”. Then narrow them down with the filters for type, licence, language and year.</p>
          <ul>
            <li>Put a phrase in quotes for an exact match: <code>&quot;climate change&quot;</code></li>
            <li>Put a minus sign before a word to leave it out: <code>jazz -live</code></li>
            <li>Use <code>OR</code> to find either word: <code>poster OR flyer</code></li>
          </ul>
        </>
      ) },
      { id: 'reuse', q: 'Can I reuse what I find?', a: <p>Yes, as long as you follow the item’s licence, shown on its page. Most licences only ask you to credit the creator. Some do not allow commercial use or changes. Follow the licence link on the item for the exact terms.</p> },
      { id: 'cite', q: 'How do I cite an item or an archived page?', a: <><p>Every item page has a <strong>Cite and share</strong> box, and archived pages have a <strong>Cite</strong> button in the bar above the page. Pick APA, MLA, Chicago or IEEE and press <strong>Copy</strong>: the title keeps its italics when you paste into Word or Google Docs. OpenArchive remembers the style you chose.</p><p>For a reference manager, choose <strong>BibTeX</strong> (LaTeX) or <strong>RIS</strong> (Zotero, EndNote, Mendeley) and download the file. The Zotero browser connector also picks up items directly from the page. Archived pages are cited by their permanent address, which includes the exact date and time they were saved. Always check a generated citation against your course’s style guide.</p></> },
    ],
  },
  {
    id: 'upload',
    title: 'Uploading your work',
    items: [
      { id: 'what-upload', q: 'What can I upload?', a: <p>Your own work, or work that is already openly licensed or in the public domain. Accepted files are {fileTypes}, up to {formatBytes(MAX_UPLOAD_BYTES)} each. We check that the file really is what its name says.</p> },
      { id: 'licences', q: 'Which licences can I choose?', a: (
        <>
          <p>You pick one when you upload:</p>
          <ul className="licence-list">
            {LICENSES.map((l) => <li key={l.id}><a href={l.url} rel="noopener noreferrer" target="_blank">{l.name}</a>: {l.hint}</li>)}
          </ul>
        </>
      ) },
      { id: 'review', q: 'Why is my upload “waiting for review”?', a: <p>A moderator checks every upload before it appears in the library, usually within two days. You can follow its status under <Link href="/account/uploads">My uploads</Link>. If it is not accepted, the item page shows the moderator’s reason, and you can edit the details to send it for review again.</p> },
      { id: 'edit-delete', q: 'Can I change or delete an upload?', a: <p>Yes. Open the item and use <strong>Edit details</strong> or <strong>Delete</strong>. Deleting removes the file for good.</p> },
    ],
  },
  {
    id: 'archive',
    title: 'Archiving web pages',
    items: [
      { id: 'how-archive', q: 'How do I save a web page?', a: <p>Sign in, go to <Link href="/archive">Archive a page</Link> and paste the address. We load the page in a real browser and save it with its images and styles. It usually takes under a minute, and you can follow the progress on screen.</p> },
      { id: 'archive-limits', q: 'Is there a limit?', a: <p>Each account can archive {DAILY_QUOTA.user} pages a day. If someone saved the same address in the last few minutes, we show you that copy instead of making another.</p> },
      { id: 'archive-fail', q: 'Why could a page not be saved?', a: <p>The site may block archiving in its robots.txt, ask us not to keep copies, need a log-in, or not respond in time. We try three times before giving up. We never save private network addresses.</p> },
      { id: 'archive-scripts', q: 'Why does an archived page look slightly different?', a: <p>For your safety, archived pages are shown with their scripts switched off, so menus, videos and other interactive parts may not work. Text, images and layout are kept as they were.</p> },
      { id: 'link-doctor', q: 'How do I check the links in my bibliography?', a: <p>Paste it into <Link href="/link-doctor">Link Doctor</Link>. It checks every link, tells you which are broken or have moved, and links to the archived copy closest to the date you choose. Signed-in members can archive all working links that have no copy yet in one click.</p> },
      { id: 'verify', q: 'How can I tell a copy has not been changed?', a: <p>Each copy records a SHA-256 fingerprint of the page as it was saved, shown in the <strong>Cite</strong> panel. Quote it with your citation so readers can confirm they are looking at exactly the same copy.</p> },
    ],
  },
  {
    id: 'problems',
    title: 'Problems and privacy',
    items: [
      { id: 'report', q: 'Something here is wrong, harmful or infringes copyright', a: <p>Use the <strong>Report</strong> link on the item or on the archived page. You do not need an account, and you get a reference number to follow the report. We aim to handle every report within 48 hours. See <Link href="/copyright">Copyright &amp; takedowns</Link>.</p> },
      { id: 'site-owner', q: 'I own a website and do not want it archived', a: <p>Add a <code>Disallow</code> rule for <code>OpenArchiveBot</code> to your robots.txt, and <Link href="/contact">contact us</Link> to remove copies we already hold.</p> },
      { id: 'data', q: 'What do you know about me?', a: <p>Only what the site needs to work: your username, email address and what you upload or save. We use no third-party trackers. The <Link href="/privacy">Privacy notice</Link> has the details.</p> },
      { id: 'profile', q: 'How do I change my name or picture?', a: <p>Go to <Link href="/account/profile">Edit profile</Link>. Your display name, bio and picture appear on your public profile and next to your uploads. Your email address is never shown.</p> },
      { id: 'delete-account', q: 'How do I download my data or delete my account?', a: <p>Both are under <Link href="/account">My account</Link>. <strong>Download my data</strong> gives you a file with everything we keep about your account. <strong>Delete my account</strong> removes it at once, after you confirm with your password; you choose whether your published uploads are deleted or stay in the library without your name.</p> },
      { id: 'api', q: 'Is there an API?', a: <p>Yes. The free <Link href="/developers">developer API</Link> lets you search the library, read the web archive and check links from your own code, at up to 120 requests a minute. It is described by an OpenAPI file you can load into Postman or a client generator.</p> },
    ],
  },
];

/** Help and FAQ (FR-29). Each question has its own anchor so it can be linked to directly. */
export default function HelpPage() {
  return (
    <article className="info-article">
      <header className="info-head">
        <h1>Help &amp; FAQ</h1>
        <p className="lead">Answers to the questions people ask most. Can’t find yours? <Link href="/contact">Write to us</Link>.</p>
      </header>

      <nav className="info-toc" aria-label="Topics on this page">
        <ul className="chip-row">
          {GROUPS.map((g) => <li key={g.id}><a href={`#${g.id}`}>{g.title}</a></li>)}
        </ul>
      </nav>

      {GROUPS.map((g) => (
        <section key={g.id} aria-labelledby={g.id}>
          <h2 id={g.id}>{g.title}</h2>
          <div className="faq-list">
            {g.items.map((f) => (
              <details key={f.id} id={f.id} className="faq">
                <summary>{f.q}</summary>
                <div className="faq-answer">{f.a}</div>
              </details>
            ))}
          </div>
        </section>
      ))}
    </article>
  );
}
