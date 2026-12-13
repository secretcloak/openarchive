// Scores the usability test: `npm run sus -- docs/usability/sus-results.csv`
import { readFileSync } from 'node:fs';
import { parseSusCsv, susSummary, SUS_TARGET } from '../src/lib/sus';

const file = process.argv[2] ?? 'docs/usability/sus-results.csv';
const rows = parseSusCsv(readFileSync(file, 'utf8'));
if (rows.length === 0) {
  console.log(`No answers in ${file} yet. Add one row per participant after each session.`);
  process.exit(0);
}
const { scores, average, meetsTarget } = susSummary(rows.map((r) => r.answers));
for (const [i, r] of rows.entries()) console.log(`${r.id.padEnd(6)} ${scores[i].toFixed(1).padStart(5)}`);
console.log(`${'Average'.padEnd(6)} ${average.toFixed(1).padStart(5)}  (target ${SUS_TARGET}: ${meetsTarget ? 'met' : 'not met'})`);
