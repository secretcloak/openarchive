# Accessibility report

OpenArchive aims for **WCAG 2.2 level AA**. The proposal's target is a Lighthouse accessibility score of at least 90 on every page (NFR-06 to NFR-09). This report records how that was checked, what was found and what was fixed. It was last checked on 13 December 2026, on a production build.

## How it was checked

| Check | Tool | Pages | Result |
|---|---|---|---|
| Automated WCAG 2.0, 2.1 and 2.2 A/AA rules | axe-core (`e2e/a11y.spec.ts`) | 18 public pages in light mode on desktop and phone, in dark mode on desktop, plus an item page | No violations |
| Lighthouse accessibility score | Lighthouse 13, desktop and mobile presets | 16 public pages (light and dark) and 16 account and admin pages | 100 on every page after the fixes below |
| Visible keyboard focus | Scripted Tab walk (`e2e/a11y.spec.ts`) | Home, search, reading preferences, log in (25 tab stops each) | Every focused control shows a ring |
| Reflow at 400 % zoom (320 CSS px) | `e2e/a11y.spec.ts` | Home, search, reading preferences, help, Link Doctor | No sideways scrolling |
| Phone widths (360, 390 and 768 px) | Scripted pass over 34 pages, plus `e2e/mobile.spec.ts` | Public, account and admin pages | No sideways scrolling |
| Touch target size (SC 2.5.8, 24 × 24 px) | The same scripted pass | 34 pages | Fixed, see below |
| Accessibility checks on each feature | axe in each feature's e2e test | Upload, two-step login, profile, collections, reports, citations, reading preferences and others | No violations |

## Lighthouse accessibility scores

Every page listed in [PERFORMANCE.md](PERFORMANCE.md) scores **100** for accessibility, in light and dark mode and with both presets. The only page below 100 at the start was `/collections`, at 98.

## Problems found and fixed

| Problem | Where | WCAG | Fix |
|---|---|---|---|
| Card headings jumped from h1 to h3 | `/collections` | 1.3.1 Info and relationships | Added a visually hidden "Public collections" h2 |
| The large "404" decoration failed contrast (1.6 : 1) | 404 and error pages | 1.4.3 Contrast (minimum) | Changed to the muted text colour |
| Two search landmarks had the same name | 404 and error pages | Landmark names (best practice) | The page's own search form is labelled "Search from this page" |
| Checkboxes and radio buttons were 20 to 22 px | Upload licence picker, account forms | 2.5.8 Target size (minimum) | Raised to 24 px |
| Links in tables, timelines, admin tiles and log-in forms were 16 to 23 px tall | Account and admin tables, archive timeline, log-in | 2.5.8 Target size (minimum) | Added vertical padding |
| Footer, breadcrumb and tag links were small for fingers | All pages on touch screens | 2.5.8 (and 2.5.5 AAA as a goal) | Extra padding on `pointer: coarse` devices; small buttons are 40 px tall there |
| Empty states had no visual cue or next step | Search, favourites, collections, uploads, captures, schedules, profiles | 3.3.5 Help (AAA, as a goal) | Icon, explanation and a button to the next action |
| The 500 error page had only "Try again" | Error page | 3.3.5 Help | Added a link home, a report link with the error reference, and a search box |

## Features that help accessibility

- **Reading preferences** (`/reading`): dark or light colours whatever the device setting, four text sizes up to 150 %, the Atkinson Hyperlegible and OpenDyslexic typefaces, and wider letter, word and line spacing. These work without an account and without JavaScript.
- Skip link, landmarks and one h1 per page. Visible focus rings (3 px teal) everywhere.
- Forms: every field has a label, hints are linked with `aria-describedby`, errors are announced and focused, and nothing relies on placeholder text.
- Motion: `prefers-reduced-motion` turns off transitions, smooth scrolling and the loading-skeleton shimmer.
- Media: item images use the description as alt text. Audio and video use the native controls, with a download link as a fallback.
- Status messages (copied, saved, uploaded) use `role="status"`, so screen readers announce them without moving focus.

## Still to check by hand

Automated tools find roughly a third to a half of accessibility problems. These checks need a person:

- [ ] **Screen reader pass**: NVDA with Firefox on Windows, and VoiceOver with Safari on macOS and iOS. Cover the home page, search with filters, an item page (cite panel, save to collection), the upload wizard, two-step set-up and the archive timeline. Note anything announced unclearly.
- [ ] **Browser zoom at 200 %** on a laptop (as well as the 400 % reflow above).
- [ ] **Windows High Contrast / forced colours mode**: check that buttons, focus rings and the cite style pills stay visible.
- [ ] **Speech input** (Voice Control or Dragon): check that every control can be reached by its visible label.

Record the results here with the date and who tested.

## Keeping it accessible

`e2e/a11y.spec.ts` runs in CI on every pull request, so a new axe violation, a missing focus ring or sideways scrolling at 320 px fails the build.
