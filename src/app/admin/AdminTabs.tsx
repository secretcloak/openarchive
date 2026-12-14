'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** Sections of the admin area. */
export default function AdminTabs({ pending, openReports, newMessages }: { pending: number; openReports: number; newMessages: number }) {
  const path = usePathname();
  const tabs = [
    { href: '/admin/stats', label: 'Statistics' },
    { href: '/admin/review', label: `Uploads${pending ? ` (${pending})` : ''}` },
    { href: '/admin/reports', label: `Reports${openReports ? ` (${openReports})` : ''}` },
    { href: '/admin/messages', label: `Messages${newMessages ? ` (${newMessages})` : ''}` },
    { href: '/admin/users', label: 'Accounts' },
    { href: '/admin/archive', label: 'Web archive' },
    { href: '/admin/usability', label: 'Usability test' },
  ];
  return (
    <nav className="tabs admin-tabs" aria-label="Administration">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={path.startsWith(t.href) ? 'page' : undefined}>{t.label}</Link>
      ))}
    </nav>
  );
}
