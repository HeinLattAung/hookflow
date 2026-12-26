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

const SURFACES = ['ground', 'tint', 'picked'];
const TEXT = ['ink', 'soft', 'blue', 'red', 'amber'];
const PAIRS: [front: string, back: string, least: number][] = [
  ...TEXT.flatMap((text) =>
    SURFACES.map((back): [string, string, number] => [text, back, 4.5]),
  ),
  ['red', 'red-tint', 4.5],
  ['on-action', 'action', 4.5],
  ['on-action', 'red', 4.5],
  ['frame-soft', 'frame', 4.5],
  ['control', 'ground', 3],
];

it.each(PAIRS)('%s on %s has a contrast of %d', (front, back, least) => {
  for (const mode of ['light', 'dark'] as const) {
    const ratio = contrast(tokens[front]![mode], tokens[back]![mode]);
    expect(ratio, mode).toBeGreaterThanOrEqual(least);
  }
});

it('keeps the contrast on the band of the public pages', () => {
  const band = Object.fromEntries(
    [
      ...css
        .slice(css.indexOf('@utility night'))
        .split('}')[0]!
        .matchAll(/--([\w-]+): (#\w{6})/g),
    ].map(([, name, value]) => [name, value]),
  ) as Record<string, string>;
  for (const [front, back, least] of [
    ...TEXT.flatMap((text) =>
      ['ground', 'tint'].map((back) => [text, back, 4.5] as const),
    ),
    ['on-action', 'action', 4.5],
    ['on-action', 'blue', 4.5],
    ['control', 'ground', 3],
  ] as const) {
    const ratio = contrast(band[front]!, band[back]!);
    expect(ratio, `${front} on ${back}`).toBeGreaterThanOrEqual(least);
  }
});
