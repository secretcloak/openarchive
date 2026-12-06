import 'server-only';
import { createHash } from 'node:crypto';
import type { Browser, BrowserContext, Response as PwResponse } from 'playwright-core';
import { toTimestamp } from '@/lib/archive-url';
import { env } from './env';
import { assertPublicUrl, BlockedUrlError } from './net-guard';
import { BOT_NAME, isAllowed, parseRobots } from './robots';

/**
 * Captures one web page in headless Chromium (FR-19): the rendered HTML, its stylesheets, images,
 * fonts and media, the visible text and a screenshot. The stored HTML has all scripts, event
 * handlers and frames removed, and every resource address rewritten to the archived copy, so
 * replay never contacts the live site.
 */
export const LIMITS = {
  totalMs: 60_000, // whole capture (proposal §9.3.1)
  navigationMs: 45_000,
  totalBytes: 25 * 1024 * 1024,
  resourceBytes: 10 * 1024 * 1024,
  textChars: 1_000_000,
};

const KEPT_TYPES = new Set(['stylesheet', 'image', 'font', 'media']);

/** Permanent failures are not retried; others (timeouts, network) are. */
export class CaptureError extends Error {
  constructor(message: string, public permanent = false) {
    super(message);
  }
}

export type CapturedResource = { url: string; mime: string; body: Buffer; sha256: string };
export type CaptureResult = {
  finalUrl: string;
  httpStatus: number;
  title: string | null;
  html: Buffer;
  screenshot: Buffer | null;
  text: string;
  resources: CapturedResource[];
};

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const userAgent = () => `Mozilla/5.0 (compatible; ${BOT_NAME}/1.0; +${env.APP_URL}/about)`;

async function fetchRobots(u: URL): Promise<string | null> {
  const robotsUrl = `${u.origin}/robots.txt`;
  try {
    await assertPublicUrl(robotsUrl);
    const res = await fetch(robotsUrl, { redirect: 'follow', signal: AbortSignal.timeout(10_000), headers: { 'user-agent': userAgent() } });
    if (!res.ok) return null; // no robots.txt (or an error): no rules
    const text = (await res.text()).slice(0, 500_000);
    return text;
  } catch {
    return null;
  }
}

/** Rewrites url(...) and @import references in CSS to archived copies in the same folder. */
export function rewriteCss(css: string, base: string, map: Map<string, string>, prefix = ''): string {
  const resolve = (ref: string) => {
    try {
      const abs = new URL(ref, base).toString();
      const hash = map.get(abs);
      return hash ? `${prefix}${hash}` : null;
    } catch {
      return null;
    }
  };
  return css
    .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (m, q, ref: string) => {
      if (ref.startsWith('data:')) return m;
      const r = resolve(ref.trim());
      return r ? `url(${q}${r}${q})` : 'url()';
    })
    .replace(/@import\s+(['"])([^'"]+)\1/gi, (m, q, ref: string) => {
      const r = resolve(ref.trim());
      return r ? `@import ${q}${r}${q}` : '';
    });
}

export async function capturePage(browser: Browser, url: string): Promise<CaptureResult> {
  const target = await assertPublicUrl(url).catch((err) => {
    throw new CaptureError(err instanceof BlockedUrlError ? err.message : 'This address cannot be archived.', true);
  });

  const robots = await fetchRobots(target);
  if (robots && !isAllowed(parseRobots(robots), target.pathname + target.search)) {
    throw new CaptureError('The site’s robots.txt asks archives not to copy this page.', true);
  }

  const context: BrowserContext = await browser.newContext({
    userAgent: userAgent(),
    viewport: { width: 1280, height: 900 },
    serviceWorkers: 'block',
    acceptDownloads: false,
    bypassCSP: false,
  });
  // Some TypeScript runners (tsx) wrap functions with a __name() helper that also ends up in
  // the code we send to the page; define it there so page.evaluate works under any runner
  await context.addInitScript({ content: 'globalThis.__name = globalThis.__name || ((f) => f);' });
  const timer = setTimeout(() => void context.close().catch(() => {}), LIMITS.totalMs);
  try {
    return await run(context, target);
  } catch (err) {
    if (err instanceof CaptureError) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    if (/closed|Timeout|timeout/.test(msg)) throw new CaptureError('The page took too long to load.');
    throw new CaptureError(`The page could not be loaded (${msg.split('\n')[0].slice(0, 120)}).`);
  } finally {
    clearTimeout(timer);
    await context.close().catch(() => {});
  }
}

async function run(context: BrowserContext, target: URL): Promise<CaptureResult> {
  let totalBytes = 0;
  const hostOk = new Map<string, Promise<boolean>>();
  // Every request the page makes is checked against the network guard (NFR-14)
  await context.route('**/*', async (route) => {
    const reqUrl = route.request().url();
    if (reqUrl.startsWith('data:') || reqUrl.startsWith('blob:')) return route.continue();
    if (totalBytes > LIMITS.totalBytes) return route.abort('blockedbyclient');
    let key: string;
    try {
      const u = new URL(reqUrl);
      key = `${u.protocol}//${u.host}`;
    } catch {
      return route.abort('blockedbyclient');
    }
    if (!hostOk.has(key)) hostOk.set(key, assertPublicUrl(reqUrl).then(() => true, () => false));
    return (await hostOk.get(key)) ? route.continue() : route.abort('blockedbyclient');
  });

  const page = await context.newPage();
  const pending: Promise<void>[] = [];
  const collected = new Map<string, { mime: string; body: Buffer }>();
  page.on('response', (res: PwResponse) => {
    const type = res.request().resourceType();
    if (!KEPT_TYPES.has(type) || res.status() >= 300) return;
    pending.push(
      res.body().then(
        (body) => {
          if (body.length > LIMITS.resourceBytes || totalBytes + body.length > LIMITS.totalBytes) return;
          totalBytes += body.length;
          const mime = (res.headers()['content-type'] ?? 'application/octet-stream').split(';')[0].trim().toLowerCase();
          collected.set(res.url(), { mime, body });
        },
        () => {},
      ),
    );
  });

  const response = await page.goto(target.toString(), { waitUntil: 'load', timeout: LIMITS.navigationMs });
  if (!response) throw new CaptureError('The page did not respond.');
  const robotsHeader = (response.headers()['x-robots-tag'] ?? '').toLowerCase();
  if (/noarchive|none/.test(robotsHeader)) throw new CaptureError('The site asks not to be archived (X-Robots-Tag: noarchive).', true);
  const finalUrl = page.url();
  // The final address after redirects must also be public
  await assertPublicUrl(finalUrl).catch(() => {
    throw new CaptureError('The page redirected to an address that cannot be archived.', true);
  });

  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
  // Scroll once through the page so lazy-loaded images are fetched
  await page.evaluate(async () => {
    for (let y = 0; y < Math.min(document.body?.scrollHeight ?? 0, 20000); y += 800) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
  }).catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});

  const meta = await page.evaluate((bot) => {
    const names = ['robots', bot.toLowerCase()];
    const noarchive = [...document.querySelectorAll('meta[name]')].some(
      (m) => names.includes((m.getAttribute('name') ?? '').toLowerCase()) && /noarchive|none/i.test(m.getAttribute('content') ?? ''),
    );
    return { noarchive, title: document.title || null, text: document.body?.innerText ?? '' };
  }, BOT_NAME);
  if (meta.noarchive) throw new CaptureError('The page asks not to be archived (noarchive).', true);

  const screenshot = await page.screenshot({ type: 'jpeg', quality: 70 }).catch(() => null);
  await Promise.all(pending);

  // Hash everything except stylesheets, then rewrite stylesheets (which changes their hash)
  const map = new Map<string, string>();
  const resources: CapturedResource[] = [];
  for (const [u, r] of collected) {
    if (r.mime === 'text/css') continue;
    const h = sha(r.body);
    map.set(u, h);
    resources.push({ url: u, mime: r.mime, body: r.body, sha256: h });
  }
  for (const [u, r] of collected) {
    if (r.mime !== 'text/css') continue;
    const body = Buffer.from(rewriteCss(r.body.toString('utf8'), u, map));
    const h = sha(body);
    map.set(u, h);
    resources.push({ url: u, mime: 'text/css', body, sha256: h });
  }

  const ts = toTimestamp(new Date());
  const html = await page.evaluate(
    ({ entries, ts }) => {
      const map = new Map(entries);
      const abs = (v: string) => {
        try {
          return new URL(v, document.baseURI).toString();
        } catch {
          return null;
        }
      };
      const res = (v: string | null) => {
        if (!v || v.startsWith('data:')) return v;
        const a = abs(v.trim());
        const h = a ? map.get(a) : undefined;
        return h ? `res/${h}` : '';
      };
      const cssUrls = (css: string) =>
        css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (m, q, ref) => (ref.startsWith('data:') ? m : `url(${q}${res(ref) ?? ''}${q})`));

      document.querySelectorAll('script, iframe, frame, frameset, object, embed, applet, base, portal, meta[http-equiv], link[rel~="preload"], link[rel~="modulepreload"], link[rel~="prefetch"], link[rel~="preconnect"], link[rel~="dns-prefetch"], link[rel~="manifest"]').forEach((el) => el.remove());
      // Lazy-loading attributes: promote the archived copy to src
      document.querySelectorAll('img[data-src], img[data-lazy-src]').forEach((img) => {
        const v = img.getAttribute('data-src') ?? img.getAttribute('data-lazy-src');
        if (v && !img.getAttribute('src')) img.setAttribute('src', v);
      });
      for (const el of document.querySelectorAll('*')) {
        for (const attr of [...el.attributes]) {
          const name = attr.name.toLowerCase();
          if (name.startsWith('on') || name === 'srcdoc' || name === 'ping' || name === 'formaction') el.removeAttribute(attr.name);
          else if (/^(javascript|vbscript):/i.test(attr.value.trim())) el.removeAttribute(attr.name);
        }
        const tag = el.tagName.toLowerCase();
        for (const name of ['src', 'poster']) if (el.hasAttribute(name)) el.setAttribute(name, res(el.getAttribute(name)) ?? '');
        for (const name of ['srcset', 'imagesrcset']) {
          const v = el.getAttribute(name);
          if (v) el.setAttribute(name, v.split(',').map((part) => {
            const [u, ...d] = part.trim().split(/\s+/);
            const r = res(u);
            return r ? [r, ...d].join(' ') : '';
          }).filter(Boolean).join(', '));
        }
        if (tag === 'link') el.setAttribute('href', res(el.getAttribute('href')) ?? '');
        if (tag === 'a' || tag === 'area') {
          const href = el.getAttribute('href');
          const a = href && !href.startsWith('#') ? abs(href) : null;
          if (a && /^https?:/.test(a)) {
            el.setAttribute('href', `/archive/${ts}/${a}`);
            el.setAttribute('target', '_top');
          } else if (href && !href.startsWith('#')) el.removeAttribute('href');
        }
        if (tag === 'form') {
          el.removeAttribute('action'); // archived forms submit nowhere
        }
        const style = el.getAttribute('style');
        if (style && /url\(/i.test(style)) el.setAttribute('style', cssUrls(style));
      }
      document.querySelectorAll('style').forEach((s) => {
        s.textContent = cssUrls(s.textContent ?? '').replace(/@import\s+(['"])([^'"]+)\1/gi, (m, q, ref) => {
          const r = res(ref);
          return r ? `@import ${q}${r}${q}` : '';
        });
      });
      document.querySelectorAll('meta[charset]').forEach((m) => m.remove());
      const charset = document.createElement('meta');
      charset.setAttribute('charset', 'utf-8');
      document.head?.prepend(charset);
      const doctype = document.doctype ? `<!DOCTYPE ${document.doctype.name}>` : '<!DOCTYPE html>';
      return `${doctype}\n${document.documentElement.outerHTML}`;
    },
    { entries: [...map.entries()], ts },
  );

  return {
    finalUrl,
    httpStatus: response.status(),
    title: meta.title ? meta.title.slice(0, 300) : null,
    html: Buffer.from(html, 'utf8'),
    screenshot,
    text: meta.text.slice(0, LIMITS.textChars),
    resources,
  };
}
