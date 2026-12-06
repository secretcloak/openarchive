/**
 * Generates small sample files for the demo library, so a fresh install is not empty.
 * Everything here is either public domain (old texts) or made by this script (CC0).
 */
import { crc32, deflateSync } from 'node:zlib';

// ---------- PNG ----------
function pngChunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** An RGB PNG drawn by a function of (x, y) returning [r, g, b]. */
export function png(width: number, height: number, pixel: (x: number, y: number) => [number, number, number]) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    raw[row] = 0; // no filter
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixel(x, y);
      raw.writeUInt8(r, row + 1 + x * 3);
      raw.writeUInt8(g, row + 2 + x * 3);
      raw.writeUInt8(b, row + 3 + x * 3);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => clamp(v + (b[i] - v) * t)) as [number, number, number];

export const images = {
  dunes: () =>
    png(960, 640, (x, y) => {
      const wave = Math.sin(x / 90 + Math.sin(y / 140) * 2) * 40 + Math.sin(x / 31) * 6;
      const band = (y + wave) / 640;
      const sky: [number, number, number] = [246, 214, 170];
      const sand: [number, number, number] = [176, 96, 58];
      return band < 0.42 ? mix([250, 238, 214], sky, band / 0.42) : mix(sky, sand, Math.min(1, (band - 0.42) / 0.58 + ((x * 7 + y * 13) % 11) / 400));
    }),
  tide: () =>
    png(960, 640, (x, y) => {
      const t = Math.sin((x + y * 0.6) / 48) * 0.5 + 0.5;
      const depth = y / 640;
      return mix(mix([31, 111, 139], [18, 52, 86], depth), [210, 236, 240], t * (1 - depth) * 0.55);
    }),
  grid: () =>
    png(960, 640, (x, y) => {
      const cx = Math.floor(x / 80);
      const cy = Math.floor(y / 80);
      const palette: [number, number, number][] = [[122, 75, 42], [107, 63, 160], [176, 58, 72], [31, 111, 139], [47, 107, 58], [244, 236, 220]];
      const c = palette[(cx * 3 + cy * 5 + ((cx * cy) % 4)) % palette.length];
      const edge = x % 80 < 4 || y % 80 < 4;
      return edge ? [250, 248, 244] : c;
    }),
};

// ---------- WAV ----------
/** A mono 16-bit WAV with notes given as [frequency Hz, seconds]. */
export function wav(notes: [number, number][], rate = 16000) {
  const samples: number[] = [];
  for (const [freq, secs] of notes) {
    const n = Math.round(secs * rate);
    for (let i = 0; i < n; i++) {
      const env = Math.min(1, i / 400, (n - i) / 1600); // soft attack and release
      samples.push(freq ? Math.sin((2 * Math.PI * freq * i) / rate) * 0.35 * env : 0);
    }
  }
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(s * 32767), i * 2));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'latin1');
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8, 'latin1');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'latin1');
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

// ---------- PDF ----------
/** A one-page PDF with a title and wrapped paragraphs in Times. */
export function pdf(title: string, paragraphs: string[]) {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);
  const lines: string[] = [];
  for (const p of paragraphs) {
    let line = '';
    for (const word of p.split(/\s+/)) {
      if ((line + ' ' + word).trim().length > 82) {
        lines.push(line.trim());
        line = word;
      } else line += ` ${word}`;
    }
    lines.push(line.trim(), '');
  }
  const content = [
    'BT /F1 22 Tf 72 760 Td', `(${esc(title)}) Tj`, 'ET',
    'BT /F2 11 Tf 15 TL 72 720 Td',
    ...lines.map((l) => `(${esc(l)}) '`),
    'ET',
  ].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

// ---------- ZIP (stored, no compression) ----------
export function zip(files: { name: string; content: string }[]) {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const data = Buffer.from(f.content, 'utf8');
    const name = Buffer.from(f.name, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, data);
    centrals.push(central, name);
    offset += 30 + name.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}
