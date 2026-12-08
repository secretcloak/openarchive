import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Account deleted', robots: { index: false } };

export default function AccountDeletedPage() {
  return (
    <div className="container narrow-page">
      <div className="empty account-gone" role="status">
        <h1>Your account has been deleted</h1>
        <p>We have emailed you a confirmation. Thank you for being part of OpenArchive.</p>
        <p>You can still search and read everything in the library without an account.</p>
        <Link className="btn" href="/">Back to the home page</Link>
      </div>
    </div>
  );
}
