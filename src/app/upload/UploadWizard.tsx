'use client';

import { useActionState, useRef, useState, useSyncExternalStore, startTransition, type FormEvent } from 'react';
import Icon from '@/components/Icon';
import Notice from '@/components/Notice';
import { DetailFields, LicenseFields } from '@/components/ItemFields';
import { ACCEPT_ATTR, MAX_UPLOAD_BYTES, formatBytes } from '@/lib/library';
import { uploadAction } from '@/app/items/actions';
import type { FormState } from '@/app/(auth)/actions';
import type { FieldErrors } from '@/lib/validation';

const noop = () => () => {};
const STEPS = ['Choose file', 'Describe it', 'Licence'] as const;
// Which step each field lives on, so a server error opens the right step
const FIELD_STEP: Record<string, number> = {
  file: 0, title: 1, creator: 1, year: 1, type: 1, language: 1, description: 1, tags: 1, license: 2, declaration: 2,
};

/**
 * Three-step upload wizard (FR-14). Without JavaScript all steps show as one long form and the
 * server checks everything; with JavaScript each step is checked before moving on.
 */
export default function UploadWizard() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(uploadAction, {});
  // false during server rendering and before hydration, so the form works without JavaScript
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [dragging, setDragging] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // After a server error, open the first step that has a problem (state adjusted during render)
  const [seenState, setSeenState] = useState(state);
  if (state !== seenState) {
    setSeenState(state);
    const keys = Object.keys(state.errors ?? {});
    if (keys.length) setStep(Math.min(...keys.map((k) => FIELD_STEP[k] ?? 0)));
  }

  const errors: FieldErrors = { ...state.errors, ...(fileError ? { file: fileError } : {}) };
  const values = state.values ?? {};

  function pick(f: File | null) {
    setFileError('');
    setFile(f);
    if (f && f.size > MAX_UPLOAD_BYTES) setFileError(`This file is ${formatBytes(f.size)}. The limit is 50 MB.`);
    else if (f && f.size === 0) setFileError('The file is empty.');
  }

  function stepValid(i: number) {
    const fieldset = formRef.current?.querySelectorAll('fieldset')[i];
    if (!fieldset) return true;
    if (i === 0 && (!file || fileError)) {
      if (!file) setFileError('Choose a file to upload.');
      return false;
    }
    for (const el of fieldset.querySelectorAll<HTMLInputElement>('input, select, textarea')) {
      if (!el.checkValidity()) {
        el.reportValidity();
        return false;
      }
    }
    return true;
  }

  function go(to: number) {
    if (to > step && !stepValid(step)) return;
    setStep(to);
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    // Submit through the action without React's automatic form reset, so the chosen file stays
    e.preventDefault();
    const bad = [0, 1, 2].find((i) => !stepValid(i));
    if (bad !== undefined) {
      setStep(bad);
      return;
    }
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  }

  const hide = (i: number) => mounted && i !== step;

  return (
    <div className="wizard">
      <h1 ref={headingRef} tabIndex={-1}>Upload to the library</h1>
      <p className="lead muted">Share openly licensed work. A moderator reviews every upload before it goes public.</p>
      {/* Rendered on the server too, so it does not push the form down when scripts start (CLS) */}
      <ol className="steps" aria-label="Progress">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined} className={i < step ? 'done' : undefined}>
            <span>{label}</span>
          </li>
        ))}
      </ol>
      {state.error && <Notice kind="error">{state.error}</Notice>}

      <form ref={formRef} action={formAction} onSubmit={onSubmit} encType="multipart/form-data" noValidate={mounted}>
        <fieldset hidden={hide(0)}>
          <legend>1. Choose a file</legend>
          <label
            className={`dropzone${dragging ? ' dragover' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files[0];
              const input = formRef.current?.elements.namedItem('file') as HTMLInputElement | null;
              if (f && input) {
                input.files = e.dataTransfer.files;
                pick(f);
              }
            }}
          >
            <Icon name="upload" />
            <strong>Drop a file here or choose one</strong>
            <span className="muted">PDF, EPUB, text, images, audio, video or ZIP · up to 50 MB</span>
            <input type="file" name="file" accept={ACCEPT_ATTR} required
              aria-describedby={errors.file ? 'file-error' : undefined} aria-invalid={errors.file ? true : undefined}
              onChange={(e) => pick(e.currentTarget.files?.[0] ?? null)} />
          </label>
          {file && !fileError && (
            <p className="file-summary show" role="status">
              <Icon name="check" />
              <span><strong>{file.name}</strong> · {formatBytes(file.size)}</span>
            </p>
          )}
          {errors.file && <p className="field-error" id="file-error" role="alert">{errors.file}</p>}
          <p className="field-hint">Photos are cleaned of hidden location data before they are stored.</p>
        </fieldset>

        <fieldset hidden={hide(1)}>
          <legend>2. Describe it</legend>
          <DetailFields values={values} errors={errors} />
        </fieldset>

        <fieldset hidden={hide(2)}>
          <legend>3. Choose a licence</legend>
          <LicenseFields values={values} errors={errors} />
          <div className="field">
            <label className="checkbox">
              <input type="checkbox" name="declaration" required defaultChecked={values.declaration === 'on'}
                aria-describedby={errors.declaration ? 'declaration-error' : undefined} aria-invalid={errors.declaration ? true : undefined} />
              <span>I created this work or have the right to share it under the licence I chose, and it contains no one’s private information.</span>
            </label>
            {errors.declaration && <p className="field-error" id="declaration-error">{errors.declaration}</p>}
          </div>
        </fieldset>

        <div className="wizard-nav">
          {mounted && step > 0 ? (
            <button type="button" className="btn btn-secondary" onClick={() => go(step - 1)}>← Back</button>
          ) : <span />}
          {mounted && step < STEPS.length - 1 ? (
            <button type="button" className="btn" onClick={() => go(step + 1)}>Next →</button>
          ) : (
            <button type="submit" className="btn btn-accent" disabled={pending} aria-disabled={pending}>
              {pending && <span className="spinner" aria-hidden="true" />}
              {pending ? 'Uploading…' : 'Upload for review'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
