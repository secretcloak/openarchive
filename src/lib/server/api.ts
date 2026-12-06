import 'server-only';
import { after } from 'next/server';
import { recordMetric } from './stats';
import * as limiter from './rate-limit';
import { clientIp } from './request';
import { problem } from './problem';

const API_LIMIT = 120; // requests per minute per IP (NFR-11)
const API_WINDOW = 60 * 1000;

/** Headers for the public read-only API: any site may read it, and no cookies are involved. */
export const API_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Cache-Control': 'public, max-age=60',
};

/** Returns a 429 problem response when this IP has used up its API quota, or null. */
export async function apiRateLimit(req: Request) {
  after(() => recordMetric('api'));
  const result = await limiter.hit(`api:${await clientIp()}`, API_LIMIT, API_WINDOW);
  if (result.allowed) return null;
  const res = problem(429, 'Too Many Requests', `The API allows ${API_LIMIT} requests per minute.`, req);
  res.headers.set('Retry-After', String(Math.max(1, Math.ceil((result.resetAt.getTime() - Date.now()) / 1000))));
  return res;
}
