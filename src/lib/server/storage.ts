import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { env } from './env';

/**
 * Content-addressed file store (NFR-13). Each file is kept once, outside the web root, under its
 * SHA-256 hash, which doubles as the public fingerprint (FR-09). Duplicate uploads share a file.
 */
export function storageRoot() {
  return path.resolve(env.STORAGE_DIR);
}

export function blobPath(sha256: string) {
  if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error('Invalid SHA-256');
  return path.join(storageRoot(), 'blobs', sha256.slice(0, 2), sha256.slice(2, 4), sha256);
}

export function sha256Hex(buf: Uint8Array) {
  return createHash('sha256').update(buf).digest('hex');
}

/**
 * Detects the real file type from its first bytes. The browser's claim and the extension are
 * only used to tell plain text apart, never to accept a binary type. Returns null if not allowed.
 */
export function sniffMime(buf: Buffer, originalName = ''): string | null {
  const ascii = (offset: number, s: string) => buf.subarray(offset, offset + s.length).toString('latin1') === s;
  const starts = (...bytes: number[]) => bytes.every((v, i) => buf[i] === v);

  if (ascii(0, '%PDF-')) return 'application/pdf';
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (ascii(0, 'GIF87a') || ascii(0, 'GIF89a')) return 'image/gif';
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'image/webp';
  if (ascii(0, 'RIFF') && ascii(8, 'WAVE')) return 'audio/wav';
  if (ascii(0, 'fLaC')) return 'audio/flac';
  if (ascii(0, 'OggS')) return 'audio/ogg';
  if (ascii(0, 'ID3') || (buf[0] === 0xff && buf.length > 1 && (buf[1] & 0xe0) === 0xe0)) return 'audio/mpeg';
  if (ascii(4, 'ftyp')) return 'video/mp4';
  if (starts(0x1a, 0x45, 0xdf, 0xa3)) return 'video/webm';
  if (starts(0x1f, 0x8b)) return 'application/gzip';
  if (starts(0x50, 0x4b, 0x03, 0x04)) {
    // EPUB is a ZIP whose first entry is an uncompressed "mimetype" file
    if (ascii(30, 'mimetype') && ascii(38, 'application/epub+zip')) return 'application/epub+zip';
    return 'application/zip';
  }
  if (path.extname(originalName).toLowerCase() === '.txt' && buf.length > 0 && isUtf8Text(buf)) return 'text/plain';
  return null;
}

function isUtf8Text(buf: Buffer) {
  if (buf.includes(0)) return false;
  try {
    // stream: true lets a multi-byte character cut at the sample boundary pass
    new TextDecoder('utf-8', { fatal: true }).decode(buf.subarray(0, 64 * 1024), { stream: true });
    return true;
  } catch {
    return false;
  }
}

/** Removes EXIF (including GPS location), XMP and IPTC metadata from images (NFR-13). */
export function stripImageMetadata(buf: Buffer, mime: string): Buffer {
  if (mime === 'image/jpeg') return stripJpeg(buf);
  if (mime === 'image/png') return stripPng(buf);
  return buf;
}

export function stripJpeg(buf: Buffer): Buffer {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return buf;
  const out: Buffer[] = [buf.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) return buf; // unexpected layout: leave the file unchanged
    const marker = buf[i + 1];
    if (marker === 0xda) {
      out.push(buf.subarray(i)); // start of scan: the rest is image data
      return Buffer.concat(out);
    }
    const len = buf.readUInt16BE(i + 2);
    // APP1 = EXIF/XMP, APP13 = IPTC/Photoshop
    if (marker !== 0xe1 && marker !== 0xed) out.push(buf.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  return buf;
}

export function stripPng(buf: Buffer): Buffer {
  const drop = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt']);
  const out: Buffer[] = [buf.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.subarray(i + 4, i + 8).toString('latin1');
    if (!drop.has(type)) out.push(buf.subarray(i, i + 12 + len));
    i += 12 + len;
    if (type === 'IEND') break;
  }
  return Buffer.concat(out);
}

export type StoredFile = { sha256: string; size: number; mime: string; path: string };

/**
 * Checks, cleans and stores an uploaded file. Throws UploadError with a user-facing message.
 * The write goes to a temporary name first and is renamed into place, so a crash never leaves
 * a half-written file under a valid hash.
 */
export class UploadError extends Error {}

export async function storeUpload(data: Buffer, originalName: string, maxBytes: number): Promise<StoredFile> {
  if (data.length === 0) throw new UploadError('The file is empty.');
  if (data.length > maxBytes) throw new UploadError(`The file is larger than ${Math.round(maxBytes / 1024 / 1024)} MB.`);
  const mime = sniffMime(data, originalName);
  if (!mime) {
    throw new UploadError('This file type is not supported. Upload a PDF, EPUB, text, image, audio, video or ZIP file.');
  }
  const clean = stripImageMetadata(data, mime);
  const sha256 = sha256Hex(clean);
  const dest = blobPath(sha256);
  await mkdir(path.dirname(dest), { recursive: true });
  const exists = await stat(dest).then(() => true, () => false);
  if (!exists) {
    const tmp = `${dest}.${randomBytes(6).toString('hex')}.tmp`;
    await writeFile(tmp, clean, { mode: 0o640 });
    await rename(tmp, dest).catch(async (err) => {
      await unlink(tmp).catch(() => {});
      throw err;
    });
  }
  await backUp(sha256, clean);
  return { sha256, size: clean.length, mime, path: path.relative(storageRoot(), dest) };
}

/** Absolute path of a stored file from its relative storage path, refusing anything outside the store. */
export function resolveStored(relPath: string) {
  const root = storageRoot();
  const abs = path.resolve(root, relPath);
  if (!abs.startsWith(root + path.sep)) throw new Error('Path outside storage');
  return abs;
}

/**
 * Stores bytes that were already vetted elsewhere (web archive resources): same content-addressed
 * layout and atomic write, but no type sniffing or size rule here.
 */
export async function storeBlob(data: Buffer): Promise<{ sha256: string; size: number; path: string }> {
  const sha256 = sha256Hex(data);
  const dest = blobPath(sha256);
  await mkdir(path.dirname(dest), { recursive: true });
  const exists = await stat(dest).then(() => true, () => false);
  if (!exists) {
    const tmp = `${dest}.${randomBytes(6).toString('hex')}.tmp`;
    await writeFile(tmp, data, { mode: 0o640 });
    await rename(tmp, dest).catch(async (err) => {
      await unlink(tmp).catch(() => {});
      throw err;
    });
  }
  await backUp(sha256, data);
  return { sha256, size: data.length, path: path.relative(storageRoot(), dest) };
}

/** Keeps a copy in the database on hosts without a permanent disk. A failure fails the upload. */
async function backUp(sha256: string, data: Buffer) {
  if (env.STORAGE_BACKUP !== 'database') return;
  await db.insert(schema.fileBlobs).values({ sha256, data }).onConflictDoNothing();
}

/** Deletes a stored file, and its database copy if there is one. */
export async function removeStored(relPath: string) {
  await unlink(resolveStored(relPath)).catch(() => {});
  if (env.STORAGE_BACKUP === 'database') {
    await db.delete(schema.fileBlobs).where(eq(schema.fileBlobs.sha256, path.basename(relPath)));
  }
}

/** Writes files that are in the database but missing on disk. Runs on start; one file at a time. */
export async function restoreFiles() {
  if (env.STORAGE_BACKUP !== 'database') return 0;
  const rows = await db.select({ sha256: schema.fileBlobs.sha256 }).from(schema.fileBlobs);
  let restored = 0;
  for (const { sha256 } of rows) {
    const dest = blobPath(sha256);
    if (await stat(dest).then(() => true, () => false)) continue;
    const [row] = await db.select({ data: schema.fileBlobs.data }).from(schema.fileBlobs).where(eq(schema.fileBlobs.sha256, sha256));
    if (!row) continue;
    await mkdir(path.dirname(dest), { recursive: true });
    const tmp = `${dest}.${randomBytes(6).toString('hex')}.tmp`;
    await writeFile(tmp, row.data, { mode: 0o640 });
    await rename(tmp, dest);
    restored += 1;
  }
  return restored;
}
