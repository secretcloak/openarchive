import type { Metadata } from 'next';
import Icon from '@/components/Icon';
import VerifyForm from './VerifyForm';

export const metadata: Metadata = { title: 'Confirm your email', robots: { index: false } };

/**
 * The link only shows a button: confirming happens on POST, so email scanners that open
 * links automatically cannot use up the single-use token.
 */
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = '' } = await searchParams;
  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="form-card">
          <span className="auth-icon"><Icon name="check" /></span>
          <h1>Confirm your email</h1>
          <p className="lead">One last step: confirm this address to activate your OpenArchive account.</p>
          <VerifyForm token={token} />
        </div>
      </div>
    </div>
  );
}
