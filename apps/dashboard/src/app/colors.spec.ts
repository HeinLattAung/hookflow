import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const css = readFileSync(new URL('./globals.css', import.meta.url), 'utf8');
const tokens = Object.fromEntries(
  [...css.matchAll(/--([\w-]+): light-dark\((#\w{6}), (#\w{6})\)/g)].map(
    ([, name, light, dark]) => [name, { light, dark }],
  ),
) as Record<string, { light: string; dark: string }>;

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light! + 0.05) / (dark! + 0.05);
}

const SURFACES = ['ground', 'stage', 'tint', 'picked'];
const TEXT = ['ink', 'soft', 'good', 'bad', 'wait'];
const MARKS = ['green', 'red', 'amber', 'edge', 'focus'];
const PAIRS: [front: string, back: string, least: number][] = [
  ...TEXT.flatMap((text) =>
    SURFACES.map((back): [string, string, number] => [text, back, 4.5]),
  ),
  ...MARKS.flatMap((mark) =>
    SURFACES.map((back): [string, string, number] => [mark, back, 3]),
  ),
  ['on-action', 'action', 4.5],
  ['on-mark', 'red', 4.5],
  ['on-mark', 'green', 4.5],
];

it.each(PAIRS)('%s on %s has a contrast of %d', (front, back, least) => {
  for (const mode of ['light', 'dark'] as const) {
    const ratio = contrast(tokens[front]![mode], tokens[back]![mode]);
    expect(ratio, mode).toBeGreaterThanOrEqual(least);
  }
});

/** The colours that a part of the page sets for itself. */
const valuesIn = (utility: string) =>
  Object.fromEntries(
    [
      ...css
        .slice(css.indexOf(`@utility ${utility}`))
        .split('}')[0]!
        .matchAll(/--([\w-]+): (#\w{6})/g),
    ].map(([, name, value]) => [name, value]),
  ) as Record<string, string>;

it('keeps the contrast on the band of the public pages', () => {
  const band = valuesIn('night');
  for (const [front, back, least] of [
    ...TEXT.flatMap((text) =>
      ['ground', 'tint'].map((back) => [text, back, 4.5] as const),
    ),
    ['on-action', 'action', 4.5],
    ['on-mark', 'green', 4.5],
    ['edge', 'ground', 3],
  ] as const) {
    const ratio = contrast(band[front]!, band[back]!);
    expect(ratio, `${front} on ${back}`).toBeGreaterThanOrEqual(least);
  }
});

it('keeps the contrast on the navigation and on blue forms', () => {
  const band = { ...valuesIn('framed'), white: '#ffffff' };
  for (const frame of Object.values(tokens.frame!)) {
    for (const front of ['white', 'soft', 'bad', 'action', 'focus', 'red']) {
      const ratio = contrast(band[front as keyof typeof band], frame);
      const least = front === 'red' ? 3 : 4.5;
      expect(ratio, `${front} on ${frame}`).toBeGreaterThanOrEqual(least);
    }
  }
});
