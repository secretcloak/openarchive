import type { Metadata } from 'next';
import Link from 'next/link';
import BrandMark from '@/components/BrandMark';

export const metadata: Metadata = { title: 'You are offline', robots: { index: false } };
// The service worker fetches this page without cookies and keeps that copy, so the copy
// never holds a visitor's details, and its scripts match the nonce in its own CSP header.

export default function OfflinePage() {
  return (
    <div className="container offline-page">
      <BrandMark />
      <h1>You are offline</h1>
      <p>OpenArchive needs a connection to open this page. Check your Wi-Fi or mobile data, then try again.</p>
      <p><Link className="btn" href="/">Try again</Link></p>
    </div>
  );
}
