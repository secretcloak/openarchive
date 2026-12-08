'use client';

import { useFormStatus } from 'react-dom';
import type { ReactNode } from 'react';

export default function SubmitButton({ children, pendingText, className = 'btn btn-block', disabled = false }: {
  children: ReactNode; pendingText?: string; className?: string; disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending || disabled} aria-disabled={pending || disabled}>
      {pending && <span className="spinner" aria-hidden="true" />}
      {pending ? pendingText ?? 'Please wait…' : children}
    </button>
  );
}
