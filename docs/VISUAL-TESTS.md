# Visual regression tests

The visual tests take screenshots of key pages and compare them, pixel by pixel, with approved
"baseline" images. A change to the CSS that moves, recolours or resizes something on those pages
makes a test fail, even when every functional test still passes.

## What is covered

Each page is shot in light and dark mode, at desktop size (1280 × 800) and on a 360 px phone:
44 screenshots in all.

| Page | Why it is in the set |
| --- | --- |
| Home | Hero, search box, header and navigation |
| Search results | Result cards, filters and the results bar |
| Item page with text | The main reading layout and side cards |
| Item page with an image | Image viewer frame and metadata |
| Cite panel | Citation styles and buttons (shot of the panel only) |
| Web archive timeline, no copies yet | The empty state |
| Link Doctor | Form, textarea and help text |
| Reading preferences | Every form control the site uses |
| Log in | Form fields and error-free state |
| Page not found | The 404 page |
| Upload, first step | A signed-in page with the upload form |

Parts that change with the data rather than the design (counts, dates, latest items, the signed-in
user's name) are masked, so adding items to the library does not break the tests.

## How strict they are

The settings live in `playwright.config.ts`: a pixel counts as changed when its colour differs by
more than 5% (`threshold: 0.05`), and a screenshot fails when more than 40 pixels changed
(`maxDiffPixels: 40`). Animations are stopped and the text cursor is hidden.

This was checked both ways. Three runs in a row with no changes all passed (44 of 44). Changing the
main text colour `--ink` from `#18202f` to `#2a3550`, a change that is hard to see by eye, failed the
home, Link Doctor and log in tests with 1,500 to 6,500 changed pixels each.

## Running them

```bash
npm run build && npm run build:worker   # the tests run against a production build
npm run test:visual                     # compare with the baselines
npm run test:visual -- --update-snapshots   # accept a deliberate design change
```

When a test fails, Playwright saves the expected image, the actual image and a diff (changed pixels
in red) under `test-results/`; `npx playwright show-report` shows them side by side. If the change was
intended, update the baselines and commit the new images with the CSS change, so the reviewer sees
both.

## Baselines per environment

Fonts are drawn slightly differently on every operating system, so a baseline made on one machine
fails on another. Each environment keeps its own folder:

| Folder | Made on |
| --- | --- |
| `e2e/__screenshots__/local/` | The development machine (`VISUAL_ENV=local`, the default) |
| `e2e/__screenshots__/ci/` | GitHub Actions, inside the official Playwright Docker image (`VISUAL_ENV=ci`) |

The CI baselines are made by the "Other browsers and visual tests" workflow: run it from the Actions
tab with "Write new visual baselines" ticked, download the `visual-baselines-ci` artifact, and commit
it to `e2e/__screenshots__/ci/`. After that, running the workflow without the box ticked compares
against them. The visual tests are kept out of the main CI run, because they only make sense once the
CI baselines are committed.

The local baselines need the demo data from `npm run db:seed`.
