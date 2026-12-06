import type { ReactNode } from 'react';
import { requireAdmin } from '@/lib/server/dal';
import { countPending } from '@/lib/server/items';
import { countOpenReports } from '@/lib/server/reports';
import AdminTabs from './AdminTabs';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdmin();
  const [pending, openReports] = await Promise.all([countPending(), countOpenReports()]);
  return (
    <>
      <div className="container admin-tabs-wrap"><AdminTabs pending={pending} openReports={openReports} /></div>
      {children}
    </>
  );
}
