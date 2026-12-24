import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/server/dal';
import { safeNext } from '@/lib/access';
import LoginForm from './LoginForm';

export const metadata: Metadata = { title: 'Log in' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (await getCurrentUser()) redirect(next);
  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="form-card">
          <h1>Welcome back</h1>
          <p className="lead">Log in to upload, build collections and archive web pages.</p>
          <LoginForm next={next} justReset={params.reset === '1'} justVerified={params.verified === '1'} justCreated={params.created === '1'} />
        </div>
        <p className="form-foot">New to OpenArchive? <Link href="/register">Create a free account</Link></p>
      </div>
    </div>
  );
}
