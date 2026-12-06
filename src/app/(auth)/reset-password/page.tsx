import type { Metadata } from 'next';
import Icon from '@/components/Icon';
import ResetForm from './ResetForm';

export const metadata: Metadata = { title: 'Choose a new password', robots: { index: false } };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = '' } = await searchParams;
  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="form-card">
          <span className="auth-icon"><Icon name="key" /></span>
          <h1>Choose a new password</h1>
          <p className="lead">You&apos;ll be logged out on every other device.</p>
          <ResetForm token={token} />
        </div>
      </div>
    </div>
  );
}
