import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLOUR_GROUPS, contrast, parseColour, TEXT_PAIRS, themes } from '@/lib/design-tokens';

const css = readFileSync('src/app/globals.css', 'utf8');
const { light, dark, darkBySystem } = themes(css);

describe('design tokens', () => {
  it('computes WCAG contrast', () => {
    expect(contrast('#000', '#fff')).toBeCloseTo(21, 5);
    expect(contrast('#777', '#fff')).toBeCloseTo(4.48, 2);
    expect(parseColour('rgb(255, 0, 10)')).toEqual([255, 0, 10]);
  });

  it('declares every colour token in both themes', () => {
    for (const t of COLOUR_GROUPS.flatMap((g) => g.tokens)) {
      expect(light[t], t).toMatch(/^#/);
      expect(dark[t], t).toMatch(/^#/);
    }
  });

  it('keeps the two dark-theme blocks identical (device setting and Reading preferences)', () => {
    expect(darkBySystem).toEqual(dark);
  });

  for (const [mode, tokens] of [['light', light], ['dark', dark]] as const) {
    it(`meets WCAG AA for every text pair in ${mode} mode`, () => {
      const failures = TEXT_PAIRS.map((p) => ({ ...p, ratio: contrast(tokens[p.fg], tokens[p.bg]) }))
        .filter((p) => p.ratio < p.min)
        .map((p) => `${p.fg} on ${p.bg} (${p.use}): ${p.ratio.toFixed(2)} < ${p.min}`);
      expect(failures).toEqual([]);
    });
  }
});
