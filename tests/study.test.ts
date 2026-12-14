import { describe, expect, it } from 'vitest';
import { STUDY_TASKS, deviceLabel, formatSeconds, looksLikeApa } from '@/lib/study';

const appUrl = 'https://openarchive.example';

describe('usability test helpers', () => {
  it('has the six tasks of docs/USABILITY.md, without naming the buttons', () => {
    expect(STUDY_TASKS).toHaveLength(6);
    const ctx = { appUrl, username: 'test_p1_abcde', password: 'secret' };
    for (const t of STUDY_TASKS) expect(t.text(ctx)).not.toMatch(/Archive now|Link Doctor|Cite\b/);
    expect(STUDY_TASKS[5].text(ctx)).toContain('test_p1_abcde');
    expect(STUDY_TASKS[3].material!(ctx)).toContain(`${appUrl}/pages/seminar-2019`);
  });

  it('recognises an APA reference from this site', () => {
    expect(looksLikeApa(`Lincoln, A. (1863). The Gettysburg Address [Text]. OpenArchive. ${appUrl}/items/gettysburg`, appUrl)).toBe(true);
    expect(looksLikeApa(`The Gettysburg Address [Text]. (n.d.). OpenArchive. ${appUrl}/items/gettysburg`, appUrl)).toBe(true);
    // MLA has no year in brackets
    expect(looksLikeApa(`Lincoln, Abraham. "The Gettysburg Address." OpenArchive, 1863, ${appUrl}/items/gettysburg.`, appUrl)).toBe(false);
    expect(looksLikeApa('', appUrl)).toBe(false);
  });

  it('labels devices roughly', () => {
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1')).toBe('Phone, Safari');
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0')).toBe('Computer, Edge');
    expect(deviceLabel(null)).toBe('Computer, other browser');
  });

  it('formats times as m:ss', () => {
    expect(formatSeconds(5)).toBe('0:05');
    expect(formatSeconds(125)).toBe('2:05');
  });
});
