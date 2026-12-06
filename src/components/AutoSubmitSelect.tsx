'use client';

import type { SelectHTMLAttributes } from 'react';

/** A select that submits its form when changed. Without JavaScript the form's button does it. */
export default function AutoSubmitSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
