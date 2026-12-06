import Icon from './Icon';
import { getLicense } from '@/lib/library';

/** Licence badge linking to the licence text (FR-09). */
export function LicenseBadge({ id, compact = false, link = false }: { id: string; compact?: boolean; link?: boolean }) {
  const license = getLicense(id);
  const label = license ? (compact ? license.short : license.name) : id;
  if (link && license) {
    return (
      <a className="badge badge-license" href={license.url} rel="license noopener noreferrer" target="_blank">
        <Icon name="shield" /> {label}
      </a>
    );
  }
  return <span className="badge badge-license" title={license?.name}><Icon name="shield" /> {label}</span>;
}

const STATUS = {
  pending: { label: 'Waiting for review', cls: 'badge-pending' },
  approved: { label: 'Published', cls: 'badge-approved' },
  rejected: { label: 'Not accepted', cls: 'badge-rejected' },
  removed: { label: 'Taken down', cls: 'badge-rejected' },
} as const;

export function StatusBadge({ status }: { status: keyof typeof STATUS }) {
  const s = STATUS[status];
  return <span className={`badge ${s.cls}`}>{s.label}</span>;
}
