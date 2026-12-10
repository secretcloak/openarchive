/**
 * OpenAPI 3.1 description of the public API at /api/v1 (FR-28).
 *
 * This file is the single source for the machine-readable spec (/api/v1/openapi.json) and the
 * human-readable reference (/developers), so the two can never disagree. tests/openapi.test.ts
 * checks that the document is valid, that every route under src/app/api/v1 is described, and
 * that real responses match the schemas below.
 */
import { CAPTURE_STATUSES, ITEM_TYPES } from '@/db/schema';
import { LICENSES, SORTS } from './library';
import { LINK_CHECK_MAX } from './link-extract';
import { CITATION_STYLES } from './citation';

export const API_RATE_LIMIT = 120; // requests per minute per IP, enforced in src/lib/server/api.ts

type Json = Record<string, unknown>;
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const nullable = (type: string, extra: Json = {}) => ({ type: [type, 'null'], ...extra });
const json = (schema: Json, example?: unknown) => ({ 'application/json': { schema, ...(example === undefined ? {} : { example }) } });
const problemRef = (name: string) => ({ $ref: `#/components/responses/${name}` });

const EXAMPLE_ITEM = {
  id: 'sonnet-18-shall-i-compare-thee-to-a-summers-day-1a2b3c',
  title: 'Sonnet 18: Shall I compare thee to a summer’s day?',
  creator: 'William Shakespeare',
  type: 'texts',
  year: 1609,
  license: { id: 'public-domain', name: 'Public Domain', url: 'https://creativecommons.org/publicdomain/mark/1.0/' },
  mime: 'text/plain',
  views: 412,
  downloads: 69,
  uploader: 'admin',
  published_at: '2026-11-27T09:00:00.000Z',
  url: 'https://openarchive.example/items/sonnet-18-shall-i-compare-thee-to-a-summers-day-1a2b3c',
  download_url: 'https://openarchive.example/items/sonnet-18-shall-i-compare-thee-to-a-summers-day-1a2b3c/download',
};

const EXAMPLE_SNAPSHOT = {
  id: 42,
  url: 'https://example.org/',
  captured_at: '2026-12-06T10:05:31.175Z',
  http_status: 200,
  title: 'Example Domain',
  size_bytes: 18734,
  replay_url: 'https://openarchive.example/archive/20261206100531/https://example.org/',
  screenshot_url: 'https://openarchive.example/replay/42/res/9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
};

const EXAMPLE_CAPTURE = {
  id: 7,
  url: 'https://example.org/',
  status: 'queued',
  error: null,
  attempts: 0,
  created_at: '2026-12-08T09:00:00.000Z',
  finished_at: null,
  snapshot: null,
};

const formatParam = {
  name: 'format', in: 'query',
  description: 'Return one style on its own instead of JSON: `apa`, `mla`, `chicago` and `ieee` as plain text, `bibtex` and `ris` as a file to import into a reference manager (Zotero, EndNote, Mendeley, LaTeX).',
  schema: { type: 'string', enum: [...CITATION_STYLES] },
};

const citationResponses = (example: unknown) => ({
  '200': {
    description: 'Every style as JSON, or the one asked for with `format`. APA, MLA, Chicago and IEEE come as plain `text` and as `html` with the title in italics.',
    headers: { 'Cache-Control': { schema: { type: 'string' }, description: '`public, max-age=60`' } },
    content: {
      ...json(ref('Citations'), example),
      'text/plain': { schema: { type: 'string' } },
      'application/x-bibtex': { schema: { type: 'string' } },
      'application/x-research-info-systems': { schema: { type: 'string' } },
    },
  },
  '400': problemRef('BadRequest'),
  '404': problemRef('NotFound'),
  '429': problemRef('TooManyRequests'),
});

const idParam = (name: string, description: string, schema: Json) => ({ name, in: 'path', required: true, description, schema });

/** Builds the OpenAPI document. `baseUrl` is the site's public address (APP_URL). */
export function openApiDocument(baseUrl: string, version: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'OpenArchive API',
      version,
      summary: 'Search the library, read the web archive and check links.',
      description: [
        'A JSON API for published library items and the web archive. Everything is read-only except starting a capture and checking links.',
        '',
        `No key is needed. Read-only responses allow cross-origin requests (\`Access-Control-Allow-Origin: *\`). Each IP may make **${API_RATE_LIMIT} requests per minute**; over the limit you get \`429\` with a \`Retry-After\` header.`,
        '',
        'Errors use [RFC 9457 problem details](https://www.rfc-editor.org/rfc/rfc9457) with `Content-Type: application/problem+json`.',
      ].join('\n'),
      license: { name: 'MIT', identifier: 'MIT' },
    },
    servers: [{ url: `${baseUrl}/api/v1`, description: 'This site' }],
    tags: [
      { name: 'Library', description: 'Published books, recordings, films, images and software.' },
      { name: 'Web archive', description: 'Archived copies of web pages, and requests to archive new ones.' },
      { name: 'Link Doctor', description: 'Check links and find their nearest archived copy.' },
      { name: 'About the API', description: 'The API root and this specification.' },
    ],
    paths: {
      '/': {
        get: {
          operationId: 'getApiRoot',
          tags: ['About the API'],
          summary: 'List the endpoints',
          description: 'A small index of the endpoints, with the build version and where to find this specification.',
          responses: {
            '200': { description: 'The API index.', content: json(ref('ApiRoot')) },
          },
        },
      },
      '/openapi.json': {
        get: {
          operationId: 'getOpenApi',
          tags: ['About the API'],
          summary: 'Get this specification',
          description: 'This document, in OpenAPI 3.1 format. Load it into Postman, Insomnia or a code generator.',
          responses: {
            '200': { description: 'The OpenAPI document.', content: { 'application/json': { schema: { type: 'object' } } } },
          },
        },
      },
      '/items': {
        get: {
          operationId: 'searchItems',
          tags: ['Library'],
          summary: 'Search published items',
          description: 'Searches and lists published items. Takes the same parameters as the search page, so any search address on the site works here too.',
          parameters: [
            { name: 'q', in: 'query', description: 'Keywords. Supports `"exact phrases"`, `-excluded` words and `OR`. Small typos are forgiven.', schema: { type: 'string', maxLength: 200 }, example: 'sonnet' },
            { name: 'type', in: 'query', description: 'Kind of item.', schema: { type: 'string', enum: [...ITEM_TYPES] }, example: 'texts' },
            { name: 'language', in: 'query', description: 'Language code, for example `en`, `ur` or `fr`.', schema: { type: 'string' } },
            { name: 'license', in: 'query', description: 'Licence id.', schema: { type: 'string', enum: LICENSES.map((l) => l.id) } },
            { name: 'tag', in: 'query', description: 'One tag, for example `poetry`.', schema: { type: 'string' } },
            { name: 'year_from', in: 'query', description: 'Earliest year (inclusive).', schema: { type: 'integer' } },
            { name: 'year_to', in: 'query', description: 'Latest year (inclusive).', schema: { type: 'integer' } },
            { name: 'sort', in: 'query', description: 'Order. `relevance` is the default with `q`, `newest` otherwise.', schema: { type: 'string', enum: Object.keys(SORTS) } },
            { name: 'page', in: 'query', description: 'Page number, from 1.', schema: { type: 'integer', minimum: 1, default: 1 } },
            { name: 'limit', in: 'query', description: 'Items per page.', schema: { type: 'integer', minimum: 1, maximum: 100, default: 24 }, example: 5 },
          ],
          responses: {
            '200': {
              description: 'One page of results. `links.next` and `links.prev` appear when there are more pages.',
              headers: { 'Cache-Control': { schema: { type: 'string' }, description: '`public, max-age=60`' } },
              content: json(ref('ItemList'), {
                data: [EXAMPLE_ITEM],
                meta: { total: 1, page: 1, pages: 1, limit: 5 },
                links: { self: 'https://openarchive.example/api/v1/items?q=sonnet&type=texts&limit=5' },
              }),
            },
            '429': problemRef('TooManyRequests'),
          },
        },
      },
      '/items/{id}': {
        get: {
          operationId: 'getItem',
          tags: ['Library'],
          summary: 'Get one item',
          description: 'One published item, with its description, tags and the SHA-256 fingerprint of its file. Compare the fingerprint with `curl -sL "$download_url" | sha256sum` to check a download. Pending or removed items answer `404`.',
          parameters: [idParam('id', 'The item id (its address on the site).', { type: 'string' })],
          responses: {
            '200': {
              description: 'The item.',
              content: json(
                { type: 'object', required: ['data'], properties: { data: ref('ItemDetail') } },
                { data: { ...EXAMPLE_ITEM, description: 'The most famous of the 154 sonnets.', language: 'en', tags: ['poetry', 'sonnets'], sha256: 'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9', size_bytes: 650 } },
              ),
            },
            '404': problemRef('NotFound'),
            '429': problemRef('TooManyRequests'),
          },
        },
      },
      '/items/{id}/citation': {
        get: {
          operationId: 'citeItem',
          tags: ['Library'],
          summary: 'Cite an item',
          description: 'Ready-made citations of a published item in APA 7, MLA 9, Chicago, IEEE, BibTeX and RIS, with its permanent address and today’s date as the access date.',
          parameters: [idParam('id', 'The item id (its address on the site).', { type: 'string' }), formatParam],
          responses: citationResponses({
            data: {
              url: EXAMPLE_ITEM.url,
              accessed: '2026-12-10',
              citations: {
                apa: { text: `Shakespeare, W. (1609). Sonnet 18: Shall I compare thee to a summer’s day? [Text]. OpenArchive. ${EXAMPLE_ITEM.url}`, html: `Shakespeare, W. (1609). <i>Sonnet 18: Shall I compare thee to a summer’s day?</i> [Text]. OpenArchive. ${EXAMPLE_ITEM.url}` },
                mla: { text: '…', html: '…' },
                chicago: { text: '…', html: '…' },
                ieee: { text: '…', html: '…' },
                bibtex: { text: '@misc{shakespeare1609sonnet, …}' },
                ris: { text: 'TY  - BOOK\r\n…' },
              },
            },
          }),
        },
      },
      '/snapshots': {
        get: {
          operationId: 'listSnapshots',
          tags: ['Web archive'],
          summary: 'List the copies of a page',
          description: 'Every archived copy of one web address, oldest first. The address is matched loosely: `http` and `https`, `www.` and a trailing `/` on the root all count as the same page.',
          parameters: [{ name: 'url', in: 'query', required: true, description: 'The page address.', schema: { type: 'string' }, example: 'https://example.org/' }],
          responses: {
            '200': { description: 'The copies.', content: json(ref('SnapshotList'), { url: 'https://example.org/', data: [EXAMPLE_SNAPSHOT], meta: { total: 1 } }) },
            '400': problemRef('BadRequest'),
            '429': problemRef('TooManyRequests'),
          },
        },
      },
      '/snapshots/{id}': {
        get: {
          operationId: 'getSnapshot',
          tags: ['Web archive'],
          summary: 'Get one copy',
          description: 'One archived copy with its final address after redirects and the list of saved files, each with its SHA-256 fingerprint.',
          parameters: [idParam('id', 'The copy id.', { type: 'integer' })],
          responses: {
            '200': {
              description: 'The copy.',
              content: json(
                { type: 'object', required: ['data'], properties: { data: ref('SnapshotDetail') } },
                {
                  data: {
                    ...EXAMPLE_SNAPSHOT,
                    final_url: 'https://example.org/',
                    html_sha256: '3f0c8a2e5d1b7f9c4a6e8d0b2f4a6c8e0d2b4f6a8c0e2d4b6f8a0c2e4d6b8f0a',
                    files: [{ url: 'https://example.org/style.css', sha256: 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90', mime: 'text/css', size_bytes: 1204 }],
                  },
                },
              ),
            },
            '404': problemRef('NotFound'),
            '429': problemRef('TooManyRequests'),
          },
        },
      },
      '/snapshots/{id}/citation': {
        get: {
          operationId: 'citeSnapshot',
          tags: ['Web archive'],
          summary: 'Cite a copy',
          description: 'Ready-made citations of an archived copy in APA 7, MLA 9, Chicago, IEEE, BibTeX and RIS. They point at the copy’s permanent address and give the date it was captured, so readers see the page as you did.',
          parameters: [idParam('id', 'The copy id.', { type: 'integer' }), formatParam],
          responses: citationResponses({
            data: {
              url: EXAMPLE_SNAPSHOT.replay_url,
              accessed: '2026-12-10',
              captured_at: EXAMPLE_SNAPSHOT.captured_at,
              original_url: EXAMPLE_SNAPSHOT.url,
              citations: {
                apa: { text: `example.org. (n.d.). Example Domain. Retrieved December 6, 2026, from ${EXAMPLE_SNAPSHOT.replay_url}`, html: `example.org. (n.d.). <i>Example Domain.</i> Retrieved December 6, 2026, from ${EXAMPLE_SNAPSHOT.replay_url}` },
                mla: { text: '…', html: '…' },
                chicago: { text: '…', html: '…' },
                ieee: { text: '…', html: '…' },
                bibtex: { text: '@misc{example2026example, …}' },
                ris: { text: 'TY  - ELEC\r\n…' },
              },
            },
          }),
        },
      },
      '/snapshots/{id}/diff': {
        get: {
          operationId: 'diffSnapshots',
          tags: ['Web archive'],
          summary: 'Compare two copies',
          description: 'Word-level comparison of the visible text of two copies of the same page. The order of the ids does not matter.',
          parameters: [
            idParam('id', 'One copy id.', { type: 'integer' }),
            { name: 'to', in: 'query', required: true, description: 'The other copy id.', schema: { type: 'integer' } },
          ],
          responses: {
            '200': {
              description: 'What changed from the older copy to the newer one.',
              content: json(ref('SnapshotDiff'), {
                older: { ...EXAMPLE_SNAPSHOT, id: 41, captured_at: '2026-11-01T08:00:00.000Z' },
                newer: EXAMPLE_SNAPSHOT,
                summary: { words_added: 1, words_removed: 1, truncated: false },
                changes: [{ type: 'removed', text: 'pears' }, { type: 'added', text: 'plums' }],
              }),
            },
            '404': problemRef('NotFound'),
            '429': problemRef('TooManyRequests'),
          },
        },
      },
      '/captures': {
        post: {
          operationId: 'createCapture',
          tags: ['Web archive'],
          summary: 'Archive a page',
          description: 'Queues a page to be archived. Needs a signed-in session cookie and, when the browser sends one, this site’s own `Origin`; it is meant for the site’s own pages and scripts. Members can archive 10 pages a day, administrators 200. If the same address was queued or saved in the last 10 minutes you get that job back with `reused: true`.',
          security: [{ sessionCookie: [] }],
          requestBody: {
            required: true,
            content: json({ type: 'object', required: ['url'], properties: { url: { type: 'string', description: 'A public http(s) address.' } }, additionalProperties: false }, { url: 'https://example.org/' }),
          },
          responses: {
            '202': {
              description: 'The job was queued. Follow it at `links.self` or `links.events`.',
              headers: { Location: { schema: { type: 'string' }, description: 'The job’s address.' } },
              content: json(ref('CaptureCreated'), {
                ...EXAMPLE_CAPTURE,
                reused: false,
                links: { self: '/api/v1/captures/7', events: '/api/v1/captures/7/events', page: '/archive/captures/7' },
              }),
            },
            '401': problemRef('Unauthorized'),
            '403': problemRef('Forbidden'),
            '415': problemRef('UnsupportedMediaType'),
            '422': problemRef('UnprocessableContent'),
            '429': problemRef('TooManyRequests'),
          },
        },
      },
      '/captures/{id}': {
        get: {
          operationId: 'getCapture',
          tags: ['Web archive'],
          summary: 'Check a capture job',
          description: 'Status of one of your own capture jobs: `queued`, `processing`, `done` (with `snapshot`) or `failed` (with `error`). Failed attempts are retried up to 3 times unless the failure is permanent, such as a robots.txt block.',
          security: [{ sessionCookie: [] }],
          parameters: [idParam('id', 'The job id.', { type: 'integer' })],
          responses: {
            '200': { description: 'The job.', content: json(ref('Capture'), EXAMPLE_CAPTURE) },
            '404': problemRef('NotFound'),
          },
        },
      },
      '/captures/{id}/events': {
        get: {
          operationId: 'followCapture',
          tags: ['Web archive'],
          summary: 'Follow a capture job live',
          description: 'The same status as a [server-sent event](https://developer.mozilla.org/docs/Web/API/Server-sent_events) stream: one `status` event, holding a `Capture`, each time the job changes. The stream ends when the job is `done` or `failed`, or after two minutes.',
          security: [{ sessionCookie: [] }],
          parameters: [idParam('id', 'The job id.', { type: 'integer' })],
          responses: {
            '200': {
              description: 'An event stream.',
              content: { 'text/event-stream': { schema: { type: 'string' }, example: 'event: status\ndata: {"id":7,"status":"processing",…}\n\n' } },
            },
            '404': problemRef('NotFound'),
          },
        },
      },
      '/link-check': {
        post: {
          operationId: 'checkLinks',
          tags: ['Link Doctor'],
          summary: 'Check links',
          description: `Checks up to ${LINK_CHECK_MAX} links and finds the archived copy of each closest to a date. Send either a list of addresses or free text; links, \`www.\` addresses and \`doi:\` identifiers are picked out of it. Visitors can run 10 checks an hour, signed-in members 30.`,
          requestBody: {
            required: true,
            content: json(
              {
                type: 'object',
                properties: {
                  urls: { type: 'array', items: { type: 'string' }, description: 'Addresses to check.' },
                  text: { type: 'string', description: 'Free text to pick links from (used when `urls` is missing).', maxLength: 100_000 },
                  at: { type: 'string', format: 'date', description: 'Find copies closest to this date. Defaults to now.' },
                },
              },
              { urls: ['https://example.org/report', 'https://gone.example.net/page'], at: '2024-05-01' },
            ),
          },
          responses: {
            '200': {
              description: 'One result per distinct link, in the order they appeared.',
              content: json(ref('LinkCheckResult'), {
                at: '2024-05-01T00:00:00.000Z',
                count: 2,
                results: [
                  { url: 'https://example.org/report', status: 'ok', httpStatus: 200, finalUrl: null, note: null, copy: { capturedAt: '2024-04-28T12:00:00.000Z', href: '/archive/20240428120000/https://example.org/report', count: 3 } },
                  { url: 'https://gone.example.net/page', status: 'broken', httpStatus: null, finalUrl: null, note: 'The site’s address no longer exists.', copy: null },
                ],
              }),
            },
            '415': problemRef('UnsupportedMediaType'),
            '422': problemRef('UnprocessableContent'),
            '429': problemRef('TooManyRequests'),
          },
        },
      },
    },
    components: {
      securitySchemes: {
        sessionCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: '__Host-oa_session',
          description: 'The session cookie set when you log in on the site (named `oa_session` on plain-HTTP development servers).',
        },
      },
      responses: {
        BadRequest: { description: 'A required parameter is missing or malformed.', content: { 'application/problem+json': { schema: ref('Problem') } } },
        Unauthorized: { description: 'You need to log in.', content: { 'application/problem+json': { schema: ref('Problem') } } },
        Forbidden: { description: 'Not allowed, for example a cross-site request or a site that asked not to be archived.', content: { 'application/problem+json': { schema: ref('Problem') } } },
        NotFound: { description: 'Nothing with this id is visible to you.', content: { 'application/problem+json': { schema: ref('Problem') } } },
        UnsupportedMediaType: { description: 'The body must be JSON.', content: { 'application/problem+json': { schema: ref('Problem') } } },
        UnprocessableContent: { description: 'The request was understood but cannot be done, for example a private address or no links found.', content: { 'application/problem+json': { schema: ref('Problem') } } },
        TooManyRequests: {
          description: 'A rate limit or daily quota was reached.',
          headers: { 'Retry-After': { schema: { type: 'integer' }, description: 'Seconds to wait before trying again.' } },
          content: { 'application/problem+json': { schema: ref('Problem'), example: { type: 'about:blank', title: 'Too Many Requests', status: 429, detail: `The API allows ${API_RATE_LIMIT} requests per minute.`, instance: '/api/v1/items' } } },
        },
      },
      schemas: {
        Problem: {
          type: 'object',
          description: 'An RFC 9457 problem details object.',
          required: ['type', 'title', 'status'],
          properties: {
            type: { type: 'string', example: 'about:blank' },
            title: { type: 'string', example: 'Not Found' },
            status: { type: 'integer', example: 404 },
            detail: { type: 'string', example: 'No published item with this id.' },
            instance: { type: 'string', example: '/api/v1/items/nope' },
          },
        },
        ApiRoot: {
          type: 'object',
          required: ['name', 'version', 'build', 'endpoints', 'documentation', 'openapi'],
          properties: {
            name: { type: 'string' },
            version: { type: 'string' },
            build: { type: 'string' },
            endpoints: { type: 'object', additionalProperties: { type: 'string' } },
            documentation: { type: 'string', format: 'uri' },
            openapi: { type: 'string', format: 'uri' },
          },
        },
        License: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string' }, name: { type: 'string' }, url: { type: 'string', format: 'uri' } },
        },
        Item: {
          type: 'object',
          required: ['id', 'title', 'creator', 'type', 'year', 'license', 'mime', 'views', 'downloads', 'uploader', 'published_at', 'url', 'download_url'],
          properties: {
            id: { type: 'string', description: 'Stable id, also the item’s address on the site.' },
            title: { type: 'string' },
            creator: nullable('string'),
            type: { type: 'string', enum: [...ITEM_TYPES] },
            year: nullable('integer'),
            license: ref('License'),
            mime: { type: 'string' },
            views: { type: 'integer', minimum: 0 },
            downloads: { type: 'integer', minimum: 0 },
            uploader: nullable('string'),
            published_at: nullable('string', { format: 'date-time' }),
            url: { type: 'string', format: 'uri' },
            download_url: { type: 'string', format: 'uri' },
          },
        },
        Citations: {
          type: 'object',
          required: ['data'],
          properties: {
            data: {
              type: 'object',
              required: ['url', 'accessed', 'citations'],
              properties: {
                url: { type: 'string', format: 'uri', description: 'The permanent address the citations point to.' },
                accessed: { type: 'string', format: 'date', description: 'Access date used in the citations (today, UTC).' },
                captured_at: { type: 'string', format: 'date-time', description: 'Archived copies only: when the copy was made.' },
                original_url: { type: 'string', description: 'Archived copies only: the address that was archived.' },
                citations: {
                  type: 'object',
                  required: [...CITATION_STYLES],
                  properties: Object.fromEntries(CITATION_STYLES.map((s) => [s, s === 'bibtex' || s === 'ris'
                    ? { type: 'object', required: ['text'], properties: { text: { type: 'string' } } }
                    : { type: 'object', required: ['text', 'html'], properties: { text: { type: 'string' }, html: { type: 'string' } } }])),
                },
              },
            },
          },
        },
        ItemDetail: {
          allOf: [
            ref('Item'),
            {
              type: 'object',
              required: ['language', 'tags', 'sha256', 'size_bytes'],
              properties: {
                description: { type: 'string' },
                language: { type: 'string' },
                tags: { type: 'array', items: { type: 'string' } },
                sha256: { type: 'string', pattern: '^[0-9a-f]{64}$' },
                size_bytes: { type: 'integer', minimum: 0 },
              },
            },
          ],
        },
        ItemList: {
          type: 'object',
          required: ['data', 'meta', 'links'],
          properties: {
            data: { type: 'array', items: ref('Item') },
            meta: {
              type: 'object',
              required: ['total', 'page', 'pages', 'limit'],
              properties: { total: { type: 'integer' }, page: { type: 'integer' }, pages: { type: 'integer' }, limit: { type: 'integer' } },
            },
            links: {
              type: 'object',
              required: ['self'],
              properties: { self: { type: 'string', format: 'uri' }, prev: { type: 'string', format: 'uri' }, next: { type: 'string', format: 'uri' } },
            },
          },
        },
        Snapshot: {
          type: 'object',
          required: ['id', 'url', 'captured_at', 'http_status', 'title', 'size_bytes', 'replay_url', 'screenshot_url'],
          properties: {
            id: { type: 'integer' },
            url: { type: 'string' },
            captured_at: { type: 'string', format: 'date-time' },
            http_status: { type: 'integer' },
            title: nullable('string'),
            size_bytes: { type: 'integer', minimum: 0 },
            replay_url: { type: 'string', format: 'uri', description: 'Where to view the copy on the site.' },
            screenshot_url: nullable('string', { format: 'uri' }),
          },
        },
        SnapshotDetail: {
          allOf: [
            ref('Snapshot'),
            {
              type: 'object',
              required: ['final_url', 'html_sha256', 'files'],
              properties: {
                final_url: { type: 'string', description: 'The address after redirects.' },
                html_sha256: { type: 'string', pattern: '^[0-9a-f]{64}$' },
                files: {
                  type: 'array',
                  items: {
                    type: 'object',
                    required: ['url', 'sha256', 'mime', 'size_bytes'],
                    properties: { url: { type: 'string' }, sha256: { type: 'string', pattern: '^[0-9a-f]{64}$' }, mime: { type: 'string' }, size_bytes: { type: 'integer' } },
                  },
                },
              },
            },
          ],
        },
        SnapshotList: {
          type: 'object',
          required: ['url', 'data', 'meta'],
          properties: {
            url: { type: 'string', description: 'The address, normalised.' },
            data: { type: 'array', items: ref('Snapshot') },
            meta: { type: 'object', required: ['total'], properties: { total: { type: 'integer' } } },
          },
        },
        SnapshotDiff: {
          type: 'object',
          required: ['older', 'newer', 'summary', 'changes'],
          properties: {
            older: ref('Snapshot'),
            newer: ref('Snapshot'),
            summary: {
              type: 'object',
              required: ['words_added', 'words_removed', 'truncated'],
              properties: { words_added: { type: 'integer' }, words_removed: { type: 'integer' }, truncated: { type: 'boolean', description: 'True when very long pages were cut before comparing.' } },
            },
            changes: {
              type: 'array',
              items: { type: 'object', required: ['type', 'text'], properties: { type: { type: 'string', enum: ['added', 'removed'] }, text: { type: 'string' } } },
            },
          },
        },
        Capture: {
          type: 'object',
          required: ['id', 'url', 'status', 'error', 'attempts', 'created_at', 'finished_at', 'snapshot'],
          properties: {
            id: { type: 'integer' },
            url: { type: 'string' },
            status: { type: 'string', enum: [...CAPTURE_STATUSES] },
            error: nullable('string', { description: 'Why the last attempt failed.' }),
            attempts: { type: 'integer', minimum: 0 },
            created_at: { type: 'string', format: 'date-time' },
            finished_at: nullable('string', { format: 'date-time' }),
            snapshot: {
              oneOf: [
                { type: 'null' },
                {
                  type: 'object',
                  required: ['id', 'captured_at', 'title', 'http_status', 'replay_url'],
                  properties: { id: { type: 'integer' }, captured_at: { type: 'string', format: 'date-time' }, title: nullable('string'), http_status: { type: 'integer' }, replay_url: { type: 'string' } },
                },
              ],
            },
          },
        },
        CaptureCreated: {
          allOf: [
            ref('Capture'),
            {
              type: 'object',
              required: ['reused', 'links'],
              properties: {
                reused: { type: 'boolean', description: 'True when an existing recent job was returned instead of a new one.' },
                links: {
                  type: 'object',
                  required: ['self', 'events', 'page'],
                  properties: { self: { type: 'string' }, events: { type: 'string' }, page: { type: 'string' } },
                },
              },
            },
          ],
        },
        LinkCheckResult: {
          type: 'object',
          required: ['at', 'count', 'results'],
          properties: {
            at: { type: 'string', format: 'date-time' },
            count: { type: 'integer' },
            results: {
              type: 'array',
              items: {
                type: 'object',
                required: ['url', 'status', 'httpStatus', 'finalUrl', 'note', 'copy'],
                properties: {
                  url: { type: 'string' },
                  status: { type: 'string', enum: ['ok', 'moved', 'broken', 'unreachable', 'restricted', 'invalid'] },
                  httpStatus: nullable('integer'),
                  finalUrl: nullable('string', { description: 'Where the link leads after redirects, when it moved.' }),
                  note: nullable('string', { description: 'A plain-language explanation.' }),
                  copy: {
                    oneOf: [
                      { type: 'null' },
                      {
                        type: 'object',
                        required: ['capturedAt', 'href', 'count'],
                        properties: { capturedAt: { type: 'string', format: 'date-time' }, href: { type: 'string' }, count: { type: 'integer' } },
                      },
                    ],
                  },
                },
              },
            },
          },
        },
      },
    },
  };
}

export type OpenApiDocument = ReturnType<typeof openApiDocument>;
