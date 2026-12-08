import type { Metadata } from 'next';
import Link from 'next/link';
import Notice from '@/components/Notice';
import { formatDate } from '@/lib/library';
import { requireUser } from '@/lib/server/dal';
import { pendingSetup, twoStepStatus } from '@/lib/server/two-step';
import { cancelSetupAction, startSetupAction } from './actions';
import CopyField from '@/components/CopyField';
import { ConfirmSetupForm, DisableForm, RegenerateForm } from './SecurityForms';

export const metadata: Metadata = { title: 'Security', robots: { index: false } };

/** Two-step login settings (FR-05). */
export default async function SecurityPage({ searchParams }: PageProps<'/account/security'>) {
  const user = await requireUser();
  const [status, setup, sp] = await Promise.all([twoStepStatus(user.id), pendingSetup(user), searchParams]);
  const recoveryLeft = typeof sp.recovery === 'string' ? Number(sp.recovery) : null;
  const continueTo = status.required ? '/admin' : '/account';

  return (
    <div className="container narrow-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol><li><Link href="/account">My account</Link></li><li aria-current="page">Security</li></ol>
      </nav>
      <header className="page-head">
        <h1>Security</h1>
        <p>Two-step login asks for a code from your phone after your password, so a stolen password alone cannot open your account.</p>
      </header>

      {user.needsTwoStep && (
        <Notice kind="warning">
          <p><strong>Administrator tools need two-step login.</strong> Set it up below. Until then your account works like a member’s.</p>
        </Notice>
      )}
      {recoveryLeft !== null && Number.isFinite(recoveryLeft) && (
        <Notice kind={recoveryLeft <= 3 ? 'warning' : 'info'}>
          <p>You logged in with a recovery code, so it no longer works. You have {recoveryLeft} left. If you are running low, make new ones below.</p>
        </Notice>
      )}

      <section className="form-card security-card" aria-labelledby="two-step-title">
        <div className="security-head">
          <h2 id="two-step-title">Two-step login</h2>
          <span className={`badge ${status.enabled ? 'badge-approved' : 'badge-neutral'}`}>{status.enabled ? 'On' : 'Off'}</span>
        </div>

        {status.enabled ? (
          <>
            <p>On since {formatDate(status.enabledAt)}. You have <strong>{status.recoveryCodesLeft}</strong> unused recovery code{status.recoveryCodesLeft === 1 ? '' : 's'}.</p>
            <details className="security-more">
              <summary>Make new recovery codes</summary>
              <RegenerateForm username={user.username} />
            </details>
            {status.required ? (
              <p className="muted small">Administrators must keep two-step login on. If you change phones, ask another administrator to reset it, then set it up again.</p>
            ) : (
              <details className="security-more">
                <summary>Turn off two-step login</summary>
                <DisableForm />
              </details>
            )}
          </>
        ) : setup ? (
          <ol className="setup-steps">
            <li>
              <h3>Add OpenArchive to your authenticator app</h3>
              <p>Use any app that makes 6-digit codes, such as Google Authenticator, Microsoft Authenticator, 1Password, Bitwarden or Aegis. Scan this QR code with it:</p>
              <div className="qr" role="img" aria-label="QR code for setting up two-step login. If you cannot scan it, type the key below into your app." dangerouslySetInnerHTML={{ __html: setup.qrSvg }} />
              <p className="muted small">Can’t scan it? Choose “enter a setup key” in your app and type this key. It is time-based.</p>
              <CopyField label="Setup key" value={setup.groupedSecret} />
            </li>
            <li>
              <h3>Check that it works</h3>
              <ConfirmSetupForm username={user.username} continueTo={continueTo} />
            </li>
            <li className="setup-cancel">
              <form action={cancelSetupAction}><button type="submit" className="link-button">Cancel set-up</button></form>
            </li>
          </ol>
        ) : (
          <>
            <p>
              {status.required
                ? 'As an administrator you need it to review uploads, handle reports and manage accounts.'
                : 'It is optional for members and takes about a minute. You will need your phone each time you log in on a new device.'}
            </p>
            <form action={startSetupAction}><button type="submit" className="btn">Set up two-step login</button></form>
          </>
        )}
      </section>
    </div>
  );
}
