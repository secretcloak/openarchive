/**
 * Design tokens and WCAG contrast checks (issue #18). The colour values live only in
 * src/app/globals.css; this file names the pairs we put text on, so the style guide can show
 * their contrast and tests/design.test.ts can check every pair in light and dark mode.
 */

export type TokenGroup = { title: string; tokens: string[] };

export const COLOUR_GROUPS: TokenGroup[] = [
  { title: 'Surfaces', tokens: ['--paper', '--paper-2', '--surface', '--line', '--line-strong', '--field-border'] },
  { title: 'Text', tokens: ['--ink', '--ink-2', '--muted'] },
  { title: 'Brand and actions', tokens: ['--navy', '--navy-2', '--teal', '--teal-soft', '--chart'] },
  { title: 'Status', tokens: ['--green', '--green-soft', '--amber', '--amber-soft', '--red', '--red-soft'] },
  { title: 'Categories', tokens: ['--cat-texts', '--cat-audio', '--cat-video', '--cat-images', '--cat-software'] },
];

export const SPACING_TOKENS = ['--radius-sm', '--radius', '--radius-lg', '--gap', '--container'];

/**
 * Every text-on-background pair the interface uses. `min` is the WCAG AA minimum:
 * 4.5 for normal text, 3 for large text (24 px, or 18.66 px bold) and for borders of controls.
 */
export type Pair = { fg: string; bg: string; use: string; min: 4.5 | 3 };

export const TEXT_PAIRS: Pair[] = [
  { fg: '--ink', bg: '--paper', use: 'Body text', min: 4.5 },
  { fg: '--ink', bg: '--surface', use: 'Text in cards', min: 4.5 },
  { fg: '--ink-2', bg: '--paper', use: 'Secondary text, navigation', min: 4.5 },
  { fg: '--ink-2', bg: '--paper-2', use: 'Text in the footer', min: 4.5 },
  { fg: '--muted', bg: '--paper', use: 'Hints and captions', min: 4.5 },
  { fg: '--muted', bg: '--paper-2', use: 'Footer links', min: 4.5 },
  { fg: '--muted', bg: '--surface', use: 'Hints in cards', min: 4.5 },
  { fg: '--teal', bg: '--paper', use: 'Links and the active menu item', min: 4.5 },
  { fg: '--teal', bg: '--surface', use: 'Links in cards', min: 4.5 },
  { fg: '--teal', bg: '--teal-soft', use: 'Success badges and selected rows', min: 4.5 },
  { fg: '--navy', bg: '--paper', use: 'Headings in navy', min: 4.5 },
  { fg: '--surface', bg: '--navy', use: 'Primary button text', min: 4.5 },
  { fg: '--surface', bg: '--teal', use: 'Accent button text', min: 4.5 },
  { fg: '--surface', bg: '--red', use: 'Danger button text, header count', min: 4.5 },
  { fg: '--green', bg: '--green-soft', use: 'Approved badge', min: 4.5 },
  { fg: '--amber', bg: '--amber-soft', use: 'Waiting badge, warnings', min: 4.5 },
  { fg: '--red', bg: '--red-soft', use: 'Errors and rejected badge', min: 4.5 },
  { fg: '--red', bg: '--paper', use: 'Field errors', min: 4.5 },
  { fg: '--cat-texts', bg: '--surface', use: 'Category label: texts', min: 4.5 },
  { fg: '--cat-audio', bg: '--surface', use: 'Category label: audio', min: 4.5 },
  { fg: '--cat-video', bg: '--surface', use: 'Category label: video', min: 4.5 },
  { fg: '--cat-images', bg: '--surface', use: 'Category label: images', min: 4.5 },
  { fg: '--cat-software', bg: '--surface', use: 'Category label: software', min: 4.5 },
  { fg: '--field-border', bg: '--surface', use: 'Border of text fields and selects (non-text, WCAG 1.4.11)', min: 3 },
  { fg: '--field-border', bg: '--paper', use: 'Border of fields on the page background', min: 3 },
  { fg: '--field-border', bg: '--paper-2', use: 'Border of fields in the footer and filters', min: 3 },
];

/** Parses #rgb, #rrggbb or rgb()/rgba() into 0–255 channels. */
export function parseColour(value: string): [number, number, number] {
  const v = value.trim();
  const hex = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
  }
  const rgb = v.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  throw new Error(`Not a colour: ${value}`);
}

/** WCAG 2 relative luminance. */
export function luminance(colour: string) {
  const [r, g, b] = parseColour(colour).map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio, 1 to 21. */
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Reads the custom properties declared in the first CSS block whose selector matches exactly. */
export function tokensIn(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`No "${selector}" block`);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

/** Light tokens, and dark tokens layered on top, as globals.css declares them. */
export function themes(css: string) {
  const light = tokensIn(css, ':root');
  const dark = { ...light, ...tokensIn(css, ':root[data-theme=dark]') };
  const darkBySystem = { ...light, ...tokensIn(css, ':root:not([data-theme=light])') };
  return { light, dark, darkBySystem };
}
