# Browser support

OpenArchive is built with standard HTML, CSS and a small amount of JavaScript, and is meant to work in
the current versions of Chrome, Edge, Firefox and Safari, on desktop and on phones.

## How it is tested

The end-to-end suite (Playwright) can run in all three browser engines:

| Command | Projects | Engine |
| --- | --- | --- |
| `npm run test:e2e` | `desktop`, `mobile` (Pixel 7) | Chromium (Chrome, Edge) |
| `npm run test:browsers` | `firefox` | Gecko (Firefox) |
| | `webkit` (desktop Safari) and `iphone` (iPhone 14) | WebKit (Safari) |

Install the extra browsers once with `npx playwright install firefox webkit` (on Linux add
`--with-deps` for their system libraries).

The main CI workflow runs the Chromium projects on every pull request. The Firefox and WebKit
projects run in the "Other browsers and visual tests" workflow, every Monday and on demand from the
Actions tab, inside the official Playwright Docker image, which has all three browsers.

To keep the cross-browser run fast, tests marked "one full run is enough" (long server-side flows
like sign-up, upload review and two-step login, whose result does not depend on the browser) run in
the `desktop` project only. Everything a reader sees and touches runs in every engine: page
accessibility (axe), keyboard focus, the image viewer, citations, search suggestions, keyboard
shortcuts, reading preferences, empty and loading states, and the 360 px layout checks (in `mobile`
and `iphone`).

## Tests that only run in Chromium

| Test | Why |
| --- | --- |
| Print stylesheet (`e2e/print.spec.ts`) | It saves PDFs with `page.pdf()`, which only Chromium supports. The print CSS itself is standard (`@media print`, `@page`). |
| Visual regression (`e2e/visual.spec.ts`) | Baselines are made in one engine; see [VISUAL-TESTS.md](VISUAL-TESTS.md). |

The web archive capture worker always uses Chromium on the server, whatever browser the reader uses,
so archived copies look the same for everyone.

## Things to check by hand in Safari and Firefox

These are the places where the engines are known to differ, and worth a look when changing them:

- **Copy buttons** (citations, share links): Firefox does not let tests grant clipboard permission,
  so the test checks the button's "Copied" state rather than the clipboard itself.
- **Keyboard focus in Safari on a Mac**: Safari skips links when pressing Tab unless "Press Tab to
  highlight each item" is on in Safari's settings. That is a Safari setting, not a site bug.
- **`<dialog>`** (keyboard shortcuts help, image viewer): supported in all three since 2022.
- **`:has()`** (used in the print stylesheet): supported in all three since late 2023.
- **Install as an app**: Safari on iPhone uses Share → Add to Home Screen rather than an install
  prompt.

## Status

The Firefox and WebKit projects were added and listed correctly (`BROWSERS=1 npx playwright test
--list`: 222 tests), but they have not run yet, because the development machine has only Chromium.
The first run of the "Other browsers and visual tests" workflow on GitHub is the first real result;
record it here when it is done.
