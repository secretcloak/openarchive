import type { Metadata } from 'next';
import Link from 'next/link';
import PolicyHead from '../PolicyHead';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What personal data OpenArchive keeps, why, for how long, and your rights. No ads and no third-party trackers.',
  alternates: { canonical: '/privacy' },
};

const DATA = [
  { what: 'Account: username, email address, password', why: 'To let you log in and to email you about your account', kept: 'Until you delete your account. Passwords are stored only as an Argon2id hash, never as text.' },
  { what: 'Profile: display name, bio and picture, if you add them', why: 'To show who shared an item. Your profile page and published uploads are public.', kept: 'Until you change them or delete your account. Location and camera details are removed from pictures.' },
  { what: 'Session cookie', why: 'To keep you logged in', kept: 'Up to 14 days, or until you log out' },
  { what: 'Two-step log-in cookie, if you use two-step login', why: 'To remember that your password was right while you enter your code', kept: '10 minutes, or until you finish logging in' },
  { what: 'Reading preferences cookie, if you change them', why: 'To show the colours, text size and typeface you chose', kept: '1 year, or until you choose Back to standard. It holds only your choices.' },
  { what: 'Your uploads, collections, favourites and archive requests', why: 'To provide the service you asked for', kept: 'Until you delete them or your account' },
  { what: 'Reports and contact messages, with the name and email you give', why: 'To handle them and reply to you', kept: '2 years, then deleted automatically' },
  { what: 'Network part of your IP address (for example 203.0.113.0/24)', why: 'To spot abuse of the report and contact forms', kept: 'With the report or message' },
  { what: 'Short-lived counters that may include your full IP address', why: 'To limit log-in attempts, sign-ups and API use', kept: 'Deleted automatically once the time window ends, within a day' },
  { what: 'Server logs (no full IP addresses)', why: 'To keep the site secure and fix errors', kept: 'Rotated automatically, no longer than 30 days' },
  { what: 'Daily totals of views, downloads and searches', why: 'To show popular items and plan capacity', kept: 'Indefinitely. They are counts only and contain nothing about who you are.' },
];

/** Privacy notice (FR-29, NFR-16). Describes what the code actually stores. */
export default function PrivacyPage() {
  return (
    <article className="info-article policy">
      <PolicyHead
        title="Privacy"
        summary="We collect as little as we can, use it only to run OpenArchive, never sell it, and never show you adverts. There are no third-party trackers, analytics or social-media widgets on this site."
      />

      <section aria-labelledby="p1">
        <h2 id="p1">Who we are</h2>
        <p>
          OpenArchive is run by the Folk Valley team (Luqman Shahzad and Ahmed Ali). We decide how your data is used. You can reach us
          through the <Link href="/contact">Contact page</Link>.
        </p>
      </section>

      <section aria-labelledby="p2">
        <h2 id="p2">What we keep, why and for how long</h2>
        <div className="table-wrap">
          <table className="policy-table">
            <caption className="visually-hidden">Personal data kept by OpenArchive</caption>
            <thead>
              <tr><th scope="col">What</th><th scope="col">Why</th><th scope="col">How long</th></tr>
            </thead>
            <tbody>
              {DATA.map((d) => (
                <tr key={d.what}><th scope="row">{d.what}</th><td data-label="Why">{d.why}</td><td data-label="How long">{d.kept}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          The legal basis is the contract between us (providing the service you signed up for) and our legitimate interest in keeping
          the site safe. We do not use your data for profiling or automated decisions.
        </p>
      </section>

      <section aria-labelledby="p3">
        <h2 id="p3">Cookies</h2>
        <p>
          We only use cookies that make the site work. The session cookie keeps you signed in after you log in. If you use two-step
          login, a second cookie remembers for up to 10 minutes that your password was right. Both are marked HttpOnly and Secure, so
          scripts cannot read them and they only travel over HTTPS. If you change your <Link href="/reading">reading preferences</Link>,
          a third cookie stores those choices and nothing else.
        </p>
        <p>
          If your browser supports it, OpenArchive also keeps a copy of its offline page and its stylesheets and scripts on your device,
          so pages open faster and you see a helpful page when you lose your connection. No pages you visit and nothing about you is
          stored. There are no advertising, analytics or tracking cookies, so there is no cookie banner to click through.
        </p>
      </section>

      <section aria-labelledby="p4">
        <h2 id="p4">What other people can see</h2>
        <ul>
          <li>Your username appears on items you upload, public collections you make and pages you archive.</li>
          <li>Your email address is never shown publicly.</li>
          <li>Private collections and favourites are visible only to you. Link-only collections are visible to anyone with the link.</li>
          <li>People who report content never see each other’s details, and uploaders never see who reported their work.</li>
        </ul>
      </section>

      <section aria-labelledby="p5">
        <h2 id="p5">Who we share it with</h2>
        <p>
          Nobody, except the services that host the site and deliver our emails, which act only on our instructions, or where the law
          requires it. We never sell personal data.
        </p>
      </section>

      <section aria-labelledby="p6">
        <h2 id="p6">Your rights</h2>
        <p>
          You can see and correct your profile under <Link href="/account/profile">Edit profile</Link>, download a copy of
          everything we keep about your account from <Link href="/account">My account</Link>, and delete your account yourself
          at any time, which takes effect at once. For anything else, such as data about you from before you had an account,
          write to us through the <Link href="/contact">Contact page</Link>; we reply within 30 days. If you are unhappy with how
          we handle your data, you can also complain to your data-protection authority.
        </p>
      </section>

      <section aria-labelledby="p7">
        <h2 id="p7">Security</h2>
        <p>
          The site only works over HTTPS. Passwords are hashed with Argon2id, log-ins are rate-limited, administrators’ actions are
          recorded in an audit log, and archived pages are shown in an isolated, script-free frame so they cannot reach your account.
        </p>
      </section>
    </article>
  );
}
