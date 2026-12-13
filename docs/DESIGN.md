# OpenArchive design system

The living style guide is at **`/styleguide`** on any running copy of the site. It is built from the real components and the real CSS, so it can't drift out of date. This document covers the rules behind it: why things look the way they do, when to use each component, and how to write the words.

- Colour and shape tokens: `src/app/globals.css` (the `:root` block, plus two identical dark blocks)
- Contrast pairs and the WCAG check: `src/lib/design-tokens.ts`, tested by `tests/design.test.ts`
- Components: `src/components/`

## Principles

1. **Paper and ink.** Warm off-white backgrounds, near-black text, and a serif for headings, like a well-kept library. Colour is saved for meaning: teal for actions and links, and green, amber or red for status.
2. **Accessible by default.** Every text colour meets WCAG 2.2 AA in light and dark mode. Focus is always visible, controls are at least 44 px high on touch screens, motion stops when the reader asks for less, and nothing depends on colour alone.
3. **The reader decides.** Reading preferences (colours, text size, typeface, spacing) must work on every page. Use tokens and `rem`, never fixed hex values or pixel font sizes, so they can.
4. **Works without JavaScript.** Forms are real forms and links are real links. Scripts improve things, like search suggestions or the image viewer, but are never required.
5. **Calm.** One primary action per screen, generous spacing, and no pop-ups the reader did not ask for.

## Colour

Always use a token (`var(--teal)`), never a raw value. Each token has a light and a dark value. When you add or change a dark value, change **both** dark blocks in `globals.css` (the device setting and the Reading preference). The test fails if they differ.

| Token | Use it for |
| --- | --- |
| `--paper`, `--paper-2` | Page background; footers, filter panels and quiet areas |
| `--surface` | Cards, dialogs and form fields |
| `--ink`, `--ink-2`, `--muted` | Main text; secondary text and navigation; hints, dates and captions |
| `--line`, `--line-strong` | Dividers and card borders (decorative) |
| `--field-border` | Borders of text fields and selects. It has 3:1 contrast, because there the border shows where the field is |
| `--navy` | Primary buttons and strong headings |
| `--teal`, `--teal-soft` | Links, the active menu item, accent buttons; selected and success backgrounds |
| `--green`, `--amber`, `--red` and their `-soft` pairs | Published / waiting / rejected or error. Always with a word or icon too |
| `--cat-*` | The five library categories (texts, audio, video, images, software) |

### Contrast

All pairs below are checked automatically by `npm test`. A pair that drops below its minimum fails the build. The style guide shows the same table live, for light and dark mode.

| Text on background | Used for | Light | Dark | Needs |
| --- | --- | --- | --- | --- |
| `--ink` on `--paper` | Body text | 15.39:1 | 15.86:1 | 4.5:1 |
| `--ink` on `--surface` | Text in cards | 16.32:1 | 13.93:1 | 4.5:1 |
| `--ink-2` on `--paper` | Secondary text, navigation | 8.95:1 | 11.48:1 | 4.5:1 |
| `--ink-2` on `--paper-2` | Text in the footer | 8.20:1 | 10.45:1 | 4.5:1 |
| `--muted` on `--paper` | Hints and captions | 5.45:1 | 7.14:1 | 4.5:1 |
| `--muted` on `--paper-2` | Footer links | 5.00:1 | 6.50:1 | 4.5:1 |
| `--muted` on `--surface` | Hints in cards | 5.78:1 | 6.27:1 | 4.5:1 |
| `--teal` on `--paper` | Links and the active menu item | 5.74:1 | 9.76:1 | 4.5:1 |
| `--teal` on `--surface` | Links in cards | 6.09:1 | 8.57:1 | 4.5:1 |
| `--teal` on `--teal-soft` | Success badges and selected rows | 5.28:1 | 7.57:1 | 4.5:1 |
| `--navy` on `--paper` | Headings in navy | 11.65:1 | 9.66:1 | 4.5:1 |
| `--surface` on `--navy` | Primary button text | 12.36:1 | 8.49:1 | 4.5:1 |
| `--surface` on `--teal` | Accent button text | 6.09:1 | 8.57:1 | 4.5:1 |
| `--surface` on `--red` | Danger button text, header count | 6.57:1 | 6.96:1 | 4.5:1 |
| `--green` on `--green-soft` | Approved badge | 4.79:1 | 8.15:1 | 4.5:1 |
| `--amber` on `--amber-soft` | Waiting badge, warnings | 4.93:1 | 8.12:1 | 4.5:1 |
| `--red` on `--red-soft` | Errors and rejected badge | 5.97:1 | 6.86:1 | 4.5:1 |
| `--red` on `--paper` | Field errors | 6.20:1 | 7.93:1 | 4.5:1 |
| `--cat-texts` on `--surface` | Category label: texts | 7.32:1 | 7.45:1 | 4.5:1 |
| `--cat-audio` on `--surface` | Category label: audio | 7.38:1 | 7.47:1 | 4.5:1 |
| `--cat-video` on `--surface` | Category label: video | 5.92:1 | 6.95:1 | 4.5:1 |
| `--cat-images` on `--surface` | Category label: images | 5.67:1 | 8.58:1 | 4.5:1 |
| `--cat-software` on `--surface` | Category label: software | 6.39:1 | 8.90:1 | 4.5:1 |
| `--field-border` on `--surface` | Border of text fields and selects (non-text, WCAG 1.4.11) | 4.07:1 | 4.18:1 | 3:1 |
| `--field-border` on `--paper` | Border of fields on the page background | 3.84:1 | 4.76:1 | 3:1 |
| `--field-border` on `--paper-2` | Border of fields in the footer and filters | 3.52:1 | 4.33:1 | 3:1 |

The audit for this document found one failure: text fields used `--line-strong` for their border, which has only 1.74:1 against white (1.61:1 in dark mode). WCAG 1.4.11 asks for 3:1 when the border is what shows where a control is. Fields now use the new `--field-border` token, at 3.5:1 or more on every background in both modes.

## Type

- **Headings:** `--font-serif` (Iowan Old Style, Palatino or Georgia), bold, tight line height.
- **Everything else:** `--font-sans`, the device's own system font, so it loads instantly.
- **Code, fingerprints and addresses:** `--font-mono`.
- Sizes are in `rem`, so the reader's Text size choice scales everything. Use h1 once per page, and never skip a heading level. Add a visually hidden heading if the design has no room for one.
- Keep lines to about 70 characters (`max-width: 65ch` on prose).

## Components

| Component | Use it when | Don't |
| --- | --- | --- |
| **Primary button** (`.btn`) | The one main action of a form or page | Use two on one screen |
| **Accent button** (`.btn-accent`) | A strong action that isn't a form submit, like Upload for review | Use it for navigation |
| **Secondary button** (`.btn-secondary`) | Other actions: Back, Cancel, Download CSV | |
| **Danger button** (`.btn-danger`) | Actions that remove or hide something. Put them behind a `<details>` confirm step | Use red for anything else |
| **Small button** (`.btn-sm`) | Inside tables, cards and toolbars | Use it as the main action |
| **Field** (`<Field>`) | Every text input. Pass `hint`, `error` and `optional` | Use placeholders as labels |
| **Notice** (`<Notice kind>`) | Page-level feedback after an action: success, info, warning, error | Stack more than one |
| **Badge** (`<StatusBadge>`, `<LicenseBadge>`, `.badge`) | Short labels: status, licence, category | Use it as a link without an underline |
| **Chip** (`.chip`) | Removable filters and section shortcuts | Use it for status |
| **Item, collection and snapshot cards** | Lists of library items, collections and archived copies | Build a new card style for a new list. Reuse these |
| **Pagination** | Lists longer than one page | Use infinite scroll |
| **Copy field** (`<CopyField>`) | A value people copy: permanent links, API keys | |
| **Cite panel** (`<CitePanel>`) | Citations of an item or archived copy | |
| **Dialog** (`<dialog>` with `showModal`) | Focused tasks that open on request: the image viewer, keyboard shortcuts | Open it without the reader asking |
| **Icons** (`<Icon name>`) | Next to a word, to help scanning | Use them alone without a label |

## Spacing and shape

- Radii: `--radius-sm` (6 px) for fields and small buttons, `--radius` (10 px) for cards, `--radius-lg` (16 px) for large panels and dialogs. Pills (`999px`) are for chips, badges and the search box.
- `--gap` (16 to 24 px) between cards in a grid. Sections are separated by about 2 to 4 rem.
- `--container` (1180 px) is the widest the content gets.
- Touch targets: 44 px or more on touch screens.

## Writing

- **Plain and short.** Write for someone using the site for the first time. Prefer everyday words: "save a copy", not "persist a snapshot".
- **Sentence case** for every heading, button and label: "Archive now", "Edit your profile".
- **Buttons say what happens**: "Upload for review", "Check links", "Take down…". Add "…" when another step follows.
- **Errors say how to fix it**: "Enter a full web address, such as https://example.com/page." Never blame the reader and never show codes alone.
- **Status in words**, not just colour: "Waiting for review", "Published".
- Keep one spelling per word across the site (for example "licence" for the noun everywhere).
- No exclamation marks, no jokes in errors, no "Oops".

## Checking your work

1. `npm test` checks every contrast pair in both modes.
2. `npm run test:e2e` runs axe (WCAG 2.2 AA) on every page in light and dark mode, plus the 360 px, print and keyboard checks.
3. Open `/styleguide` and switch Light and Dark to compare a new component with the existing ones.
