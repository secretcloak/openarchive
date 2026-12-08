import type { Metadata } from 'next';
import Link from 'next/link';
import pkg from '../../../package.json';
import CopyField from '@/components/CopyField';
import { API_RATE_LIMIT, openApiDocument } from '@/lib/openapi';
import { env } from '@/lib/server/env';
import Markdown from './Markdown';
import TryIt from './TryIt';
import { anchor, curlExample, endpoints, fields, refName, resolveResponse, typeLabel, type Endpoint, type Schema } from './spec-view';

/** Rendered per request so the examples show this deployment's own address (APP_URL). */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Developer API',
  description: 'Search the library, read the web archive and check links from your own code. Free JSON API with an OpenAPI 3.1 description, no key needed.',
  alternates: { canonical: '/developers' },
};

const STATUS_TEXT: Record<string, string> = {
  '200': 'OK', '202': 'Accepted', '400': 'Bad Request', '401': 'Unauthorized', '403': 'Forbidden', '404': 'Not Found',
  '415': 'Unsupported Media Type', '422': 'Unprocessable Content', '429': 'Too Many Requests',
};

function Fields({ schema, doc }: { schema: Schema; doc: ReturnType<typeof openApiDocument> }) {
  const list = fields(doc, schema);
  if (list.length === 0) return null;
  return (
    <div className="table-wrap">
      <table className="api-table">
        <thead><tr><th scope="col">Field</th><th scope="col">Type</th><th scope="col">Meaning</th></tr></thead>
        <tbody>
          {list.map((f) => (
            <tr key={f.name}>
              <td data-label="Field"><code>{f.name}</code>{f.required ? null : <span className="muted small"> optional</span>}</td>
              <td data-label="Type">
                {f.schema.$ref ? <a href={`#type-${refName(f.schema.$ref).toLowerCase()}`}>{typeLabel(f.schema)}</a> : typeLabel(f.schema)}
                {f.schema.enum && <div className="api-enum">{f.schema.enum.map((v) => <code key={String(v)}>{String(v)}</code>)}</div>}
              </td>
              <td data-label="Meaning"><Markdown as="span" text={f.schema.description} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EndpointSection({ e, doc, base }: { e: Endpoint; doc: ReturnType<typeof openApiDocument>; base: string }) {
  const { op } = e;
  const params = op.parameters ?? [];
  const body = op.requestBody?.content['application/json'];
  const success = Object.entries(op.responses).find(([code]) => code.startsWith('2'));
  const successContent = success ? Object.entries(success[1].content ?? {})[0] : undefined;
  const tryable = e.method === 'GET' && !op.security && e.path !== '/openapi.json';
  return (
    <section className="api-op" id={anchor(e)} aria-labelledby={`${anchor(e)}-title`}>
      <h3 id={`${anchor(e)}-title`}>{op.summary}</h3>
      <p className="api-sig">
        <span className={`method method-${e.method.toLowerCase()}`}>{e.method}</span>
        <code>/api/v1{e.path === '/' ? '' : e.path}</code>
        {op.security && <span className="badge badge-neutral">Signed in</span>}
      </p>
      <Markdown text={op.description} />

      {params.length > 0 && (
        <>
          <h4>Parameters</h4>
          <div className="table-wrap">
            <table className="api-table">
              <thead><tr><th scope="col">Name</th><th scope="col">In</th><th scope="col">Type</th><th scope="col">Meaning</th></tr></thead>
              <tbody>
                {params.map((p) => (
                  <tr key={p.name}>
                    <td data-label="Name"><code>{p.name}</code>{p.required && <span className="req" aria-label="required">*</span>}</td>
                    <td data-label="In">{p.in}</td>
                    <td data-label="Type">
                      {typeLabel(p.schema)}
                      {p.schema.enum && <div className="api-enum">{p.schema.enum.map((v) => <code key={String(v)}>{String(v)}</code>)}</div>}
                    </td>
                    <td data-label="Meaning"><Markdown as="span" text={p.description} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {body && (
        <>
          <h4>Request body</h4>
          <Fields schema={body.schema} doc={doc} />
        </>
      )}

      <h4>Responses</h4>
      <ul className="api-responses">
        {Object.entries(op.responses).map(([code, raw]) => {
          const r = resolveResponse(doc, raw);
          const schema = Object.values(r.content ?? {})[0]?.schema;
          return (
            <li key={code}>
              <span className={`status-pill ${code.startsWith('2') ? 'ok' : 'err'}`}>{code}</span>
              <span><strong>{STATUS_TEXT[code] ?? ''}</strong> <Markdown as="span" text={r.description} />
                {schema?.$ref && <> Returns <a href={`#type-${refName(schema.$ref).toLowerCase()}`}>{refName(schema.$ref)}</a>.</>}
              </span>
            </li>
          );
        })}
      </ul>

      <div className="api-examples">
        <div>
          <h4>Example request</h4>
          <pre className="code-block" tabIndex={0}><code>{curlExample(base, e)}</code></pre>
        </div>
        {successContent?.[1].example !== undefined && (
          <div>
            <h4>Example response</h4>
            <pre className="code-block" tabIndex={0}>
              <code>{typeof successContent[1].example === 'string' ? successContent[1].example : JSON.stringify(successContent[1].example, null, 2)}</code>
            </pre>
          </div>
        )}
      </div>

      {tryable && (
        <details className="api-try">
          <summary>Try it in your browser</summary>
          <TryIt
            path={e.path}
            params={params.map((p) => ({
              name: p.name,
              in: p.in,
              required: p.required,
              enum: p.schema.enum,
              example: p.example !== undefined ? String(p.example) : undefined,
              placeholder: p.in === 'path' ? (p.schema.type === 'integer' ? 'for example 1' : 'an item id') : undefined,
            }))}
          />
        </details>
      )}
    </section>
  );
}

/** Developer reference for the public API (FR-28), generated from the OpenAPI document. */
export default function DevelopersPage() {
  const doc = openApiDocument(env.APP_URL, pkg.version);
  const base = doc.servers[0].url;
  const all = endpoints(doc);
  const groups = doc.tags.map((t) => ({ ...t, items: all.filter((e) => e.op.tags[0] === t.name) })).filter((g) => g.items.length > 0);
  const types = Object.entries(doc.components.schemas as Record<string, Schema>).filter(([name]) => name !== 'ApiRoot');

  return (
    <div className="container api-layout">
      <nav className="api-nav" aria-label="API reference">
        <ul>
          <li><a href="#overview">Overview</a></li>
          {groups.map((g) => (
            <li key={g.name}>
              <a href={`#tag-${g.name.toLowerCase().replace(/\s+/g, '-')}`} className="api-nav-group">{g.name}</a>
              <ul>
                {g.items.map((e) => (
                  <li key={e.op.operationId}>
                    <a href={`#${anchor(e)}`}><span className={`method method-${e.method.toLowerCase()}`}>{e.method}</span> {e.op.summary}</a>
                  </li>
                ))}
              </ul>
            </li>
          ))}
          <li><a href="#types">Data types</a></li>
        </ul>
      </nav>

      <div className="api-main">
        <header className="page-head" id="overview">
          <span className="eyebrow"><span className="dot" /> Developers</span>
          <h1>OpenArchive API</h1>
          <p className="lead">
            Search the library, read the web archive and check links from your own code. The API speaks JSON, needs no key,
            and is described in full by an <a href="/api/v1/openapi.json">OpenAPI {doc.openapi} document</a> you can load into Postman,
            Insomnia or a client generator.
          </p>
          <div className="api-actions">
            <a className="btn" href="/api/v1/openapi.json" download="openarchive-openapi.json">Download the OpenAPI file</a>
            <Link className="btn btn-secondary" href="/link-doctor">See Link Doctor in action</Link>
          </div>
        </header>

        <ul className="info-stats api-facts">
          <li><strong>JSON</strong><span>Every answer, including errors</span></li>
          <li><strong>No key</strong><span>Read-only endpoints are open, with CORS</span></li>
          <li><strong>{API_RATE_LIMIT}/min</strong><span>Requests per minute for each IP address</span></li>
          <li><strong>v1</strong><span>Stable: changes only add fields</span></li>
        </ul>

        <div className="api-base">
          <CopyField label="Base address" value={base} />
        </div>

        <section className="api-intro" aria-labelledby="errors-title">
          <h2 id="errors-title">Errors and limits</h2>
          <p>
            Errors follow <a href="https://www.rfc-editor.org/rfc/rfc9457" rel="noopener">RFC 9457 problem details</a>, sent as{' '}
            <code>application/problem+json</code>. The <code>status</code> matches the HTTP status and <code>detail</code> explains what went wrong in plain words.
          </p>
          <pre className="code-block" tabIndex={0}><code>{JSON.stringify({ type: 'about:blank', title: 'Not Found', status: 404, detail: 'No published item with this id.', instance: '/api/v1/items/nope' }, null, 2)}</code></pre>
          <p>
            Over the limit you get <code>429 Too Many Requests</code> with a <code>Retry-After</code> header giving the seconds to wait.
            Read-only answers may be cached for a minute. Starting a capture needs you to be logged in on this site, so it is meant for the site’s own pages.
          </p>
        </section>

        {groups.map((g) => (
          <section key={g.name} className="api-group" id={`tag-${g.name.toLowerCase().replace(/\s+/g, '-')}`} aria-labelledby={`tag-${g.name}-title`}>
            <h2 id={`tag-${g.name}-title`}>{g.name}</h2>
            <p className="muted">{g.description}</p>
            {g.items.map((e) => <EndpointSection key={e.op.operationId} e={e} doc={doc} base={base} />)}
          </section>
        ))}

        <section className="api-group" id="types" aria-labelledby="types-title">
          <h2 id="types-title">Data types</h2>
          <p className="muted">The objects the endpoints return. Fields marked optional may be left out; a field that can be empty is shown as “or null”.</p>
          {types.map(([name, schema]) => (
            <section key={name} className="api-type" id={`type-${name.toLowerCase()}`} aria-labelledby={`type-${name}-title`}>
              <h3 id={`type-${name}-title`}><code>{name}</code></h3>
              {schema.description && <Markdown text={schema.description} />}
              {schema.allOf?.[0]?.$ref && <p className="small muted">Everything in <a href={`#type-${refName(schema.allOf[0].$ref).toLowerCase()}`}>{refName(schema.allOf[0].$ref)}</a>, plus the fields below.</p>}
              <Fields schema={schema.allOf ? schema.allOf[schema.allOf.length - 1] : schema} doc={doc} />
            </section>
          ))}
        </section>
      </div>
    </div>
  );
}
