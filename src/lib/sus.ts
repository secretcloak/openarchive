/**
 * System Usability Scale (Brooke, 1996). Each person answers ten statements from 1 (strongly
 * disagree) to 5 (strongly agree). Odd statements are positive: score = answer − 1. Even
 * statements are negative: score = 5 − answer. The sum (0–40) times 2.5 gives 0–100.
 * The proposal's target is an average of at least 70.
 */
export const SUS_STATEMENTS = [
  'I think that I would like to use this website frequently.',
  'I found the website unnecessarily complex.',
  'I thought the website was easy to use.',
  'I think that I would need the support of a technical person to be able to use this website.',
  'I found the various functions in this website were well integrated.',
  'I thought there was too much inconsistency in this website.',
  'I would imagine that most people would learn to use this website very quickly.',
  'I found the website very cumbersome to use.',
  'I felt very confident using the website.',
  'I needed to learn a lot of things before I could get going with this website.',
] as const;

export const SUS_TARGET = 70;

/** One person's SUS score (0–100) from their ten answers, each 1–5. */
export function susScore(answers: readonly number[]): number {
  if (answers.length !== 10) throw new Error(`A SUS form has 10 answers, got ${answers.length}.`);
  const sum = answers.reduce((total, a, i) => {
    if (!Number.isInteger(a) || a < 1 || a > 5) throw new Error(`Answer ${i + 1} must be a whole number from 1 to 5, got ${a}.`);
    return total + (i % 2 === 0 ? a - 1 : 5 - a);
  }, 0);
  return sum * 2.5;
}

/** Scores for several people, their average, and whether the average meets the target. */
export function susSummary(people: readonly (readonly number[])[]) {
  const scores = people.map(susScore);
  const average = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : NaN;
  return { scores, average, meetsTarget: average >= SUS_TARGET };
}

/**
 * Reads the results CSV (header row, then one row per person: an id and ten answers) and
 * returns the participant ids with their answers. Blank lines and lines starting with # are skipped.
 */
export function parseSusCsv(text: string) {
  const rows = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  return rows.slice(1).map((line, n) => {
    const [id, ...rest] = line.split(',').map((c) => c.trim());
    const answers = rest.slice(0, 10).map(Number);
    if (answers.length !== 10 || answers.some((a) => Number.isNaN(a))) {
      throw new Error(`Row ${n + 2} (${id || 'no id'}) needs ten answers from 1 to 5.`);
    }
    return { id, answers };
  });
}
