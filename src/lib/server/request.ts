import 'server-only';
import { headers } from 'next/headers';

/**
 * Client IP for rate limiting. The reverse proxy (Caddy or Nginx) sets X-Real-IP; when the
 * app is reached directly in development, fall back to the first X-Forwarded-For entry.
 */
export async function clientIp() {
  const h = await headers();
  return h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
}

export async function userAgent() {
  return (await headers()).get('user-agent');
}
