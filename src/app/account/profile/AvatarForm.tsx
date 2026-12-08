'use client';

import { useActionState, useEffect, useId, useState } from 'react';
import Notice from '@/components/Notice';
import SubmitButton from '@/components/SubmitButton';
import type { FormState } from '@/app/(auth)/actions';
import { avatarAction, removeAvatarAction } from './actions';

/** Picture upload with a local preview before it is sent (FR-04). */
export default function AvatarForm({ current, hasPicture, accept, children }: {
  current: React.ReactNode; hasPicture: boolean; accept: string; children?: React.ReactNode;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  // React clears the file input after the form is sent; the preview goes once the picture is saved
  const [state, action] = useActionState<FormState, FormData>(async (prev, fd) => {
    const result = await avatarAction(prev, fd);
    if (result.ok) setPreview(null);
    return result;
  }, {});
  const [removeState, remove] = useActionState<FormState, FormData>(removeAvatarAction, {});
  const [tooBig, setTooBig] = useState(false);
  const id = useId();

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const error = (tooBig ? 'Use a picture under 2 MB.' : undefined) ?? state.errors?.avatar;
  const done = state.ok ? state.message : removeState.ok ? removeState.message : null;
  return (
    <div className="form-card avatar-card">
      <h2>Profile picture</h2>
      {done && <Notice kind="success">{done}</Notice>}
      {state.error && <Notice kind="error">{state.error}</Notice>}
      <div className="avatar-edit">
        <div className="avatar-preview">
          {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file */}
          {preview ? <img className="avatar" src={preview} width={96} height={96} alt="Preview of your new picture" /> : current}
        </div>
        <form action={action} className="avatar-upload" noValidate>
          <div className="field">
            <label htmlFor={`${id}-file`}>Choose a picture</label>
            <input id={`${id}-file`} name="avatar" type="file" accept={accept} required
              aria-invalid={error ? true : undefined} aria-describedby={`${id}-hint${error ? ` ${id}-err` : ''}`}
              onChange={(e) => {
                const f = e.target.files?.[0];
                setTooBig(!!f && f.size > 2 * 1024 * 1024);
                setPreview(f && f.type.startsWith('image/') ? URL.createObjectURL(f) : null);
              }} />
            <p className="field-hint" id={`${id}-hint`}>JPEG, PNG or WebP, up to 2 MB. A square picture looks best. We remove location and camera details.</p>
            {error && <p className="field-error" id={`${id}-err`}>{error}</p>}
          </div>
          <div className="form-actions">
            <SubmitButton className="btn" pendingText="Uploading…" disabled={tooBig}>Save picture</SubmitButton>
          </div>
        </form>
      </div>
      {hasPicture && !removeState.ok && (
        <form action={remove} className="avatar-remove">
          <SubmitButton className="btn btn-secondary btn-sm" pendingText="Removing…">Remove picture</SubmitButton>
        </form>
      )}
      {children}
    </div>
  );
}
