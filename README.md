# OpenArchive

> Keep knowledge alive: every link preserved, every source verifiable.

OpenArchive is a free digital library and web archive inspired by the Internet Archive. It brings together a **Digital Library** of openly licensed texts, audio, video, images and software, and a **Web Archive** that saves dated snapshots of public web pages. A trust layer connects both: licence badges, SHA-256 fingerprints and one-click citations.

Course 313 Web Engineering group project by team **Folk Valley**: Luqman Shahzad (team lead) and Ahmed Ali.

## Tech stack

| Tier | Technology |
| --- | --- |
| Presentation | Server-rendered HTML5 (EJS) + CSS3, progressive-enhancement JavaScript, PWA |
| Application | Node.js 22 LTS, Express 5, REST API at `/api/v1`, pg-boss job queue, Playwright capture worker |
| Data | PostgreSQL 16 (relational data, full-text search, job queue), content-addressed file store (SHA-256) |
| Quality | Jest + Supertest, ESLint, GitHub Actions CI, Docker Compose |

## Getting started

### With Docker (one command)

```bash
docker compose up --build
```

Then open http://localhost:3000. The app runs database migrations on start.

### Without Docker

Requires Node.js 22+ and PostgreSQL 16.

```bash
cp .env.example .env        # then edit DATABASE_URL if needed
npm install
npm run migrate
npm run dev                 # http://localhost:3000
```

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the web server with auto-reload |
| `npm run worker` | Start the background worker (captures, scheduled jobs) |
| `npm run migrate` | Apply database migrations in `src/db/migrations` |
| `npm test` | Run tests with coverage |
| `npm run lint` | Lint the code |

## Project structure

```
src/
  app.js            Express app setup (middleware, routes)
  server.js         HTTP server entry point
  config.js         Configuration from environment variables
  db/               Connection pool, migration runner, SQL migrations
  middleware/       Security headers, error handling (RFC 9457)
  routes/           Page routes and the /api/v1 REST API
  services/         Business logic (auth, items, search, capture…)
  views/            EJS layouts, partials and pages
  public/           CSS, client JavaScript, images
  worker/           Background jobs (capture worker, scheduler)
tests/              Jest + Supertest tests
docs/               OpenAPI spec and project documents
```

## Team workflow

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: `main` is protected, each member works on their own branch, and every feature is merged through a reviewed pull request with green CI.

## Requirements traceability

Functional (FR-01 to FR-31) and non-functional (NFR-01 to NFR-20) requirements come from the proposal's SRS. Reference the requirement IDs in commit messages and pull requests, for example `feat(auth): email verification (FR-01)`.
