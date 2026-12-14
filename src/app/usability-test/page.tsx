import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentStudy, inviteIsValid } from '@/lib/server/study';
import { STUDY_TASK_COUNT } from '@/lib/study';
import StartForm from './StartForm';

export const metadata: Metadata = { title: 'Help us test OpenArchive', robots: { index: false, follow: false } };

/** Welcome page of the guided usability test (issue #10). Opened from an invite link. */
export default async function UsabilityTestPage({ searchParams }: PageProps<'/usability-test'>) {
  const running = await currentStudy();
  if (running) redirect(running.currentTask > STUDY_TASK_COUNT ? '/usability-test/questions' : '/');
  const { invite } = await searchParams;
  const valid = await inviteIsValid(invite);

  return (
    <div className="container narrow-page study-page">
      <header className="page-head">
        <h1>Help us test OpenArchive</h1>
        <p className="study-lede">Thank you for helping. It takes about 15 to 20 minutes.</p>
      </header>
      {!valid ? (
        <div className="empty">
          <h2>This link doesn&apos;t work</h2>
          <p>Each invite link works once. It may have been used already or it may have expired. Ask the person who sent it for a new one.</p>
          <p><Link href="/">Go to the home page</Link></p>
        </div>
      ) : (
        <>
          <h2>How it works</h2>
          <ol>
            <li>A bar at the bottom of the screen shows you {STUDY_TASK_COUNT} short tasks, one at a time.</li>
            <li>Do each task on the website as you normally would. When you have finished, press <strong>I&apos;ve done it</strong>. If you are stuck, press <strong>I&apos;d give up here</strong>. Giving up is useful to us too.</li>
            <li>After each task, say how easy or hard it was.</li>
            <li>At the end there are ten quick statements to agree or disagree with, and two optional questions.</li>
          </ol>
          <h2>Good to know</h2>
          <ul>
            <li><strong>We are testing the website, not you.</strong> There are no wrong answers. If something is confusing, that is exactly what we want to find out.</li>
            <li>The site times each task, notes whether you finished it, and checks a few results itself (for example, whether the list in the last task exists). It does not record your screen, your name or your email.</li>
            <li>For the last task you get a test account. It is deleted, with everything saved in it, when you finish.</li>
            <li>Use a private or incognito window if you can, and keep this one browser for the whole test.</li>
            <li>You can stop at any time with <strong>Stop the test</strong> in the bar.</li>
          </ul>
          <StartForm invite={String(invite)} />
        </>
      )}
    </div>
  );
}
