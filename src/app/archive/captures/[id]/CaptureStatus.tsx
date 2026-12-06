'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from '@/components/Icon';
import type { CaptureView } from '@/lib/server/capture-view';

const LABELS: Record<CaptureView['status'], { title: string; text: string }> = {
  queued: { title: 'Waiting in line', text: 'Your page is in the queue and will start in a moment.' },
  processing: { title: 'Taking a copy…', text: 'A browser is loading the page and saving its text, styles and images.' },
  done: { title: 'Saved', text: 'The copy is ready and has a permanent link.' },
  failed: { title: 'Could not save this page', text: '' },
};

/** Live job status over Server-Sent Events, with a plain refresh link as the fallback (FR-18). */
export default function CaptureStatus({ initial }: { initial: CaptureView }) {
  const [view, setView] = useState(initial);
  const router = useRouter();
  const finished = view.status === 'done' || view.status === 'failed';

  useEffect(() => {
    if (finished) return;
    const es = new EventSource(`/api/v1/captures/${initial.id}/events`);
    es.addEventListener('status', (e) => {
      const next = JSON.parse((e as MessageEvent).data) as CaptureView;
      setView(next);
      if (next.status === 'done' || next.status === 'failed') es.close();
    });
    return () => es.close();
  }, [initial.id, finished]);

  useEffect(() => {
    if (view.status === 'done' && view.snapshot) {
      const t = setTimeout(() => router.push(view.snapshot!.replay_url), 1500);
      return () => clearTimeout(t);
    }
  }, [view, router]);

  const label = LABELS[view.status];
  const steps: CaptureView['status'][] = ['queued', 'processing', 'done'];
  const reached = view.status === 'failed' ? -1 : steps.indexOf(view.status);
  return (
    <div className={`capture-status status-${view.status}`}>
      <ol className="steps" aria-label="Progress">
        {['Queued', 'Capturing', 'Saved'].map((s, i) => (
          <li key={s} className={i < reached || view.status === 'done' ? 'done' : undefined} aria-current={i === reached && view.status !== 'done' ? 'step' : undefined}>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      <div className="side-card" role="status" aria-live="polite">
        <div className="capture-status-head">
          {!finished ? <span className="spinner" aria-hidden="true" /> : <Icon name={view.status === 'done' ? 'check' : 'alert'} />}
          <h2>{label.title}</h2>
        </div>
        <p>{view.status === 'failed' ? view.error : label.text}</p>
        {view.status === 'queued' && view.error && view.attempts > 0 && (
          <p className="muted">The last try failed ({view.error}). We will try again shortly.</p>
        )}
        <div className="account-links">
          {view.status === 'done' && view.snapshot && <Link className="btn" href={view.snapshot.replay_url}>View the saved copy</Link>}
          {view.status === 'failed' && <Link className="btn" href={`/archive?url=${encodeURIComponent(view.url)}`}>Try again</Link>}
          {!finished && <noscript><a className="btn btn-secondary" href={`/archive/captures/${view.id}`}>Refresh</a></noscript>}
          <Link className="btn btn-secondary" href={`/web?url=${encodeURIComponent(view.url)}`}>All copies of this page</Link>
        </div>
      </div>
    </div>
  );
}
