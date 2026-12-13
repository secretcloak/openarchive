/**
 * Reading preferences (FR-31): colour theme, text size, typeface and spacing.
 *
 * Kept in a cookie so the server can render the page in the chosen look straight away,
 * with no flash of the default theme, and so it works for visitors without an account.
 */

export const READING_COOKIE = 'oa_reading';

export const READING_OPTIONS = {
  theme: { system: 'Match my device', light: 'Light', dark: 'Dark' },
  text: { normal: 'Standard', large: 'Large', larger: 'Larger', largest: 'Largest' },
  font: { standard: 'Standard', hyperlegible: 'Atkinson Hyperlegible', dyslexic: 'OpenDyslexic' },
  spacing: { normal: 'Standard', wide: 'Wider' },
} as const;

export type ReadingPrefs = { [K in keyof typeof READING_OPTIONS]: keyof (typeof READING_OPTIONS)[K] };

export const DEFAULT_PREFS: ReadingPrefs = { theme: 'system', text: 'normal', font: 'standard', spacing: 'normal' };

/** Root font size for each text size; everything on the site is sized in rem. */
export const TEXT_SCALE: Record<ReadingPrefs['text'], string> = { normal: '100%', large: '112.5%', larger: '125%', largest: '150%' };

/** Reads the cookie value ("theme=dark&text=large"); unknown keys and values are ignored. */
export function parsePrefs(raw: string | undefined | null): ReadingPrefs {
  const prefs = { ...DEFAULT_PREFS };
  if (!raw) return prefs;
  const params = new URLSearchParams(raw.slice(0, 200));
  for (const key of Object.keys(READING_OPTIONS) as (keyof ReadingPrefs)[]) {
    const value = params.get(key);
    if (value && Object.hasOwn(READING_OPTIONS[key], value)) (prefs as Record<string, string>)[key] = value;
  }
  return prefs;
}

/** Only the settings that differ from the defaults, so the cookie stays short. */
export function serializePrefs(prefs: ReadingPrefs): string {
  const params = new URLSearchParams();
  for (const key of Object.keys(READING_OPTIONS) as (keyof ReadingPrefs)[]) {
    if (prefs[key] !== DEFAULT_PREFS[key]) params.set(key, prefs[key]);
  }
  return params.toString();
}

/** data-* attributes for <html>; the stylesheet reacts to them. */
export function htmlAttributes(prefs: ReadingPrefs): Record<string, string> {
  return { 'data-theme': prefs.theme, 'data-text': prefs.text, 'data-font': prefs.font, 'data-spacing': prefs.spacing };
}

export const THEME_COLORS = { light: '#faf8f4', dark: '#12161f' } as const;
