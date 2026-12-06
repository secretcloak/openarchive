import type { ReactNode } from 'react';
import Icon from './Icon';

const ICONS = { success: 'check', warning: 'alert', error: 'alert', info: 'mail' } as const;

export default function Notice({ kind = 'info', children }: { kind?: keyof typeof ICONS; children: ReactNode }) {
  return (
    <div className={`notice notice-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon name={ICONS[kind]} />
      <div>{children}</div>
    </div>
  );
}
