import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Thank you', robots: { index: false, follow: false } };

export default async function ThanksPage({ searchParams }: PageProps<'/usability-test/thanks'>) {
  const left = (await searchParams).left === '1';
  return (
    <div className="container narrow-page study-page">
      <div className="empty">
        <h1>Thank you</h1>
        <p>
          {left
            ? 'The test has stopped. What you did so far is saved and still helps us.'
            : 'Your answers are saved. They will help us make OpenArchive easier to use.'}
        </p>
        <p>The test account has been deleted. You can close this window, or keep exploring the site.</p>
        <p><Link href="/" className="btn">Go to the home page</Link></p>
      </div>
    </div>
  );
}
