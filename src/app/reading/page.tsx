import type { Metadata } from 'next';
import { readingPrefs } from '@/lib/server/reading';
import InstallApp from '@/components/InstallApp';
import ReadingForm from './ReadingForm';

export const metadata: Metadata = {
  title: 'Reading preferences',
  description: 'Choose dark or light colours, a larger text size, a dyslexia-friendly typeface and wider spacing, or install OpenArchive as an app.',
  alternates: { canonical: '/reading' },
};

/** Reading preferences and install-as-app (FR-31). Open to everyone, no account needed. */
export default async function ReadingPage() {
  const prefs = await readingPrefs();
  return (
    <div className="container">
      <header className="page-head">
        <h1>Reading preferences</h1>
        <p>Make OpenArchive comfortable to read. Your choices are saved on this device and apply to every page, with or without an account.</p>
      </header>
      <div className="reading-layout">
        <ReadingForm prefs={prefs} />
        <aside aria-label="Preview and app">
          <section className="reading-preview" aria-labelledby="preview-heading">
            <h2 id="preview-heading">Preview</h2>
            <p>
              Once upon a midnight dreary, while I pondered, weak and weary, over many a quaint and curious volume of forgotten lore.
            </p>
            <p className="muted">Changes show here and across the site as soon as you pick them.</p>
          </section>
          <InstallApp />
        </aside>
      </div>
    </div>
  );
}
