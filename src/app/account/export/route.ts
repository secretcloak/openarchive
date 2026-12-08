import { getCurrentUser } from '@/lib/server/dal';
import { exportAccount } from '@/lib/server/profile';
import * as limiter from '@/lib/server/rate-limit';

const EXPORT_LIMIT = 5; // downloads per hour
const HOUR = 60 * 60 * 1000;

/** GET /account/export: download everything stored about your account as JSON (FR-04). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response('Log in to download your data.', { status: 401, headers: { 'Cache-Control': 'no-store' } });
  if (!(await limiter.hit(`export:${user.id}`, EXPORT_LIMIT, HOUR)).allowed) {
    return new Response('You have downloaded your data several times in the last hour. Please try again later.', {
      status: 429, headers: { 'Retry-After': '3600', 'Cache-Control': 'no-store' },
    });
  }
  const data = await exportAccount(user);
  const day = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="openarchive-${user.username}-${day}.json"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
