import type { ReactNode } from 'react';
import InfoNav from './InfoNav';

/** Shared frame for the About, Help, Contact and policy pages (FR-29). */
export default function InfoLayout({ children }: { children: ReactNode }) {
  return (
    <div className="container info-layout">
      <InfoNav />
      <div className="info-main">{children}</div>
    </div>
  );
}
