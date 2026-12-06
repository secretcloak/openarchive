import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/server/dal';
import { captureView } from '@/lib/server/capture-view';
import CaptureStatus from './CaptureStatus';

export const metadata: Metadata = { title: 'Archiving…', robots: { index: false } };

export default async function CapturePage({ params }: PageProps<'/archive/captures/[id]'>) {
  const user = await requireUser();
  const view = await captureView(Number((await params).id), user);
  if (!view) notFound();
  return (
    <div className="container narrow-page">
      <header className="page-head">
        <h1>Archiving a page</h1>
        <p className="capture-url">{view.url}</p>
      </header>
      <CaptureStatus initial={view} />
    </div>
  );
}
