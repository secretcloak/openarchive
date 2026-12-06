'use client';

import { CATEGORIES } from '@/lib/categories';
import { LANGUAGES, LICENSES } from '@/lib/library';
import type { FieldErrors } from '@/lib/validation';

type Props = { values?: Record<string, string>; errors?: FieldErrors };

const describe = (id: string, hint: boolean, error?: string) =>
  [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;

function FieldMessage({ id, msg }: { id: string; msg?: string }) {
  return msg ? <p className="field-error" id={`${id}-error`}>{msg}</p> : null;
}

/** The descriptive fields shared by the upload wizard and the edit form (FR-14). */
export function DetailFields({ values = {}, errors = {} }: Props) {
  return (
    <>
      <div className="field">
        <label htmlFor="title">Title</label>
        <input id="title" name="title" type="text" required minLength={2} maxLength={200} defaultValue={values.title}
          aria-invalid={errors.title ? true : undefined} aria-describedby={describe('title', false, errors.title)} />
        <FieldMessage id="title" msg={errors.title} />
      </div>
      <div className="form-row">
        <div className="field">
          <label htmlFor="creator">Creator <span className="optional">(optional)</span></label>
          <input id="creator" name="creator" type="text" maxLength={200} defaultValue={values.creator}
            aria-describedby={describe('creator', true, errors.creator)} aria-invalid={errors.creator ? true : undefined} />
          <p className="field-hint" id="creator-hint">Author, artist, band or organisation.</p>
          <FieldMessage id="creator" msg={errors.creator} />
        </div>
        <div className="field">
          <label htmlFor="year">Year <span className="optional">(optional)</span></label>
          <input id="year" name="year" type="text" inputMode="numeric" pattern="-?[0-9]{1,4}" maxLength={5} defaultValue={values.year}
            aria-describedby={describe('year', true, errors.year)} aria-invalid={errors.year ? true : undefined} />
          <p className="field-hint" id="year-hint">When it was first published or made.</p>
          <FieldMessage id="year" msg={errors.year} />
        </div>
      </div>
      <div className="form-row">
        <div className="field">
          <label htmlFor="type">Category</label>
          <select id="type" name="type" required defaultValue={values.type ?? ''}
            aria-invalid={errors.type ? true : undefined} aria-describedby={describe('type', false, errors.type)}>
            <option value="" disabled>Choose…</option>
            {CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
          <FieldMessage id="type" msg={errors.type} />
        </div>
        <div className="field">
          <label htmlFor="language">Language</label>
          <select id="language" name="language" defaultValue={values.language ?? 'en'}
            aria-invalid={errors.language ? true : undefined} aria-describedby={describe('language', false, errors.language)}>
            {Object.entries(LANGUAGES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
          <FieldMessage id="language" msg={errors.language} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="description">Description <span className="optional">(optional)</span></label>
        <textarea id="description" name="description" maxLength={5000} rows={5} defaultValue={values.description}
          aria-describedby={describe('description', true, errors.description)} aria-invalid={errors.description ? true : undefined} />
        <p className="field-hint" id="description-hint">What is it, and why is it useful? Plain text, up to 5,000 characters.</p>
        <FieldMessage id="description" msg={errors.description} />
      </div>
      <div className="field">
        <label htmlFor="tags">Tags <span className="optional">(optional)</span></label>
        <input id="tags" name="tags" type="text" maxLength={1000} defaultValue={values.tags}
          aria-describedby={describe('tags', true, errors.tags)} aria-invalid={errors.tags ? true : undefined} />
        <p className="field-hint" id="tags-hint">Separate with commas, for example: poetry, 19th century, england</p>
        <FieldMessage id="tags" msg={errors.tags} />
      </div>
    </>
  );
}

/** Licence picker: only open licences are offered (proposal §5). */
export function LicenseFields({ values = {}, errors = {} }: Props) {
  return (
    <div className="field" role="radiogroup" aria-labelledby="license-label" aria-describedby={describe('license', false, errors.license)}>
      <span className="label" id="license-label">Licence</span>
      <div className="license-options">
        {LICENSES.map((l) => (
          <label key={l.id} className="license-option">
            <input type="radio" name="license" value={l.id} required defaultChecked={values.license === l.id} />
            <span>
              <strong>{l.name}</strong>
              <small>{l.hint}</small>
            </span>
          </label>
        ))}
      </div>
      <FieldMessage id="license" msg={errors.license} />
    </div>
  );
}
