/**
 * FR-28: the OpenAPI document is valid, covers every API route, and matches what the
 * endpoints really return.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { Validator } from '@seriousme/openapi-schema-validator';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { db, schema } from '@/db';
import { openApiDocument } from '@/lib/openapi';
import { normalizeUrl } from '@/lib/archive-url';
import { createSession } from '@/lib/server/session';
import { GET as apiRoot } from '@/app/api/v1/route';
import { GET as openapiRoute } from '@/app/api/v1/openapi.json/route';
import { GET as itemsRoute } from '@/app/api/v1/items/route';
import { GET as itemRoute } from '@/app/api/v1/items/[slug]/route';
import { GET as snapshotsRoute } from '@/app/api/v1/snapshots/route';
import { GET as snapshotRoute } from '@/app/api/v1/snapshots/[id]/route';
import { GET as diffRoute } from '@/app/api/v1/snapshots/[id]/diff/route';
import { GET as itemCitationRoute } from '@/app/api/v1/items/[slug]/citation/route';
import { GET as snapshotCitationRoute } from '@/app/api/v1/snapshots/[id]/citation/route';
import { POST as createCaptureRoute } from '@/app/api/v1/captures/route';
import { GET as captureRoute } from '@/app/api/v1/captures/[id]/route';
import { POST as linkCheckRoute } from '@/app/api/v1/link-check/route';
import { jar } from './helpers/setup';
import { resetDb } from './helpers/db';

const doc = openApiDocument('http://localhost:3000', '0.0.0-test');
const API_DIR = path.join(__dirname, '../src/app/api/v1');

/** Every route file under src/app/api/v1 as [OpenAPI path, exported methods]. */
function routeFiles(dir = API_DIR, prefix = ''): [string, string[]][] {
  const out: [string, string[]][] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name.startsWith('[...')) continue; // the catch-all 404
      const seg = name.startsWith('[') ? `{${name === '[slug]' ? 'id' : name.slice(1, -1)}}` : name;
      out.push(...routeFiles(full, `${prefix}/${seg}`));
    } else if (name === 'route.ts') {
      const src = readFileSync(full, 'utf8');
      const methods = [...src.matchAll(/export (?:async )?function (GET|POST|PUT|PATCH|DELETE)\b/g)].map((m) => m[1].toLowerCase());
      out.push([prefix || '/', methods]);
    }
  }
  return out;
}

const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema({ $id: 'spec', components: doc.components } as object);
function expectMatches(schemaName: string, body: unknown) {
  const validate = ajv.compile({ $ref: `spec#/components/schemas/${schemaName}` });
  const ok = validate(body);
  expect(ok ? [] : validate.errors).toEqual([]);
}

const ctx = <T extends object>(params: T) => ({ params: Promise.resolve(params) }) as never;

describe('OpenAPI document (FR-28)', () => {
  test('is a valid OpenAPI 3.1 document', async () => {
    const result = await new Validator().validate(structuredClone(doc) as unknown as Parameters<Validator["validate"]>[0]);
    expect(result.errors ?? []).toEqual([]);
    expect(result.valid).toBe(true);
  });

  test('describes every API route and method, and nothing that does not exist', () => {
    const fromFiles = Object.fromEntries(routeFiles().map(([p, m]) => [p, m.sort()]));
    const fromSpec = Object.fromEntries(Object.entries(doc.paths).map(([p, ops]) => [p, Object.keys(ops).sort()]));
    expect(fromSpec).toEqual(fromFiles);
  });

  test('every $ref points at a defined component', () => {
    const refs = [...JSON.stringify(doc).matchAll(/"\$ref":"#\/components\/(schemas|responses)\/(\w+)"/g)];
    expect(refs.length).toBeGreaterThan(10);
    for (const [, kind, name] of refs) expect(doc.components[kind as 'schemas'], `${kind}/${name}`).toHaveProperty(name);
  });

  test('every example in the document matches its own schema', () => {
    for (const [p, ops] of Object.entries(doc.paths)) {
      for (const [method, op] of Object.entries(ops) as [string, { responses: Record<string, { content?: Record<string, { schema?: object; example?: unknown }> }> }][]) {
        for (const [code, res] of Object.entries(op.responses)) {
          const media = res.content?.['application/json'];
          if (!media?.schema || media.example === undefined) continue;
          const validate = ajv.compile(rebase(media.schema));
          expect(validate(media.example) ? [] : [`${method} ${p} ${code}`, validate.errors]).toEqual([]);
        }
      }
    }
  });

  test('is served at /api/v1/openapi.json with this site as the server', async () => {
    const res = await openapiRoute(new Request('http://localhost/api/v1/openapi.json'));
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    const body = await res.json();
    expect(body.openapi).toBe('3.1.0');
    expect(body.servers[0].url).toBe('http://localhost:3000/api/v1');
  });

  test('the API root points to the spec and the reference page', async () => {
    const body = await apiRoot().json();
    expectMatches('ApiRoot', body);
    expect(body).toMatchObject({ openapi: 'http://localhost:3000/api/v1/openapi.json', documentation: 'http://localhost:3000/developers' });
  });
});

/** Rewrites local $refs in an inline schema so they resolve against the registered spec. */
function rebase(s: object): object {
  return JSON.parse(JSON.stringify(s).replace(/"#\/components\//g, '"spec#/components/'));
}

describe('real responses match the schemas', () => {
  const SHA = 'a'.repeat(64);
  let snapA = 0;
  let snapB = 0;

  beforeAll(() => {
    process.env.ARCHIVE_ALLOW_PRIVATE_FOR_TESTS = '';
  });

  beforeEach(async () => {
    await resetDb();
    jar.clear();
    const [owner] = await db.insert(schema.users).values({ username: 'maya', email: 'maya@example.org', passwordHash: 'x', status: 'active' }).returning();
    await db.insert(schema.resources).values({ sha256: SHA, mime: 'text/html', sizeBytes: 10, storagePath: 'x', refcount: 3 });
    await db.insert(schema.items).values([
      { slug: 'field-notes', ownerId: owner.id, title: 'Field Notes', creator: null, type: 'texts', license: 'cc0-1.0', status: 'approved', sha256: SHA, sizeBytes: 10, mime: 'text/plain', publishedAt: new Date(), tags: ['notes'] },
      { slug: 'old-songs', ownerId: owner.id, title: 'Old Songs', creator: 'Anon', type: 'audio', year: 1920, license: 'public-domain', status: 'approved', sha256: SHA, sizeBytes: 10, mime: 'audio/mpeg', publishedAt: new Date(), description: 'Folk songs.' },
    ]);
    const n = normalizeUrl('https://example.org/news')!;
    const rows = await db.insert(schema.snapshots).values([
      { url: n.url, urlKey: n.key, host: n.host, finalUrl: n.url, httpStatus: 200, title: null, htmlSha256: SHA, text: 'apples and pears', capturedAt: new Date('2025-01-01') },
      {
        url: n.url, urlKey: n.key, host: n.host, finalUrl: n.url, httpStatus: 200, title: 'News', htmlSha256: SHA, screenshotSha256: SHA, text: 'apples and plums',
        capturedAt: new Date('2025-06-01'), manifest: [{ url: 'https://example.org/a.css', sha256: SHA, mime: 'text/css', size: 10 }],
      },
    ]).returning({ id: schema.snapshots.id });
    [snapA, snapB] = rows.map((r) => r.id);
    await createSession(owner.id, 'vitest');
  });

  test('items: list and detail', async () => {
    const list = await (await itemsRoute(new Request('http://x/api/v1/items?limit=1'))).json();
    expectMatches('ItemList', list);
    expect(list.links.next).toBeDefined();
    const one = await (await itemRoute(new Request('http://x/api/v1/items/old-songs'), ctx({ slug: 'old-songs' }))).json();
    expectMatches('ItemDetail', one.data);
    const notes = await (await itemRoute(new Request('http://x/api/v1/items/field-notes'), ctx({ slug: 'field-notes' }))).json();
    expectMatches('ItemDetail', notes.data);
  });

  test('snapshots: list, detail and diff', async () => {
    expectMatches('SnapshotList', await (await snapshotsRoute(new Request('http://x/api/v1/snapshots?url=example.org/news'))).json());
    expectMatches('SnapshotDetail', (await (await snapshotRoute(new Request('http://x'), ctx({ id: String(snapB) }))).json()).data);
    const diff = await (await diffRoute(new Request(`http://x/api/v1/snapshots/${snapB}/diff?to=${snapA}`), ctx({ id: String(snapB) }))).json();
    expectMatches('SnapshotDiff', diff);
    expect(diff.summary).toMatchObject({ words_added: 1, words_removed: 1 });
  });

  test('citations: JSON, plain text and reference-manager files (FR-10)', async () => {
    const item = await itemCitationRoute(new Request('http://x/api/v1/items/old-songs/citation'), ctx({ slug: 'old-songs' }));
    const body = await item.json();
    expectMatches('Citations', body);
    expect(body.data.citations.apa.text).toMatch(/^Anon\. \(1920\)\. Old Songs \[Audio\]\. OpenArchive\. https?:\/\/.+\/items\/old-songs$/);
    expect(body.data.citations.apa.html).toContain('<i>Old Songs</i>');

    const snap = await (await snapshotCitationRoute(new Request('http://x'), ctx({ id: String(snapB) }))).json();
    expectMatches('Citations', snap);
    expect(snap.data.citations.mla.text).toContain('OpenArchive, 1 June 2025');

    const bib = await snapshotCitationRoute(new Request('http://x/?format=bibtex'), ctx({ id: String(snapA) }));
    expect(bib.headers.get('content-type')).toMatch(/^application\/x-bibtex/);
    expect(bib.headers.get('content-disposition')).toMatch(/attachment; filename="example2025\.bib"/);
    expect(await bib.text()).toMatch(/^@misc\{example2025,/);

    const ris = await itemCitationRoute(new Request('http://x/?format=ris'), ctx({ slug: 'field-notes' }));
    expect(ris.headers.get('content-type')).toMatch(/^application\/x-research-info-systems/);
    expect(await ris.text()).toMatch(/^TY {2}- BOOK\r\n/);

    const plain = await itemCitationRoute(new Request('http://x/?format=ieee'), ctx({ slug: 'old-songs' }));
    expect(plain.headers.get('content-type')).toMatch(/^text\/plain/);

    const bad = await itemCitationRoute(new Request('http://x/?format=harvard'), ctx({ slug: 'old-songs' }));
    expect(bad.status).toBe(400);
    expectMatches('Problem', await bad.json());
    expect((await itemCitationRoute(new Request('http://x'), ctx({ slug: 'nope' }))).status).toBe(404);
  });

  test('captures: create and read back', async () => {
    const res = await createCaptureRoute(new Request('http://localhost/api/v1/captures', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: 'https://example.org/new' }),
    }));
    expect(res.status).toBe(202);
    const created = await res.json();
    expectMatches('CaptureCreated', created);
    const read = await (await captureRoute(new Request('http://x'), ctx({ id: String(created.id) }))).json();
    expectMatches('Capture', read);
  });

  test('link check and problem details', async () => {
    const res = await linkCheckRoute(new Request('http://localhost/api/v1/link-check', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ urls: ['http://169.254.169.254/'] }),
    }));
    const body = await res.json();
    expectMatches('LinkCheckResult', body);
    expect(body.results[0].status).toBe('invalid');

    const missing = await itemRoute(new Request('http://x/api/v1/items/nope'), ctx({ slug: 'nope' }));
    expectMatches('Problem', await missing.json());
  });
});
