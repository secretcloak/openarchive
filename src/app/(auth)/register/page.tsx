import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/server/dal';
import RegisterForm from './RegisterForm';

export const metadata: Metadata = { title: 'Create an account' };

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect('/');
  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="form-card">
          <h1>Create your account</h1>
          <p className="lead">Free forever. Reading and downloading never need an account; uploading and archiving do.</p>
          <RegisterForm />
        </div>
        <p className="form-foot">Already have an account? <Link href="/login">Log in</Link></p>
      </div>
    </div>
  );
}
