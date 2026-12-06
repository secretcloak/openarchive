import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/lib/library';
import { requireAdmin } from '@/lib/server/dal';
import { listContactMessages, TOPIC_LABELS } from '@/lib/server/contact';
import MessageActions from './MessageActions';

export const metadata: Metadata = { title: 'Messages', robots: { index: false } };

/** Contact-form inbox (FR-29): new messages oldest first; reply by email, then mark handled. */
export default async function MessagesPage({ searchParams }: PageProps<'/admin/messages'>) {
  await requireAdmin();
  const view = (await searchParams).view === 'handled' ? 'handled' : 'new';
  const rows = await listContactMessages(view);
  return (
    <div className="container">
      <header className="page-head">
        <h1>Messages</h1>
        <p>
          {view === 'new'
            ? rows.length === 0 ? 'No new messages.' : `${rows.length} new, oldest first. Reply by email, then mark each one as handled.`
            : 'Recently handled messages.'}
          {' '}
          {view === 'new' ? <Link href="/admin/messages?view=handled">Show handled messages</Link> : <Link href="/admin/messages">Show new messages</Link>}
        </p>
      </header>
      {rows.length > 0 && (
        <ul className="review-list">
          {rows.map(({ message: m, handledByName }) => {
            const reply = `mailto:${m.email}?subject=${encodeURIComponent(`Re: your message to OpenArchive (${TOPIC_LABELS[m.topic]})`)}`;
            return (
              <li key={m.id} className="side-card review-card report-card">
                <div>
                  <p className="report-meta">
                    <span className="badge badge-neutral">{TOPIC_LABELS[m.topic]}</span>
                    <time dateTime={m.createdAt.toISOString()}>{formatDate(m.createdAt)}</time>
                    {m.userId && <span>Signed-in member</span>}
                  </p>
                  <h2>{m.name} <span className="muted small">&lt;{m.email}&gt;</span></h2>
                  <blockquote>{m.message}</blockquote>
                  {m.status === 'handled' && (
                    <p className="report-meta">Handled {handledByName && <>by {handledByName}</>} {m.handledAt && <>on {formatDate(m.handledAt)}</>}</p>
                  )}
                </div>
                {m.status === 'new' && <MessageActions id={m.id} replyHref={reply} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
