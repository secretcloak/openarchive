import type { Metadata } from 'next';
import Link from 'next/link';
import { MAX_UPLOAD_BYTES, formatBytes } from '@/lib/library';
import PolicyHead from '../PolicyHead';

export const metadata: Metadata = {
  title: 'Terms of use',
  description: 'The rules for using OpenArchive: what you may upload and archive, how others may reuse it, and what we may remove.',
  alternates: { canonical: '/terms' },
};

/** Terms of use (FR-29). Plain language; numbered so a section can be quoted in a reply. */
export default function TermsPage() {
  return (
    <article className="info-article policy">
      <PolicyHead
        title="Terms of use"
        summary="The short version: use OpenArchive freely, share only what you have the right to share, follow each item’s licence, and don’t misuse the service."
      />

      <section aria-labelledby="t1">
        <h2 id="t1">1. About these terms</h2>
        <p>
          These terms apply to everyone who visits or uses OpenArchive, with or without an account. By using the site you accept them.
          OpenArchive is run by the Folk Valley team as a Web Engineering course project. If we change these terms we update the date
          above, and for significant changes we tell account holders by email.
        </p>
      </section>

      <section aria-labelledby="t2">
        <h2 id="t2">2. Your account</h2>
        <ul>
          <li>You must give a working email address and keep your password to yourself. You are responsible for what happens under your account.</li>
          <li>One person, one account. Accounts may not be shared or sold.</li>
          <li>Tell us straight away through <Link href="/contact">Contact</Link> if you think someone else has used your account.</li>
          <li>We may suspend an account that breaks these terms. We tell you why by email, and you can reply to ask us to look again.</li>
        </ul>
      </section>

      <section aria-labelledby="t3">
        <h2 id="t3">3. What you upload</h2>
        <p>When you upload something, you confirm that:</p>
        <ul>
          <li>you made it, or it is in the public domain, or it is already shared under the open licence you choose;</li>
          <li>the title, creator, date and licence you give are accurate;</li>
          <li>it does not break the law or anyone else’s rights, including copyright, privacy and data protection;</li>
          <li>it is not malware and is no larger than {formatBytes(MAX_UPLOAD_BYTES)}.</li>
        </ul>
        <p>
          You keep any copyright you hold. You give everyone the rights in the licence you choose, and you give OpenArchive permission to
          store, copy, convert and show the file so the service can work. Every upload is reviewed before it is published, and we may
          decline anything without giving a detailed reason.
        </p>
      </section>

      <section aria-labelledby="t4">
        <h2 id="t4">4. Archiving web pages</h2>
        <ul>
          <li>Only archive pages that anyone can see without logging in.</li>
          <li>We respect robots.txt and the requests of site owners, so some pages cannot be saved.</li>
          <li>An archived copy records how a page looked at one moment, for research, reference and citation. It does not mean OpenArchive or the site owner endorses it.</li>
          <li>Copies are shown with scripts switched off, so they may not look or behave exactly like the live page.</li>
        </ul>
      </section>

      <section aria-labelledby="t5">
        <h2 id="t5">5. Reusing what you find</h2>
        <p>
          Each item shows its licence. Follow that licence when you reuse the item, and credit the creator where it asks you to. Archived
          web pages belong to their original publishers: quoting and citing them is fine, but republishing them may need the owner’s
          permission.
        </p>
      </section>

      <section aria-labelledby="t6">
        <h2 id="t6">6. Things you must not do</h2>
        <ul>
          <li>Upload or archive anything illegal, hateful, harassing, sexually exploitative, or that reveals someone’s private information.</li>
          <li>Try to break, overload or get around the security of the site, or scrape it faster than the <Link href="/api/v1" prefetch={false}>API</Link> limits allow.</li>
          <li>Use the archive to attack, track or spam other sites.</li>
          <li>Pretend to be someone else, or make false reports.</li>
        </ul>
      </section>

      <section aria-labelledby="t7">
        <h2 id="t7">7. Removing content</h2>
        <p>
          We remove items and archived copies that break these terms or the law, usually after a report. How that works is explained on
          the <Link href="/copyright">Copyright &amp; takedowns</Link> page. If we remove your upload, we email you with the reason.
        </p>
      </section>

      <section aria-labelledby="t8">
        <h2 id="t8">8. No guarantee</h2>
        <p>
          We work hard to keep OpenArchive available and its copies safe, but we provide it as it is, free of charge, without a promise that
          it will always be available or error-free. Keep your own copies of anything important. As far as the law allows, we are not
          responsible for losses caused by using or being unable to use the site.
        </p>
      </section>

      <section aria-labelledby="t9">
        <h2 id="t9">9. Questions</h2>
        <p>Write to us through the <Link href="/contact">Contact page</Link>.</p>
      </section>
    </article>
  );
}
