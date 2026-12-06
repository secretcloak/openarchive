/**
 * Pure library helpers: file type detection, metadata stripping, search parameters (FR-11 to FR-14, NFR-13).
 */
import { describe, expect, test } from 'vitest';
import { sniffMime, stripJpeg, stripPng } from '@/lib/server/storage';
import { formatBytes, parseSearchParams, parseTags, searchQuery } from '@/lib/library';
import { slugify, validateMetadata, ItemFormError } from '@/lib/server/items';
import { images, pdf, wav, zip } from '../scripts/sample-files';

describe('file type detection', () => {
  test('recognises allowed types from their bytes, not their names', () => {
    expect(sniffMime(pdf('T', ['x']), 'evil.exe')).toBe('application/pdf');
    expect(sniffMime(images.grid(), 'photo.pdf')).toBe('image/png');
    expect(sniffMime(wav([[440, 0.1]]))).toBe('audio/wav');
    expect(sniffMime(zip([{ name: 'a.txt', content: 'hi' }]))).toBe('application/zip');
    expect(sniffMime(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffMime(Buffer.from('GIF89a......'))).toBe('image/gif');
  });

  test('accepts plain text only with a .txt name and valid UTF-8', () => {
    expect(sniffMime(Buffer.from('Hello, wörld'), 'notes.txt')).toBe('text/plain');
    expect(sniffMime(Buffer.from('Hello'), 'notes.html')).toBeNull();
    expect(sniffMime(Buffer.from([0x48, 0x00, 0x49]), 'bin.txt')).toBeNull();
    expect(sniffMime(Buffer.from([0xc3, 0x28]), 'bad.txt')).toBeNull();
  });

  test('rejects scripts, HTML and SVG even when renamed', () => {
    expect(sniffMime(Buffer.from('<svg onload="alert(1)"></svg>'), 'x.svg')).toBeNull();
    expect(sniffMime(Buffer.from('<!doctype html><script>alert(1)</script>'), 'x.pdf')).toBeNull();
    expect(sniffMime(Buffer.from('MZ\x90\x00'), 'setup.zip')).toBeNull();
  });
});

describe('metadata stripping', () => {
  test('removes EXIF and IPTC segments from JPEGs but keeps the image data', () => {
    const seg = (marker: number, body: string) => {
      const b = Buffer.from(body, 'latin1');
      const head = Buffer.from([0xff, marker, 0, 0]);
      head.writeUInt16BE(b.length + 2, 2);
      return Buffer.concat([head, b]);
    };
    const jpeg = Buffer.concat([
      Buffer.from([0xff, 0xd8]),
      seg(0xe0, 'JFIF\0'),
      seg(0xe1, 'Exif\0\0GPS 51.5N 0.1W'),
      seg(0xed, 'Photoshop IPTC'),
      Buffer.from([0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]),
    ]);
    const out = stripJpeg(jpeg);
    expect(out.includes(Buffer.from('GPS'))).toBe(false);
    expect(out.includes(Buffer.from('IPTC'))).toBe(false);
    expect(out.includes(Buffer.from('JFIF'))).toBe(true);
    expect(out.subarray(-5)).toEqual(Buffer.from([1, 2, 3, 0xff, 0xd9]));
  });

  test('removes text and EXIF chunks from PNGs', () => {
    const base = images.grid();
    const chunk = (type: string, body: string) => {
      const b = Buffer.from(body);
      const len = Buffer.alloc(4);
      len.writeUInt32BE(b.length);
      return Buffer.concat([len, Buffer.from(type), b, Buffer.alloc(4)]);
    };
    // Insert tEXt and eXIf right after IHDR (8-byte signature + 25-byte IHDR chunk)
    const withMeta = Buffer.concat([base.subarray(0, 33), chunk('tEXt', 'Author\0Secret'), chunk('eXIf', 'GPS'), base.subarray(33)]);
    const out = stripPng(withMeta);
    expect(out.includes(Buffer.from('Secret'))).toBe(false);
    expect(out.includes(Buffer.from('eXIf'))).toBe(false);
    expect(out).toEqual(base);
  });
});

describe('search parameters (FR-12)', () => {
  test('keeps valid values and drops unknown ones', () => {
    const p = parseSearchParams({ q: '  jazz ', type: 'audio', language: 'xx', license: 'cc0-1.0', year_from: '1950', year_to: '1920', page: '3', sort: 'evil' });
    expect(p).toMatchObject({ q: 'jazz', type: 'audio', language: '', license: 'cc0-1.0', yearFrom: 1920, yearTo: 1950, page: 3, sort: 'relevance' });
  });

  test('defaults to newest without keywords and clamps paging', () => {
    expect(parseSearchParams({ sort: 'relevance', page: '-4', limit: '1000' })).toMatchObject({ sort: 'newest', page: 1, limit: 100 });
  });

  test('builds short, round-trippable URLs', () => {
    const p = parseSearchParams({ q: 'maps', type: 'images', page: '2' });
    expect(searchQuery(p)).toBe('?q=maps&type=images&page=2');
    expect(parseSearchParams(Object.fromEntries(new URLSearchParams(searchQuery(p))))).toEqual(p);
    expect(searchQuery(p, { page: 1, type: '' })).toBe('?q=maps');
  });
});

describe('item metadata (FR-14)', () => {
  const valid = { title: 'Sonnets', type: 'texts', license: 'public-domain', language: 'en', year: '1609', tags: 'Poetry, poetry,  Sonnet ', declaration: 'on' };

  test('accepts valid metadata and cleans tags', () => {
    expect(validateMetadata(valid)).toMatchObject({ title: 'Sonnets', year: 1609, tags: ['poetry', 'sonnet'], creator: null });
  });

  test('reports each problem against its field', () => {
    try {
      validateMetadata({ title: 'x', type: 'movies', license: 'all-rights-reserved', year: '3000' });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(ItemFormError);
      expect(Object.keys((err as ItemFormError).errors).sort()).toEqual(['declaration', 'license', 'title', 'type', 'year']);
    }
  });

  test('slugs are readable, ASCII and unique', () => {
    const a = slugify('Café Müller: Ünïcode & “Quotes”!');
    expect(a).toMatch(/^cafe-muller-unicode-quotes-[a-f0-9]{6}$/);
    expect(slugify('Café Müller: Ünïcode & “Quotes”!')).not.toBe(a);
    expect(slugify('!!!')).toMatch(/^item-[a-f0-9]{6}$/);
  });

  test('helpers', () => {
    expect(parseTags(['A', 'a', ' b '])).toEqual(['a', 'b']);
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(50 * 1024 * 1024)).toBe('50 MB');
  });
});
