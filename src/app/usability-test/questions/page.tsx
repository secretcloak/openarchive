import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { currentStudy } from '@/lib/server/study';
import { STUDY_TASK_COUNT } from '@/lib/study';
import QuestionsForm from './QuestionsForm';

export const metadata: Metadata = { title: 'Last step: your opinion', robots: { index: false, follow: false } };

/** The System Usability Scale questionnaire, after the six tasks. */
export default async function QuestionsPage() {
  const s = await currentStudy();
  if (!s) redirect('/usability-test');
  if (s.currentTask <= STUDY_TASK_COUNT) redirect('/');
  return (
    <div className="container narrow-page study-page">
      <header className="page-head">
        <h1>Last step: your opinion</h1>
        <p className="study-lede">Answer quickly, with your first impression. If you are not sure, choose the middle.</p>
      </header>
      <QuestionsForm />
    </div>
  );
}
