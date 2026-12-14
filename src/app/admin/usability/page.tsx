import type { Metadata } from 'next';
import { formatDate } from '@/lib/library';
import { requireAdmin } from '@/lib/server/dal';
import { listStudyResults, type StudyRow } from '@/lib/server/study';
import { STUDY_TASKS, formatSeconds } from '@/lib/study';
import { SUS_TARGET } from '@/lib/sus';
import { deleteParticipantAction } from './actions';
import InviteForm from './InviteForm';

export const metadata: Metadata = { title: 'Usability test', robots: { index: false } };

const STATUS = { invited: 'Invite not used yet', active: 'Taking the test', finished: 'Finished' } as const;

function taskCell(r: StudyRow, n: number) {
  const t = r.tasks.find((x) => x.task === n);
  if (!t) return <span className="muted">–</span>;
  const mark = t.outcome === 'done' ? '✓' : '✗';
  const label = t.outcome === 'done' ? 'finished' : 'gave up';
  return (
    <span>
      <span aria-hidden="true">{mark}</span><span className="visually-hidden">{label}</span>{' '}
      {formatSeconds(t.seconds)}
      {t.ease && <> · ease {t.ease}</>}
      {t.confirmed === true && <> · <abbr title="The site confirmed the result">checked</abbr></>}
      {t.confirmed === false && <> · <abbr title="The site could not find the result">not found</abbr></>}
    </span>
  );
}

/** Results of the guided usability test (issue #10): invite links, task results and SUS scores. */
export default async function UsabilityAdminPage() {
  await requireAdmin();
  const rows = await listStudyResults();
  const scored = rows.filter((r) => r.susScore !== null);
  const average = scored.length ? scored.reduce((a, r) => a + (r.susScore ?? 0), 0) / scored.length : null;
  const perTask = STUDY_TASKS.map((def, i) => {
    const results = rows.flatMap((r) => r.tasks.filter((t) => t.task === i + 1));
    const done = results.filter((t) => t.outcome === 'done');
    const eases = results.map((t) => t.ease).filter((e): e is number => !!e);
    return {
      title: def.title,
      tried: results.length,
      done: done.length,
      confirmed: results.filter((t) => t.confirmed === true).length,
      time: done.length ? Math.round(done.reduce((a, t) => a + t.seconds, 0) / done.length) : null,
      ease: eases.length ? eases.reduce((a, b) => a + b, 0) / eases.length : null,
    };
  });
  const comments = rows.filter((r) => r.liked || r.confusing);

  return (
    <div className="container">
      <header className="page-head">
        <h1>Usability test</h1>
        <p>
          Send each participant their own invite link. They do six tasks with a bar at the bottom of the screen, then answer the ten SUS
          statements. No names or emails are stored. The method is in docs/USABILITY.md.
        </p>
      </header>

      <InviteForm />

      <ul className="stat-tiles">
        <li className="side-card"><strong>{scored.length}</strong><span>finished, with a SUS score</span></li>
        <li className="side-card"><strong>{average === null ? '–' : average.toFixed(1)}</strong><span>average SUS score (target {SUS_TARGET})</span></li>
        <li className="side-card">
          <strong>{average === null ? '–' : average >= SUS_TARGET ? 'Met' : 'Not met'}</strong>
          <span>{scored.length < 5 ? `target, with ${scored.length} of 5 people so far` : 'target'}</span>
        </li>
      </ul>

      {scored.length > 0 && <p><a className="btn btn-secondary" href="/admin/usability/sus-results.csv" download>Download SUS answers (CSV)</a></p>}

      <section className="section" aria-labelledby="tasks-heading">
        <h2 id="tasks-heading">Tasks</h2>
        <div className="table-wrap">
          <table className="study-table">
            <thead>
              <tr><th scope="col">Task</th><th scope="col">Finished</th><th scope="col">Checked by the site</th><th scope="col">Average time (finished)</th><th scope="col">Average ease (1–5)</th></tr>
            </thead>
            <tbody>
              {perTask.map((t, i) => (
                <tr key={t.title}>
                  <th scope="row">{i + 1}. {t.title}</th>
                  <td>{t.done} of {t.tried}</td>
                  <td>{t.confirmed}</td>
                  <td>{t.time === null ? '–' : formatSeconds(t.time)}</td>
                  <td>{t.ease === null ? '–' : t.ease.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section" aria-labelledby="people-heading">
        <h2 id="people-heading">Participants</h2>
        {rows.length === 0 ? <p className="muted">No invite links yet.</p> : (
          <div className="table-wrap">
            <table className="study-table">
              <thead>
                <tr>
                  <th scope="col">Who</th><th scope="col">Status</th><th scope="col">Device</th>
                  {STUDY_TASKS.map((_, i) => <th key={i} scope="col">Task {i + 1}</th>)}
                  <th scope="col">SUS</th><th scope="col"><span className="visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">{r.label}</th>
                    <td>{STATUS[r.status]}{r.finishedAt && <><br /><span className="muted small">{formatDate(r.finishedAt)}</span></>}</td>
                    <td>{r.device ?? '–'}</td>
                    {STUDY_TASKS.map((_, i) => <td key={i}>{taskCell(r, i + 1)}</td>)}
                    <td>{r.susScore === null ? '–' : r.susScore.toFixed(1)}</td>
                    <td>
                      <form action={deleteParticipantAction.bind(null, r.id)}>
                        <button type="submit" className="btn btn-sm btn-secondary">Delete<span className="visually-hidden"> {r.label}</span></button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {comments.length > 0 && (
        <section className="section" aria-labelledby="comments-heading">
          <h2 id="comments-heading">What people said</h2>
          <div className="table-wrap">
            <table className="study-table">
              <thead><tr><th scope="col">Who</th><th scope="col">Most confusing moment</th><th scope="col">What they liked</th></tr></thead>
              <tbody>
                {comments.map((r) => (
                  <tr key={r.id}><th scope="row">{r.label}</th><td className="wrap">{r.confusing ?? '–'}</td><td className="wrap">{r.liked ?? '–'}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
