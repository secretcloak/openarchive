import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/server/dal';

export default async function AdminHome() {
  await requireAdmin();
  redirect('/admin/review');
}
