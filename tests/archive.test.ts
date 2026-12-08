/**
 * Web archive: address handling, the network guard, robots.txt, capture in a real headless
 * browser, replay, compare and exclusions (FR-18 to FR-22, NFR-14).
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { archiveHref, fromTimestamp, normalizeUrl, toTimestamp } from '@/lib/archive-url';
import { assertPublicUrl, isBlockedIp } from '@/lib/server/net-guard';
import { isAllowed, parseRobots } from '@/lib/server/robots';
import { rewriteCss } from '@/lib/server/capture';
import * as archive from '@/lib/server/archive';
import { serveSnapshotFile, serveSnapshotHtml } from '@/lib/server/replay';
import { resetDb } from './helpers/db';

process.env.OPENARCHIVE_WORKER_NO_AUTOSTART = '1';

describe('addresses', () => {
  test('normalises typed URLs and groups copies of the same page', () => {
    expect(normalizeUrl('Example.COM/a?b=1#top')).toEqual({ url: 'https://example.com/a?b=1', key: 'example.com/a?b=1', host: 'example.com' });
    expect(normalizeUrl('http://www.example.com/')?.key).toBe('example.com');
    expect(normalizeUrl('https://example.com:8443/x')?.key).toBe('example.com:8443/x');
    for (const bad of ['javascript:alert(1)', 'ftp://example.com', 'https://user:pw@example.com', 'not a url', 'intranet']) {
      expect(normalizeUrl(bad)).toBeNull();
    }
  });

  test('14-digit timestamps round-trip and partial ones are accepted', () => {
    const d = new Date(Date.UTC(2026, 11, 6, 9, 45, 3));
    expect(toTimestamp(d)).toBe('20261206094503');
    expect(fromTimestamp('20261206094503')).toEqual(d);
    expect(fromTimestamp('2026')).toEqual(new Date(Date.UTC(2026, 0, 1)));
    expect(fromTimestamp('20261399')).toBeNull();
    expect(archiveHref(d, 'https://example.com/')).toBe('/archive/20261206094503/https://example.com/');
  });
});

describe('network guard (NFR-14)', () => {
  test('classifies private, loopback, metadata and reserved addresses', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1']) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
    for (const ip of ['93.184.215.14', '1.1.1.1', '2606:4700:4700::1111']) expect(isBlockedIp(ip), ip).toBe(false);
  });

  test('refuses private hosts, odd ports and non-web schemes', async () => {
    for (const url of ['http://127.0.0.1/', 'http://169.254.169.254/latest/meta-data', 'http://localhost:3000/', 'https://example.com:22/', 'file:///etc/passwd', 'http://[::1]/', 'http://router.local/']) {
      await expect(assertPublicUrl(url), url).rejects.toThrow();
    }
  });
});

describe('robots.txt (FR-22)', () => {
  const rules = parseRobots(`
    User-agent: *
    Disallow: /private
    Allow: /private/ok
    Disallow: /*.pdf$

    User-agent: SomeOtherBot
    Disallow: /
  `);
  test('applies the longest matching rule with wildcards', () => {
    expect(isAllowed(rules, '/')).toBe(true);
    expect(isAllowed(rules, '/private/x')).toBe(false);
    expect(isAllowed(rules, '/private/ok/page')).toBe(true);
    expect(isAllowed(rules, '/files/a.pdf')).toBe(false);
    expect(isAllowed(rules, '/files/a.pdf?x')).toBe(true);
  });
  test('a group for our own bot replaces the * group', () => {
    const own = parseRobots('User-agent: *\nDisallow:\n\nUser-agent: OpenArchiveBot\nDisallow: /');
    expect(isAllowed(own, '/anything')).toBe(false);
  });
});

test('stylesheet references are rewritten to archived copies', () => {
  const map = new Map([['https://s.test/img/bg.png', 'a'.repeat(64)]]);
  const css = `body{background:url("../img/bg.png")} .x{background:url(data:image/png;base64,AA)} .y{background:url(/missing.png)} @import "other.css";`;
  expect(rewriteCss(css, 'https://s.test/css/site.css', map)).toBe(
    `body{background:url("${'a'.repeat(64)}")} .x{background:url(data:image/png;base64,AA)} .y{background:url()} ;`,
  );
});

describe('capturing pages in a real browser (FR-18, FR-19, FR-21, FR-22)', () => {
  let server: Server;
  let base: string;
  let version = 1;
  let drainQueue: () => Promise<number>;
  let user: typeof schema.users.$inferSelect;

  const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000' + '1f15c4890000000d4944415478da63f8cfc0f01f0005000201a5e9e1d60000000049454e44ae426082', 'hex');

  beforeAll(async () => {
    process.env.ARCHIVE_ALLOW_PRIVATE_FOR_TESTS = '1';
    ({ drainQueue } = await import('@/worker/index'));
    server = createServer((req, res) => {
      const send = (status: number, type: string, body: string | Buffer, extra: Record<string, string> = {}) => {
        res.writeHead(status, { 'content-type': type, ...extra });
        res.end(body);
      };
      switch (req.url) {
        case '/':
          return send(200, 'text/html', `<!doctype html><html><head><title>Test page v${version}</title>
            <link rel="stylesheet" href="/style.css"><script>document.title = 'changed by script'</script></head>
            <body onload="alert(1)"><h1>Hello archive</h1><p>Version ${version} says ${version === 1 ? 'apples and pears' : 'apples and plums'}.</p>
            <img src="/img.png" alt="dot"><a href="/about">About</a><a href="javascript:alert(1)">bad</a>
            <iframe src="/frame"></iframe><div style="background:url('/img.png')">x</div></body></html>`);
        case '/style.css':
          return send(200, 'text/css', 'h1 { color: rgb(1, 2, 3); background: url(img.png); }');
        case '/img.png':
          return send(200, 'image/png', PNG);
        case '/robots.txt':
          return send(200, 'text/plain', 'User-agent: *\nDisallow: /private\n');
        case '/private':
          return send(200, 'text/html', '<p>secret</p>');
        case '/meta-noarchive':
          return send(200, 'text/html', '<meta name="robots" content="noarchive"><p>no</p>');
        case '/header-noarchive':
          return send(200, 'text/html', '<p>no</p>', { 'x-robots-tag': 'noarchive' });
        default:
          return send(404, 'text/html', '<h1>Not found</h1>');
      }
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    delete process.env.ARCHIVE_ALLOW_PRIVATE_FOR_TESTS;
    await new Promise((r) => server.close(r));
  });

  beforeEach(async () => {
    await resetDb();
    version = 1;
    [user] = await db.insert(schema.users).values({ username: 'arch', email: 'arch@example.org', passwordHash: 'x', status: 'active' }).returning();
  });

  const publicUser = () => ({ id: user.id, username: user.username, email: user.email, role: user.role, status: user.status, displayName: null, avatarSha256: null });

  async function captureNow(path: string) {
    const { capture } = await archive.submitCapture(publicUser(), `${base}${path}`);
    await drainQueue();
    const job = (await archive.getCapture(capture.id))!;
    return job;
  }

  test('stores a sanitised copy with its files, text and screenshot', async () => {
    const job = await captureNow('/');
    expect(job).toMatchObject({ status: 'done', error: null });
    const snap = (await archive.getSnapshot(job.snapshotId!))!;
    expect(snap).toMatchObject({ httpStatus: 200, title: 'changed by script', host: '127.0.0.1' });
    expect(snap.text).toContain('apples and pears');
    expect(snap.screenshotSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(snap.manifest.map((m) => m.mime).sort()).toEqual(['image/png', 'text/css']);

    const html = await (await serveSnapshotHtml(String(snap.id))).text();
    expect(html).toContain(`<base href="/replay/${snap.id}/">`);
    expect(html).not.toMatch(/<script|onload=|javascript:|<iframe/i);
    const png = snap.manifest.find((m) => m.mime === 'image/png')!;
    expect(html).toContain(`src="res/${png.sha256}"`);
    expect(html).toContain(`url('res/${png.sha256}')`);
    expect(html).toMatch(new RegExp(`href="/archive/\\d{14}/${base.replace(/[.]/g, '\\.')}/about" target="_top"`));

    // The stylesheet was rewritten to point at the archived image, and is served from the snapshot
    const css = snap.manifest.find((m) => m.mime === 'text/css')!;
    const cssRes = await serveSnapshotFile(new Request('http://x'), String(snap.id), css.sha256);
    expect(cssRes.headers.get('content-security-policy')).toContain('sandbox');
    expect(await cssRes.text()).toContain(`url(${png.sha256})`);
    // Files of other snapshots or unknown hashes are not served
    expect((await serveSnapshotFile(new Request('http://x'), String(snap.id), 'b'.repeat(64))).status).toBe(404);
  });

  test('respects robots.txt and noarchive without retrying', async () => {
    for (const [path, msg] of [['/private', /robots\.txt/], ['/meta-noarchive', /noarchive/], ['/header-noarchive', /noarchive/]] as const) {
      const job = await captureNow(path);
      expect(job.status, path).toBe('failed');
      expect(job.error).toMatch(msg);
      expect(job.attempts).toBe(1);
    }
  });

  test('reuses a recent identical job and enforces the daily quota', async () => {
    const a = await archive.submitCapture(publicUser(), `${base}/`);
    const b = await archive.submitCapture(publicUser(), `${base}/#section`);
    expect(b).toMatchObject({ reused: true, capture: { id: a.capture.id } });
    for (let i = 1; i < archive.DAILY_QUOTA.user; i++) await archive.submitCapture(publicUser(), `${base}/page-${i}`);
    await expect(archive.submitCapture(publicUser(), `${base}/one-too-many`)).rejects.toThrow(/10 pages a day/);
  });

  test('builds a timeline and compares two copies word by word', async () => {
    const first = await captureNow('/');
    await db.update(schema.captures).set({ finishedAt: new Date(Date.now() - 3600_000) }).where(eq(schema.captures.id, first.id));
    version = 2;
    const second = await captureNow('/');
    expect(second.snapshotId).not.toBe(first.snapshotId);

    const key = normalizeUrl(`${base}/`)!.key;
    const list = await archive.timeline(key);
    expect(list.map((s) => s.title)).toEqual(['changed by script', 'changed by script']);
    const closest = await archive.closestSnapshot(key, new Date(0));
    expect(closest?.id).toBe(first.snapshotId);

    // Older/newer links: each copy points at the other, never at itself
    const [a, b] = await Promise.all([archive.getSnapshot(first.snapshotId!), archive.getSnapshot(second.snapshotId!)]);
    expect(await archive.neighbours(a!)).toMatchObject({ prev: null, next: { id: b!.id }, count: 2 });
    expect(await archive.neighbours(b!)).toMatchObject({ prev: { id: a!.id }, next: null, count: 2 });

    const diff = (await archive.compareSnapshots(second.snapshotId!, first.snapshotId!))!;
    expect(diff.older.id).toBe(first.snapshotId);
    expect(diff.parts.filter((p) => p.type === 'removed').map((p) => p.value.trim())).toContain('pears');
    expect(diff.parts.filter((p) => p.type === 'added').map((p) => p.value.trim())).toContain('plums');
  });

  test('excluding a site hides its copies and blocks new captures', async () => {
    const job = await captureNow('/');
    const admin = { ...publicUser(), role: 'admin' as const };
    expect(await archive.addExclusion('127.0.0.1', admin, 'Owner request')).toMatchObject({ hidden: 1 });
    expect(await archive.getSnapshot(job.snapshotId!)).toBeNull();
    expect((await serveSnapshotHtml(String(job.snapshotId))).status).toBe(404);
    await expect(archive.submitCapture(publicUser(), `${base}/other`)).rejects.toThrow(/asked us not to archive/);
  });
});
