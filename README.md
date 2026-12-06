# OpenArchive

> Keep knowledge alive: every link preserved, every source verifiable.

OpenArchive is a free digital library and web archive inspired by the Internet Archive. It combines a **Digital Library** of openly licensed texts, audio, video, images and software with a **Web Archive** that saves dated snapshots of public web pages. A trust layer connects both: licence badges, SHA-256 fingerprints and one-click citations.

Course 313 Web Engineering group project by team **Folk Valley**: Luqman Shahzad (team lead) and Ahmed Ali.

## Tech stack

| Layer | Technology | Why |
| --- | --- | --- |
| Framework | [Next.js 16](https://nextjs.org) (App Router, React 19, TypeScript) | Server-rendered React pages, server actions for forms, one codebase for UI and API |
| Database | PostgreSQL 17 with [Drizzle ORM](https://orm.drizzle.team) | Relational data, full-text search and typed queries with versioned SQL migrations |
| Auth | Own implementation: Argon2id, server-side sessions, rate limiting | Meets the SRS security requirements (NFR-10 to NFR-12) without third-party services |
| Testing | Vitest (unit and integration), Playwright + axe (browser and accessibility) | Real PostgreSQL in tests, WCAG 2.2 AA checks |
| Delivery | Docker, Caddy (automatic HTTPS), GitHub Actions CI | One-command production deployment on any server |

## Getting started

Requirements: Node.js 22+ and PostgreSQL 16+ (or Docker for the database).

```bash
docker compose up -d          # start PostgreSQL (skip if you have it installed)
cp .env.example .env          # adjust DATABASE_URL if needed
npm install
npm run db:migrate            # create the tables
npm run db:seed               # optional: an admin account and 11 demo items
npm run dev                   # http://localhost:3000
```

In development, account emails (confirmation and password reset links) are printed in the terminal instead of being sent.

`npm run db:seed` prints the admin password it creates (or uses `SEED_ADMIN_PASSWORD`). Log in as `admin` to review uploads at `/admin/review`. Uploaded files are stored under `STORAGE_DIR` (default `./storage`).

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` / `npm run typecheck` | ESLint and TypeScript checks |
| `npm test` | Unit and integration tests (needs PostgreSQL; uses the `openarchive_test` database) |
| `npm run test:e2e` | Browser and accessibility tests against a production build |
| `npm run db:generate` | Create a SQL migration after changing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Create an admin account and demo library items (skips items if the library is not empty) |

Before running `npm test` for the first time, create the test database: `createdb openarchive_test` (or `CREATE DATABASE openarchive_test;` in psql).

## Features so far

| Area | What works | Requirements |
| --- | --- | --- |
| Accounts | Register, confirm email, log in, reset password, roles | FR-01 to FR-03 |
| Library | Home page shelves (trending, recent, most viewed), category pages, item pages with in-browser viewers for PDF, text, images, audio and video | FR-06 to FR-08 |
| Trust layer | Licence badges, SHA-256 fingerprints, permanent links and citations | FR-09 |
| Search | Ranked full-text search with filters (category, language, licence, year, tag) and sorting, all in the URL; small typos forgiven | FR-11 to FR-13 |
| Uploads | Three-step upload wizard, open licences only, file type checked from the bytes, 50 MB limit, photo location data removed, owner edit and delete | FR-14, FR-15, NFR-13 |
| Moderation | Review queue for administrators with approve and reject (with a reason) | FR-17 |
| API | `GET /api/v1/items` and `/api/v1/items/{id}`, see [docs/API.md](docs/API.md) | FR-28 |

## Project structure

```
src/
  app/                 Pages and API routes (Next.js App Router)
    (auth)/            Log in, register, confirm email, reset password + server actions
    search/, library/  Search and category browsing
    items/[slug]/      Item page, file viewer and download routes, edit form
    upload/            Upload wizard
    admin/review/      Moderation queue
    api/v1/            Public REST API (JSON, RFC 9457 errors)
    healthz/           Health check for monitoring
  components/          Shared UI components
  db/                  Drizzle schema, client and SQL migrations
  lib/                 Shared code; lib/server/ is server-only (auth, sessions, items, storage, rate limits)
  proxy.ts             Runs before each request: security headers and access rules
scripts/               Demo data (db:seed) and the standalone start script
tests/                 Vitest unit and integration tests
e2e/                   Playwright browser and accessibility tests
deploy/                Production Docker Compose, Caddy config
docs/                  Deployment guide
```

## Security at a glance

- Passwords hashed with **Argon2id**; log-in limited to 5 failures per 15 minutes; generic error messages.
- **Server-side sessions**: the cookie holds a random token (HttpOnly, SameSite=Lax, Secure over HTTPS), and only its SHA-256 hash is stored.
- Email confirmation and password-reset links are **single-use and time-limited**, also stored only as hashes.
- **Strict Content Security Policy** with per-request nonces, HSTS, and no framing.
- **Deny by default**: any page not listed as public in `src/lib/access.ts` needs a log-in, and every protected page re-checks the user on the server.
- Append-only **audit log** in the database.
- **Uploads**: type detected from the file's bytes (never its name), no HTML or SVG, stored outside the web root under their SHA-256 hash; images lose EXIF/GPS data; files are served with `nosniff` and a sandboxing CSP.

## Deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) to put OpenArchive on your own domain with HTTPS.

## Team workflow

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: each member works on their own branch, every feature goes to `main` through a reviewed pull request, and CI must pass.

## Requirements traceability

Functional (FR-01 to FR-31) and non-functional (NFR-01 to NFR-20) requirements come from the proposal's SRS. Code comments, tests, commits and pull requests reference the IDs, for example `feat(auth): email verification (FR-01)`.
