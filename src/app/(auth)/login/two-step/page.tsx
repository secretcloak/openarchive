import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { safeNext } from '@/lib/access';
import { getCurrentUser } from '@/lib/server/dal';
import { readChallengeCookie } from '@/lib/server/session';
import { challengeUser } from '@/lib/server/two-step';
import TwoStepForm from './TwoStepForm';

export const metadata: Metadata = { title: 'Enter your code', robots: { index: false } };

/** Second step of logging in for accounts with two-step login (FR-05). */
export default async function TwoStepPage({ searchParams }: PageProps<'/login/two-step'>) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (await getCurrentUser()) redirect(next);
  const ticket = await challengeUser(await readChallengeCookie());
  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="form-card">
          <h1>Enter your code</h1>
          {ticket ? (
            <>
              <p className="lead">Open your authenticator app and enter the 6-digit code for OpenArchive.</p>
              <TwoStepForm next={next} />
            </>
          ) : (
            <>
              <p className="lead">This step has expired. For your safety it only lasts 10 minutes.</p>
              <Link className="btn btn-block" href={`/login?next=${encodeURIComponent(next)}`}>Log in again</Link>
            </>
          )}
        </div>
        <p className="form-foot">Lost your phone and your recovery codes? <Link href="/contact">Contact us</Link> from your account’s email address.</p>
      </div>
    </div>
  );
}
