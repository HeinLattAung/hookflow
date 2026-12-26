import { describe, expect, it } from 'vitest';
import { placesOf } from './route';

const at = (...seconds: number[]) => seconds.map((second) => second * 1000);

describe('placesOf', () => {
  it('starts at the left and keeps marks apart', () => {
    expect(placesOf(at(0), 70, 10)).toEqual([0]);
    expect(placesOf(at(0, 5, 35), 70, 10)).toEqual([0, 10, 20]);
  });

  it('gives the same time the same length in every row', () => {
    const short = placesOf(at(0, 5, 35, 155), 70, 10);
    const long = placesOf(at(0, 5, 35, 155, 755), 70, 10);
    expect(long.slice(0, 4)).toEqual(short);
    expect(long[4]).toBeGreaterThan(long[3]! + 25);
  });

  it('never leaves its space', () => {
    // The receiver asked for an hour, three times.
    const places = placesOf(at(0, 3600, 7200, 10_800, 10_801), 70, 10);
    expect(places.at(-1)).toBe(70);
    expect(places[3]).toBe(60);
    expect(placesOf([], 70, 10)).toEqual([]);
  });
});
