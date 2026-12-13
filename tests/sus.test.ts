import { describe, expect, it } from 'vitest';
import { parseSusCsv, susScore, susSummary, SUS_STATEMENTS } from '@/lib/sus';

describe('System Usability Scale', () => {
  it('has the ten standard statements, odd ones positive', () => {
    expect(SUS_STATEMENTS).toHaveLength(10);
    expect(SUS_STATEMENTS[0]).toMatch(/like to use/);
    expect(SUS_STATEMENTS[1]).toMatch(/complex/);
  });

  it('scores the best, worst and neutral forms', () => {
    expect(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1])).toBe(100);
    expect(susScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5])).toBe(0);
    expect(susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 3])).toBe(50);
  });

  it('matches a worked example', () => {
    // odd: (4-1)+(4-1)+(5-1)+(4-1)+(4-1) = 16; even: (5-2)+(5-1)+(5-2)+(5-2)+(5-1) = 17; (16 + 17) × 2.5 = 82.5
    expect(susScore([4, 2, 4, 1, 5, 2, 4, 2, 4, 1])).toBe(82.5);
  });

  it('rejects incomplete or out-of-range forms', () => {
    expect(() => susScore([3, 3, 3])).toThrow(/10 answers/);
    expect(() => susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 6])).toThrow(/Answer 10/);
    expect(() => susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 2.5])).toThrow(/whole number/);
  });

  it('averages several people against the target of 70', () => {
    const s = susSummary([[5, 1, 5, 1, 5, 1, 5, 1, 5, 1], [3, 3, 3, 3, 3, 3, 3, 3, 3, 3]]);
    expect(s.scores).toEqual([100, 50]);
    expect(s.average).toBe(75);
    expect(s.meetsTarget).toBe(true);
  });

  it('reads the results CSV, skipping comments and blank lines', () => {
    const rows = parseSusCsv('# comment\nparticipant,q1,q2,q3,q4,q5,q6,q7,q8,q9,q10\n\nP1,4,2,4,1,5,2,4,2,4,1\n');
    expect(rows).toEqual([{ id: 'P1', answers: [4, 2, 4, 1, 5, 2, 4, 2, 4, 1] }]);
    expect(() => parseSusCsv('h\nP2,1,2')).toThrow(/Row 2 \(P2\)/);
  });
});
