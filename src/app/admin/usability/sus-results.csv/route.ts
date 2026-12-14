import { getCurrentUser } from '@/lib/server/dal';
import { listStudyResults, susCsv } from '@/lib/server/study';

/** The SUS answers in the format of docs/usability/sus-results.csv, ready for `npm run sus`. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin') return new Response('Not found', { status: 404 });
  return new Response(susCsv(await listStudyResults()), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="sus-results.csv"',
      'cache-control': 'no-store',
    },
  });
}
