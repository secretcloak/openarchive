/**
 * Creates an administrator and a small demo library, so a fresh install has something to show.
 *
 *   npm run db:seed                       # admin + demo items (skips items if any exist)
 *   SEED_ADMIN_PASSWORD=... npm run db:seed
 *
 * Run it on a development or demo database. In production, create the admin and skip the
 * demo items with SEED_DEMO=false.
 */
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { db, pool, schema } from '@/db';
import { hashPassword, type PublicUser } from '@/lib/server/auth';
import { createItem, moderate, type ItemMetadata } from '@/lib/server/items';
import { storeUpload } from '@/lib/server/storage';
import { MAX_UPLOAD_BYTES } from '@/lib/library';
import { images, pdf, wav, zip } from './sample-files';

type Demo = Omit<ItemMetadata, 'tags'> & { tags: string[]; file: () => Buffer; name: string; views: number; daysAgo: number };

const note = (n: number) => 440 * 2 ** ((n - 9) / 12); // semitones from C4

const DEMO: Demo[] = [
  {
    title: 'Sonnet 18: Shall I compare thee to a summer’s day?', creator: 'William Shakespeare', year: 1609, type: 'texts',
    language: 'en', license: 'public-domain', tags: ['poetry', 'sonnet', 'renaissance'], name: 'sonnet-18.txt', views: 412, daysAgo: 9,
    description: 'One of the best-known sonnets in English, first printed in the 1609 quarto of Shakespeare’s Sonnets.',
    file: () => Buffer.from(`Sonnet 18
William Shakespeare (1609)

Shall I compare thee to a summer's day?
Thou art more lovely and more temperate:
Rough winds do shake the darling buds of May,
And summer's lease hath all too short a date;
Sometime too hot the eye of heaven shines,
And often is his gold complexion dimm'd;
And every fair from fair sometime declines,
By chance or nature's changing course untrimm'd;
But thy eternal summer shall not fade,
Nor lose possession of that fair thou ow'st;
Nor shall death brag thou wander'st in his shade,
When in eternal lines to time thou grow'st:
So long as men can breathe or eyes can see,
So long lives this, and this gives life to thee.
`),
  },
  {
    title: 'The Raven (opening stanzas)', creator: 'Edgar Allan Poe', year: 1845, type: 'texts', language: 'en',
    license: 'public-domain', tags: ['poetry', 'gothic', 'american literature'], name: 'the-raven.txt', views: 268, daysAgo: 8,
    description: 'The first two stanzas of Poe’s narrative poem, published in January 1845.',
    file: () => Buffer.from(`The Raven
Edgar Allan Poe (1845)

Once upon a midnight dreary, while I pondered, weak and weary,
Over many a quaint and curious volume of forgotten lore—
While I nodded, nearly napping, suddenly there came a tapping,
As of some one gently rapping, rapping at my chamber door.
"'Tis some visitor," I muttered, "tapping at my chamber door—
            Only this and nothing more."

Ah, distinctly I remember it was in the bleak December;
And each separate dying ember wrought its ghost upon the floor.
Eagerly I wished the morrow;—vainly I had sought to borrow
From my books surcease of sorrow—sorrow for the lost Lenore—
For the rare and radiant maiden whom the angels name Lenore—
            Nameless here for evermore.
`),
  },
  {
    title: 'The Gettysburg Address', creator: 'Abraham Lincoln', year: 1863, type: 'texts', language: 'en',
    license: 'public-domain', tags: ['speech', 'history', 'united states'], name: 'gettysburg-address.txt', views: 351, daysAgo: 7,
    description: 'Lincoln’s address at the dedication of the Soldiers’ National Cemetery in Gettysburg, 19 November 1863 (Bliss copy).',
    file: () => Buffer.from(`The Gettysburg Address
Abraham Lincoln, 19 November 1863

Four score and seven years ago our fathers brought forth on this continent, a new nation, conceived in Liberty, and dedicated to the proposition that all men are created equal.

Now we are engaged in a great civil war, testing whether that nation, or any nation so conceived and so dedicated, can long endure. We are met on a great battle-field of that war. We have come to dedicate a portion of that field, as a final resting place for those who here gave their lives that that nation might live. It is altogether fitting and proper that we should do this.

But, in a larger sense, we can not dedicate—we can not consecrate—we can not hallow—this ground. The brave men, living and dead, who struggled here, have consecrated it, far above our poor power to add or detract. The world will little note, nor long remember what we say here, but it can never forget what they did here. It is for us the living, rather, to be dedicated here to the unfinished work which they who fought here have thus far so nobly advanced. It is rather for us to be here dedicated to the great task remaining before us—that from these honored dead we take increased devotion to that cause for which they gave the last full measure of devotion—that we here highly resolve that these dead shall not have died in vain—that this nation, under God, shall have a new birth of freedom—and that government of the people, by the people, for the people, shall not perish from the earth.
`),
  },
  {
    title: 'Pride and Prejudice, Chapter 1 (opening)', creator: 'Jane Austen', year: 1813, type: 'texts', language: 'en',
    license: 'public-domain', tags: ['novel', 'regency', 'english literature'], name: 'pride-and-prejudice-ch1.txt', views: 530, daysAgo: 6,
    description: 'The famous opening of Austen’s 1813 novel.',
    file: () => Buffer.from(`Pride and Prejudice
Jane Austen (1813)

Chapter 1

It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.

However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered the rightful property of some one or other of their daughters.

"My dear Mr. Bennet," said his lady to him one day, "have you heard that Netherfield Park is let at last?"

Mr. Bennet replied that he had not.

"But it is," returned she; "for Mrs. Long has just been here, and she told me all about it."

Mr. Bennet made no answer.
`),
  },
  {
    title: 'A Short Guide to Open Licences', creator: 'OpenArchive', year: 2026, type: 'texts', language: 'en',
    license: 'cc-by-4.0', tags: ['guide', 'licensing', 'creative commons'], name: 'open-licences-guide.pdf', views: 190, daysAgo: 2,
    description: 'A one-page introduction to the licences OpenArchive accepts and what each one lets you do.',
    file: () => pdf('A Short Guide to Open Licences', [
      'Everything in OpenArchive is shared under an open licence. That means you may read, download and share it without asking first, as long as you follow the licence.',
      'Public Domain and CC0: no conditions. Use the work for anything, including commercial projects. Giving credit is polite but not required.',
      'CC BY: you may reuse and adapt the work for any purpose, as long as you credit the creator and link to the licence.',
      'CC BY-SA: like CC BY, but if you adapt the work you must share your version under the same licence.',
      'CC BY-NC and CC BY-NC-SA: reuse with credit, but not for commercial purposes.',
      'CC BY-ND: you may share unchanged copies with credit, but not adapted versions.',
      'MIT, Apache 2.0, BSD and GPL are software licences. The first three are permissive; the GPL asks that changed versions stay open too.',
      'Every item page shows its licence badge, a SHA-256 fingerprint to check your download, and a ready-made citation.',
    ]),
  },
  {
    title: 'Dunes at Dusk', creator: 'OpenArchive Studio', year: 2026, type: 'images', language: 'other',
    license: 'cc0-1.0', tags: ['generative', 'landscape', 'abstract'], name: 'dunes-at-dusk.png', views: 305, daysAgo: 5,
    description: 'A generative landscape of layered dunes under a warm evening sky.', file: images.dunes,
  },
  {
    title: 'Tide Lines', creator: 'OpenArchive Studio', year: 2026, type: 'images', language: 'other',
    license: 'cc0-1.0', tags: ['generative', 'sea', 'abstract'], name: 'tide-lines.png', views: 144, daysAgo: 4,
    description: 'Diagonal light over deep water, drawn entirely from sine waves.', file: images.tide,
  },
  {
    title: 'Colour Grid Study', creator: 'OpenArchive Studio', year: 2026, type: 'images', language: 'other',
    license: 'cc-by-4.0', tags: ['generative', 'pattern', 'colour'], name: 'colour-grid.png', views: 98, daysAgo: 3,
    description: 'A grid of the six OpenArchive category colours, arranged by a simple formula.', file: images.grid,
  },
  {
    title: 'Concert A Tuning Tone (440 Hz)', creator: 'OpenArchive Studio', year: 2026, type: 'audio', language: 'other',
    license: 'cc0-1.0', tags: ['tuning', 'tone', 'music'], name: 'a440.wav', views: 77, daysAgo: 3,
    description: 'Four seconds of a pure 440 Hz sine tone for tuning instruments.', file: () => wav([[440, 4]]),
  },
  {
    title: 'C Major Scale', creator: 'OpenArchive Studio', year: 2026, type: 'audio', language: 'other',
    license: 'cc0-1.0', tags: ['scale', 'music', 'education'], name: 'c-major-scale.wav', views: 121, daysAgo: 1,
    description: 'An ascending C major scale, one note every half second. Handy for ear training.',
    file: () => wav([0, 2, 4, 5, 7, 9, 11, 12].map((n) => [note(n), 0.5] as [number, number])),
  },
  {
    title: 'hello-archive: fetch an item from the OpenArchive API', creator: 'Folk Valley', year: 2026, type: 'software',
    language: 'en', license: 'mit', tags: ['api', 'javascript', 'example'], name: 'hello-archive.zip', views: 156, daysAgo: 1,
    description: 'A tiny Node.js example that searches the public API and prints each result with its licence.',
    file: () => zip([
      { name: 'hello-archive/README.md', content: '# hello-archive\n\nRun `node index.mjs "search words"` with Node.js 18 or newer.\n\nSet OPENARCHIVE_URL to point at another server.\n' },
      { name: 'hello-archive/index.mjs', content: "const base = process.env.OPENARCHIVE_URL ?? 'http://localhost:3000';\nconst q = process.argv[2] ?? '';\nconst res = await fetch(`${base}/api/v1/items?q=${encodeURIComponent(q)}`);\nconst { data, meta } = await res.json();\nconsole.log(`${meta.total} result(s)`);\nfor (const item of data) console.log(`- ${item.title} (${item.license.id}) ${item.url}`);\n" },
      { name: 'hello-archive/LICENSE', content: 'MIT License\n\nCopyright (c) 2026 Folk Valley\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software, to deal in the Software without restriction.\n' },
    ]),
  },
];

async function ensureAdmin(): Promise<PublicUser> {
  const username = process.env.SEED_ADMIN_USERNAME ?? 'admin';
  const email = process.env.SEED_ADMIN_EMAIL ?? 'admin@openarchive.local';
  const [existing] = await db.select().from(schema.users).where(eq(schema.users.username, username)).limit(1);
  if (existing) {
    console.log(`Admin "${username}" already exists.`);
    return existing;
  }
  const password = process.env.SEED_ADMIN_PASSWORD ?? randomBytes(12).toString('base64url');
  const [user] = await db
    .insert(schema.users)
    .values({ username, email, passwordHash: await hashPassword(password), role: 'admin', status: 'active', displayName: 'Administrator' })
    .returning();
  console.log(`Created admin "${username}" <${email}>${process.env.SEED_ADMIN_PASSWORD ? '' : ` with password: ${password}`}`);
  return user;
}

async function seedItems(admin: PublicUser) {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.items);
  if (n > 0) {
    console.log(`The library already has ${n} items; skipping demo items.`);
    return;
  }
  for (const demo of DEMO) {
    const { file, name, views, daysAgo, ...metadata } = demo;
    const stored = await storeUpload(file(), name, MAX_UPLOAD_BYTES);
    const item = await createItem(admin.id, metadata, { ...stored, originalName: name });
    await moderate(item.id, admin, 'approve');
    const published = new Date(Date.now() - daysAgo * 86_400_000);
    await db.update(schema.items)
      .set({ viewCount: views, downloadCount: Math.round(views / 6), publishedAt: published, createdAt: published })
      .where(eq(schema.items.id, item.id));
    // Spread some of the views over the last week for "Trending this week"
    for (let d = 0; d < Math.min(daysAgo + 1, 7); d++) {
      const v = Math.round((views / 12) * (1 + ((item.id * 7 + d * 3) % 5) / 4));
      await db.insert(schema.itemDailyStats).values({
        itemId: item.id, day: sql`current_date - ${d}::int`, views: v, downloads: Math.round(v / 6),
      });
    }
    console.log(`  + ${metadata.title}`);
  }
  console.log(`Added ${DEMO.length} demo items.`);
}

(async () => {
  const admin = await ensureAdmin();
  if (process.env.SEED_DEMO !== 'false') await seedItems(admin);
})()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
