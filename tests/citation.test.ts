/**
 * FR-10: citations in APA, MLA, Chicago, IEEE, BibTeX and RIS for items and archived copies.
 */
import { describe, expect, test } from 'vitest';
import { bibEscape, bibKey, cite, citeAll, parseNames, today, type ItemSource, type SnapshotSource } from '@/lib/citation';

const ITEM: ItemSource = {
  kind: 'item', title: 'Pride and Prejudice', creator: 'Jane Austen', year: 1813, type: 'texts', typeLabel: 'Text',
  url: 'https://openarchive.example/items/pride-and-prejudice', accessed: new Date('2026-12-10T00:00:00Z'),
};
const SNAP: SnapshotSource = {
  kind: 'snapshot', title: 'Example Domain', originalUrl: 'https://www.example.org/', capturedAt: new Date('2026-12-06T10:05:31Z'),
  url: 'https://openarchive.example/archive/20261206100531/https://www.example.org/', accessed: new Date('2026-12-10T00:00:00Z'),
};

describe('names', () => {
  test('splits people and keeps organisations whole', () => {
    expect(parseNames('Jane Austen')).toEqual([{ family: 'Austen', given: 'Jane' }]);
    expect(parseNames('Austen, Jane')).toEqual([{ family: 'Austen', given: 'Jane' }]);
    expect(parseNames('Ludwig van Beethoven')).toEqual([{ family: 'van Beethoven', given: 'Ludwig' }]);
    expect(parseNames('Martin Luther King Jr.')).toEqual([{ family: 'King', given: 'Martin Luther', suffix: 'Jr.' }]);
    expect(parseNames('World Health Organization')).toEqual([{ literal: 'World Health Organization' }]);
    expect(parseNames('Homer')).toEqual([{ literal: 'Homer' }]);
    expect(parseNames('Ada Lovelace; Charles Babbage & NASA')).toHaveLength(3);
    expect(parseNames('  ')).toEqual([]);
    expect(parseNames(null)).toEqual([]);
  });
});

describe('library items', () => {
  test('APA 7', () => {
    expect(cite(ITEM, 'apa').text).toBe('Austen, J. (1813). Pride and Prejudice [Text]. OpenArchive. https://openarchive.example/items/pride-and-prejudice');
    expect(cite(ITEM, 'apa').html).toContain('<i>Pride and Prejudice</i> [Text]');
  });

  test('APA lists two and three authors with an ampersand, and moves the title up without one', () => {
    expect(cite({ ...ITEM, creator: 'Ada Lovelace; Charles Babbage' }, 'apa').text).toMatch(/^Lovelace, A\., & Babbage, C\. \(1813\)/);
    expect(cite({ ...ITEM, creator: 'Ada Lovelace; Charles Babbage; Mary Somerville' }, 'apa').text).toMatch(/^Lovelace, A\., Babbage, C\., & Somerville, M\. \(1813\)/);
    expect(cite({ ...ITEM, creator: null, year: null }, 'apa').text).toBe('Pride and Prejudice [Text]. (n.d.). OpenArchive. https://openarchive.example/items/pride-and-prejudice');
  });

  test('MLA 9 drops the scheme and gives the access date', () => {
    expect(cite(ITEM, 'mla').text).toBe('Austen, Jane. Pride and Prejudice. 1813. OpenArchive, openarchive.example/items/pride-and-prejudice. Accessed 10 Dec. 2026.');
    expect(cite({ ...ITEM, creator: 'A B; C D; E F' }, 'mla').text).toMatch(/^B, A, et al\. /);
    // No doubled punctuation after a question
    expect(cite({ ...ITEM, title: 'Who Was Jane?' }, 'mla').text).toContain('Who Was Jane? 1813.');
  });

  test('Chicago and IEEE', () => {
    expect(cite(ITEM, 'chicago').text).toBe('Austen, Jane. Pride and Prejudice. Text. 1813. OpenArchive. https://openarchive.example/items/pride-and-prejudice.');
    expect(cite(ITEM, 'ieee').text).toBe('J. Austen, Pride and Prejudice. [Text]. OpenArchive, 1813. Accessed: Dec. 10, 2026. [Online]. Available: https://openarchive.example/items/pride-and-prejudice');
    expect(cite({ ...ITEM, creator: 'Martin Luther King Jr.' }, 'ieee').text).toMatch(/^M\. L\. King Jr\., /);
  });

  test('BibTeX escapes special characters and protects the title case', () => {
    const bib = cite({ ...ITEM, title: 'Profit & Loss: 100% {Real}', creator: 'Jane Austen; R_D Team' }, 'bibtex').text;
    expect(bib).toMatch(/^@misc\{austen1813profit,\n/);
    expect(bib).toContain('title        = {{Profit \\& Loss: 100\\% \\{Real\\}}}');
    expect(bib).toContain('author       = {Austen, Jane and {R\\_D Team}}');
    expect(bib).toContain('urldate      = {2026-12-10}');
    expect(bibEscape('a~b^c\\d')).toBe('a\\textasciitilde{}b\\textasciicircum{}c\\textbackslash{}d');
  });

  test('RIS uses the right type per category and CRLF line endings', () => {
    const ris = cite({ ...ITEM, type: 'video', typeLabel: 'Video', creator: 'Ada Lovelace; Charles Babbage' }, 'ris').text;
    expect(ris.split('\r\n')).toEqual([
      'TY  - VIDEO', 'AU  - Lovelace, Ada', 'AU  - Babbage, Charles', 'TI  - Pride and Prejudice', 'PY  - 1813',
      'PB  - OpenArchive', 'M3  - Video', 'UR  - https://openarchive.example/items/pride-and-prejudice', 'Y2  - 2026/12/10', 'ER  -', '',
    ]);
    expect(cite({ ...ITEM, title: 'Line\nbreak' }, 'ris').text).toContain('TI  - Line break\r\n');
  });

  test('HTML output escapes markup in titles', () => {
    const { html } = cite({ ...ITEM, title: '<script>alert(1)</script>' }, 'apa');
    expect(html).not.toContain('<script>');
    expect(html).toContain('<i>&lt;script&gt;alert(1)&lt;/script&gt;</i>');
    expect(cite({ ...ITEM, title: '<b>' }, 'bibtex').html).not.toContain('<b>');
  });
});

describe('archived copies', () => {
  test('give the capture date and point at the permanent copy', () => {
    const all = citeAll(SNAP);
    expect(all.apa.text).toBe(`example.org. (n.d.). Example Domain. Retrieved December 6, 2026, from ${SNAP.url}`);
    expect(all.mla.text).toBe('“Example Domain.” example.org. OpenArchive, 6 Dec. 2026, openarchive.example/archive/20261206100531/https://www.example.org/. Accessed 10 Dec. 2026.');
    expect(all.chicago.text).toBe(`“Example Domain.” example.org. Archived December 6, 2026. OpenArchive. ${SNAP.url}.`);
    expect(all.ieee.text).toBe(`“Example Domain,” example.org. Archived: Dec. 6, 2026. Accessed: Dec. 10, 2026. [Online]. Available: ${SNAP.url}`);
    expect(all.bibtex.text).toContain('note         = {Archived copy of https://www.example.org/, captured 2026-12-06}');
    expect(all.ris.text).toMatch(/^TY {2}- ELEC\r\n/);
    expect(all.ris.text).toContain('DA  - 2026/12/06\r\n');
  });

  test('fall back to the address when the page had no title', () => {
    expect(cite({ ...SNAP, title: null }, 'apa').text).toContain('https://www.example.org/. Retrieved');
    expect(bibKey({ ...SNAP, title: null })).toBe('example2026');
  });

  test('access dates are whole UTC days', () => {
    expect(today(new Date('2026-12-10T23:59:00Z')).toISOString()).toBe('2026-12-10T00:00:00.000Z');
  });
});
