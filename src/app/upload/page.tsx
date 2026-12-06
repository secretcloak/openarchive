import type { Metadata } from 'next';
import { requireUser } from '@/lib/server/dal';
import UploadWizard from './UploadWizard';

export const metadata: Metadata = { title: 'Upload', robots: { index: false } };

export default async function UploadPage() {
  await requireUser();
  return (
    <div className="container">
      <UploadWizard />
    </div>
  );
}
