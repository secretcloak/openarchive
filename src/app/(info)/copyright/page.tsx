import type { Metadata } from 'next';
import Link from 'next/link';
import { BOT_NAME } from '@/lib/server/robots';
import { RESPONSE_TARGET_HOURS } from '@/lib/server/reports';
import PolicyHead from '../PolicyHead';

export const metadata: Metadata = {
  title: 'Copyright & takedowns',
  description: 'How OpenArchive handles copyright: open licences, how to report an infringement, how takedowns work and how to object.',
  alternates: { canonical: '/copyright' },
};

const STEPS = [
  { title: 'Find the item or archived page', text: 'Open the page that shows your work. Every item and every archived copy has a Report link.' },
  { title: 'Choose “Copyright” and fill in the form', text: 'Describe your work and where the original is published, give your name and email, and confirm the good-faith statement. No account needed.' },
  { title: 'Get a reference number', text: 'You see it straight away and we email it to you. Use it to check progress on the report status page.' },
  { title: `We decide within ${RESPONSE_TARGET_HOURS} hours`, text: 'A moderator reviews the report. If it is valid, the content is taken down at once and every open report about it is closed. We email you either way.' },
];

/** Copyright and takedown policy (FR-29), matching the report flow in FR-16 and FR-17. */
export default function CopyrightPage() {
  return (
    <article className="info-article policy">
      <PolicyHead
        title="Copyright & takedowns"
        summary="OpenArchive only publishes work that may be shared openly. If something here uses your work without permission, tell us and we will act quickly."
      />

      <section aria-labelledby="c1">
        <h2 id="c1">What may be shared here</h2>
        <p>
          The library only accepts work that is in the public domain or shared under an open licence such as Creative Commons. Uploaders
          confirm this for every file, and a moderator checks each upload before it is published. Each item shows its licence, which
          tells you how you may reuse it.
        </p>
        <p>
          The web archive keeps dated copies of public web pages for research, reference and citation. Copies are shown with scripts
          switched off and a banner that makes clear they are archived copies, with a link to the live page.
        </p>
      </section>

      <section aria-labelledby="c2">
        <h2 id="c2">Report an infringement</h2>
        <ol className="steps-list">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="steps-num" aria-hidden="true">{i + 1}</span>
              <div><h3>{s.title}</h3><p>{s.text}</p></div>
            </li>
          ))}
        </ol>
        <p>
          Already reported something? <Link href="/report/status">Check a report’s status</Link> with your reference number.
          If you cannot use the form, write to us through the <Link href="/contact">Contact page</Link> with the same details.
        </p>
      </section>

      <section aria-labelledby="c3">
        <h2 id="c3">What a valid notice includes</h2>
        <ul>
          <li>The name of the rights holder, or of the person acting for them, and an email address we can reply to.</li>
          <li>What the original work is and where it is published.</li>
          <li>Which item or archived copy you are reporting. The Report link fills this in for you.</li>
          <li>A statement that you believe in good faith the use is not allowed, and that the information is accurate.</li>
        </ul>
        <p className="muted">False or misleading reports can harm other people. We may ignore reports that are clearly made in bad faith.</p>
      </section>

      <section aria-labelledby="c4">
        <h2 id="c4">If your upload was taken down</h2>
        <p>
          We email you with the reason, and the item page tells you it was taken down. If you think it was a mistake, for example because
          you hold the rights or the work is in the public domain, reply through the <Link href="/contact">Contact page</Link> with
          your evidence. A different moderator will look at it again. Accounts that repeatedly upload infringing work are suspended.
        </p>
      </section>

      <section aria-labelledby="c5">
        <h2 id="c5">For website owners</h2>
        <p>
          Our archiving robot is called <code>{BOT_NAME}</code> and respects robots.txt. To stop new copies of your site, add:
        </p>
        <pre className="code-block"><code>{`User-agent: ${BOT_NAME}\nDisallow: /`}</code></pre>
        <p>
          To remove copies we already hold, use the Report link on an archived page, or <Link href="/contact">contact us</Link> from an
          address at your domain. We then exclude the whole site from future captures as well.
        </p>
      </section>
    </article>
  );
}
