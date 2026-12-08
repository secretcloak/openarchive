import type { OpenApiDocument } from '@/lib/openapi';

/** Helpers for turning the OpenAPI document into the /developers reference page. */
export type Schema = {
  $ref?: string; type?: string | string[]; enum?: readonly unknown[]; items?: Schema; format?: string; pattern?: string;
  properties?: Record<string, Schema>; required?: readonly string[]; allOf?: Schema[]; oneOf?: Schema[];
  description?: string; minimum?: number; maximum?: number; default?: unknown; maxLength?: number; additionalProperties?: unknown;
};
export type Parameter = { name: string; in: string; required?: boolean; description?: string; schema: Schema; example?: unknown };
export type Operation = {
  operationId: string; tags: string[]; summary: string; description?: string; security?: unknown[];
  parameters?: Parameter[];
  requestBody?: { content: Record<string, { schema: Schema; example?: unknown }> };
  responses: Record<string, { $ref?: string; description?: string; content?: Record<string, { schema?: Schema; example?: unknown }> }>;
};
export type Endpoint = { method: string; path: string; op: Operation };

export const refName = (ref: string) => ref.split('/').pop() ?? ref;

export function endpoints(doc: OpenApiDocument): Endpoint[] {
  const out: Endpoint[] = [];
  for (const [path, item] of Object.entries(doc.paths)) {
    for (const [method, op] of Object.entries(item)) out.push({ method: method.toUpperCase(), path, op: op as unknown as Operation });
  }
  return out;
}

export function resolveResponse(doc: OpenApiDocument, r: Operation['responses'][string]) {
  if (!r.$ref) return r;
  return (doc.components.responses as Record<string, Operation['responses'][string]>)[refName(r.$ref)];
}

/** A short human-readable type, for example "string or null", "array of Item", "integer, 1 to 100". */
export function typeLabel(s: Schema | undefined): string {
  if (!s) return 'any';
  if (s.$ref) return refName(s.$ref);
  if (s.oneOf) return s.oneOf.map(typeLabel).join(' or ');
  if (s.allOf) return s.allOf.map(typeLabel).join(' + ');
  const types = Array.isArray(s.type) ? s.type : s.type ? [s.type] : [];
  const main = types.filter((t) => t !== 'null');
  let label = main.map((t) => (t === 'array' ? `array of ${typeLabel(s.items)}` : t)).join(' or ') || 'any';
  if (s.format) label += ` (${s.format})`;
  if (s.minimum !== undefined && s.maximum !== undefined) label += `, ${s.minimum} to ${s.maximum}`;
  if (types.includes('null')) label += ' or null';
  return label;
}

/** The fields of an object schema, following allOf and $ref to the components. */
export function fields(doc: OpenApiDocument, s: Schema): { name: string; schema: Schema; required: boolean }[] {
  const schemas = doc.components.schemas as Record<string, Schema>;
  const resolve = (x: Schema): Schema => (x.$ref ? resolve(schemas[refName(x.$ref)]) : x);
  const r = resolve(s);
  if (r.allOf) return r.allOf.flatMap((part) => fields(doc, part));
  return Object.entries(r.properties ?? {}).map(([name, schema]) => ({ name, schema, required: (r.required ?? []).includes(name) }));
}

/** The query-string example for a GET request, from the parameters' examples. */
export function examplePath(e: Endpoint) {
  let path = e.path;
  const query: string[] = [];
  for (const p of e.op.parameters ?? []) {
    if (p.in === 'path') path = path.replace(`{${p.name}}`, p.name === 'id' && p.schema.type === 'integer' ? '42' : 'sonnet-18-shall-i-compare-thee-to-a-summers-day-1a2b3c');
    else if (p.example !== undefined) query.push(`${p.name}=${encodeURIComponent(String(p.example))}`);
    else if (p.required) query.push(`${p.name}=41`);
  }
  return path + (query.length ? `?${query.join('&')}` : '');
}

export function curlExample(base: string, e: Endpoint) {
  const url = `${base}${examplePath(e) === '/' ? '' : examplePath(e)}`;
  const body = e.op.requestBody?.content['application/json']?.example;
  if (e.method === 'GET') return `curl "${url}"`;
  const lines = [`curl -X ${e.method} "${url}"`, `  -H 'Content-Type: application/json'`];
  if (e.op.security?.length) lines.push(`  -b 'oa_session=…'`);
  if (body !== undefined) lines.push(`  -d '${JSON.stringify(body)}'`);
  return lines.join(' \\\n');
}

export const anchor = (e: Endpoint) => e.op.operationId.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
