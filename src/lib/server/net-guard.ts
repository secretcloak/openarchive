import 'server-only';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';

/**
 * Server-side request forgery guard for the capture worker (NFR-14). Only public http(s)
 * addresses on the standard ports may be fetched; anything that resolves to a private,
 * loopback, link-local (cloud metadata), shared or reserved address is refused.
 */
const blocked = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(net, prefix, 'ipv4');
for (const [net, prefix] of [
  ['::', 128], ['::1', 128], ['100::', 64], ['2001::', 23], ['2001:db8::', 32],
  ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
] as const) blocked.addSubnet(net, prefix, 'ipv6');

export function isBlockedIp(ip: string): boolean {
  const family = isIP(ip);
  if (family === 0) return true;
  if (family === 6) {
    // IPv4-mapped and NAT64 addresses (::ffff:10.0.0.1, 64:ff9b::10.0.0.1) are judged by the IPv4 address they carry
    const mapped = /^(?:::ffff:|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
    if (mapped) return blocked.check(mapped[1], 'ipv4');
    if (/^(::ffff:|64:ff9b::)/i.test(ip)) return true; // hex form of a mapped address: refuse
  }
  return blocked.check(ip, family === 4 ? 'ipv4' : 'ipv6');
}

export class BlockedUrlError extends Error {}

/** For tests only: lets the worker fetch a local test server. Never honoured outside NODE_ENV=test. */
const allowPrivate = () => process.env.NODE_ENV === 'test' && process.env.ARCHIVE_ALLOW_PRIVATE_FOR_TESTS === '1';

/** Throws BlockedUrlError unless the URL is a public http(s) address. */
export async function assertPublicUrl(raw: string): Promise<URL> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new BlockedUrlError('This is not a valid address.');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new BlockedUrlError('Only http and https addresses can be archived.');
  if (u.username || u.password) throw new BlockedUrlError('Addresses with a user name or password cannot be archived.');
  if (allowPrivate()) return u;
  if (u.port && !['80', '443'].includes(u.port)) throw new BlockedUrlError('Only the standard web ports (80 and 443) are allowed.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  let addresses: string[];
  if (isIP(host)) addresses = [host];
  else {
    if (/(^|\.)(localhost|local|internal|intranet|home\.arpa)$/i.test(host)) throw new BlockedUrlError('Private addresses cannot be archived.');
    try {
      addresses = (await lookup(host, { all: true, verbatim: true })).map((a) => a.address);
    } catch {
      throw new BlockedUrlError('This website could not be found.');
    }
  }
  if (addresses.length === 0 || addresses.some(isBlockedIp)) throw new BlockedUrlError('Private or reserved network addresses cannot be archived.');
  return u;
}
