import { problem } from '@/lib/server/problem';

/** Unknown API paths answer with an RFC 9457 problem instead of the HTML 404 page. */
const notFound = (req: Request) => problem(404, 'Not Found', `No API endpoint at ${new URL(req.url).pathname}`, req);

export { notFound as GET, notFound as POST, notFound as PUT, notFound as PATCH, notFound as DELETE };
