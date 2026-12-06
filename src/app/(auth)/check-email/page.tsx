import type { Metadata } from 'next';
import Icon from '@/components/Icon';
import ResendForm from './ResendForm';

export const metadata: Metadata = { title: 'Check your email' };

export default async function CheckEmailPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email = '' } = await searchParams;
  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="form-card">
          <span className="auth-icon"><Icon name="mail" /></span>
          <h1>Check your email</h1>
          <p className="lead">
            {email ? <>We sent a confirmation link to <strong>{email}</strong>.</> : 'We sent you a confirmation link.'}{' '}
            Open it within 24 hours to activate your account.
          </p>
          <hr className="divider" />
          <h2 className="h-small">Didn&apos;t get it?</h2>
          <p className="muted">Check your spam folder, or send a new link.</p>
          <ResendForm email={email} />
        </div>
      </div>
    </div>
  );
}
