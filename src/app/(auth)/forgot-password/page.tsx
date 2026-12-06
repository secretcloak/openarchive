import Link from 'next/link';
import type { Metadata } from 'next';
import Icon from '@/components/Icon';
import ForgotForm from './ForgotForm';

export const metadata: Metadata = { title: 'Reset your password' };

export default function ForgotPasswordPage() {
  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="form-card">
          <span className="auth-icon"><Icon name="key" /></span>
          <h1>Forgot your password?</h1>
          <p className="lead">Enter the email address of your account and we&apos;ll send you a link to choose a new one.</p>
          <ForgotForm />
        </div>
        <p className="form-foot"><Link href="/login">Back to log in</Link></p>
      </div>
    </div>
  );
}
