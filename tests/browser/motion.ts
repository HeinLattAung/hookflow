import type { Page } from '@playwright/test';
import { expect } from './fixtures.ts';

export interface Move {
  /** The tag of what moved. */
  tag: string;
  properties: string[];
  ms: number;
}

/** Notes everything that moves, from the next page on. Call `take` for it. */
export async function watchMotion(page: Page) {
  await page.addInitScript(() => {
    const seen = new Map<string, Move>();
    Object.assign(window, { seen });
    const skip = ['offset', 'computedOffset', 'easing', 'composite'];
    const look = () => {
      for (const { effect } of document.getAnimations()) {
        const { target } = effect as KeyframeEffect;
        const { duration, iterations } = effect!.getTiming();
        // A spinner and a loading shape go on until something arrives.
        if (iterations === Infinity || !duration) continue;
        const properties = (effect as KeyframeEffect)
          .getKeyframes()
          .flatMap(Object.keys)
          .filter((name) => !skip.includes(name));
        const tag = target!.tagName.toLowerCase();
        const ms = Number(duration);
        seen.set([tag, ...properties, ms].join(' '), { tag, properties, ms });
      }
      requestAnimationFrame(look);
    };
    look();
  });
  /** What moved since the last time. */
  return () =>
    page.evaluate(() => {
      const { seen } = window as unknown as { seen: Map<string, Move> };
      const all = [...seen.values()];
      seen.clear();
      return all;
    });
}

/** The rules in DESIGN.md. */
export function expectCheap(moved: Move[], action: string) {
  expect(moved.length, action).toBeGreaterThan(0);
  for (const { tag, properties, ms } of moved) {
    expect(
      ['opacity', 'scale', 'translate', 'rotate'],
      `${action}: ${tag}`,
    ).toEqual(expect.arrayContaining(properties));
    expect(ms, `${action}: ${tag}`).toBeLessThanOrEqual(300);
  }
}
