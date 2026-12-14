import type { Metadata, Viewport } from 'next';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import KeyboardShortcuts from '@/components/KeyboardShortcuts';
import ServiceWorker from '@/components/ServiceWorker';
import StudyBar from '@/components/StudyBar';
import { THEME_COLORS, htmlAttributes } from '@/lib/reading';
import { readingPrefs } from '@/lib/server/reading';
import '@fontsource/atkinson-hyperlegible-next/400.css';
import '@fontsource/atkinson-hyperlegible-next/700.css';
import '@fontsource/opendyslexic/400.css';
import '@fontsource/opendyslexic/700.css';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? 'http://localhost:3000'),
  title: { default: 'OpenArchive · Free digital library and web archive', template: '%s · OpenArchive' },
  description:
    'OpenArchive is a free digital library and web archive. Find, cite and share openly licensed books, audio, video, images and software, and keep dated copies of web pages.',
  applicationName: 'OpenArchive',
  openGraph: { siteName: 'OpenArchive', type: 'website', locale: 'en_GB' },
  twitter: { card: 'summary_large_image' },
};

/** Browser bar colour follows the reader's chosen theme (FR-31). */
export async function generateViewport(): Promise<Viewport> {
  const { theme } = await readingPrefs();
  if (theme !== 'system') return { themeColor: THEME_COLORS[theme] };
  return {
    themeColor: [
      { media: '(prefers-color-scheme: light)', color: THEME_COLORS.light },
      { media: '(prefers-color-scheme: dark)', color: THEME_COLORS.dark },
    ],
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Applied on the server, so the chosen look is there from the first paint
  const prefs = await readingPrefs();
  return (
    <html lang="en" {...htmlAttributes(prefs)}>
      <body>
        <a className="skip-link" href="#main">Skip to content</a>
        <Header />
        <main id="main" tabIndex={-1}>{children}</main>
        <Footer />
        <StudyBar />
        <ServiceWorker />
        <KeyboardShortcuts />
      </body>
    </html>
  );
}
