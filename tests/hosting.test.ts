import { rm, stat, readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db, schema } from '@/db';
import * as auth from '@/lib/server/auth';
import { env } from '@/lib/server/env';
import { blobPath, removeStored, restoreFiles, storageRoot, storeBlob, storeUpload } from '@/lib/server/storage';
import { resetDb } from './helpers/db';

/** Options for hosts without a permanent disk or email (docs/DEPLOYMENT.md, Render). */
describe('demo hosting options', () => {
  beforeEach(resetDb);
  afterEach(() => { env.STORAGE_BACKUP = 'off'; env.EMAIL_VERIFICATION = 'on'; });

  it('restores uploads and archived files after the disk is wiped', async () => {
    env.STORAGE_BACKUP = 'database';
    const upload = await storeUpload(Buffer.from('a text file'), 'a.txt', 1000);
    const blob = await storeBlob(Buffer.from([0, 255, 1, 2]));
    await rm(storageRoot(), { recursive: true, force: true });

    expect(await restoreFiles()).toBe(2);
    expect(await readFile(blobPath(upload.sha256), 'utf8')).toBe('a text file');
    expect([...await readFile(blobPath(blob.sha256))]).toEqual([0, 255, 1, 2]);
    expect(await restoreFiles()).toBe(0);
  });

  it('forgets the database copy when a file is deleted', async () => {
    env.STORAGE_BACKUP = 'database';
    const { path, sha256 } = await storeBlob(Buffer.from('gone'));
    await removeStored(path);
    expect(await restoreFiles()).toBe(0);
    await expect(stat(blobPath(sha256))).rejects.toThrow();
  });

  it('keeps nothing in the database by default', async () => {
    await storeBlob(Buffer.from('disk only'));
    expect(await db.select().from(schema.fileBlobs)).toHaveLength(0);
  });

  it('activates accounts at once only when email confirmation is off', async () => {
    const input = { username: 'maya', email: 'maya@example.org', password: 'a long safe passphrase 42' };
    expect((await auth.register(input)).status).toBe('unverified');
    env.EMAIL_VERIFICATION = 'off';
    expect((await auth.register({ ...input, username: 'omar', email: 'omar@example.org' })).status).toBe('active');
  });
});
