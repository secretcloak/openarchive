'use client';

import { useFormStatus } from 'react-dom';
import type { ReactNode } from 'react';

export default function SubmitButton({ children, pendingText, className = 'btn btn-block' }: {
  children: ReactNode; pendingText?: string; className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-disabled={pending}>
      {pending && <span className="spinner" aria-hidden="true" />}
      {pending ? pendingText ?? 'Please wait…' : children}
    </button>
  );
}
