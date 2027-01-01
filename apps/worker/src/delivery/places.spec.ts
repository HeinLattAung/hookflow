import { PLACES, Places } from './places.js';

const NOW = 1_800_000_000_000;

describe('places', () => {
  let places: Places;
  beforeEach(() => (places = new Places()));

  /** Enters as often as it is let in, at most `tries` times. */
  function fill(endpointId: string, tries = PLACES, now = NOW) {
    const left: ((answerMs?: number) => void)[] = [];
    const waits: number[] = [];
    for (let i = 0; i < tries; i++) {
      const entry = places.enter(endpointId, now);
      if ('leave' in entry) left.push(entry.leave);
      else waits.push(entry.waitMs);
    }
    return { count: left.length, waits, leave: left };
  }
  function answered(endpointId: string, answerMs: number, now = NOW) {
    fill(endpointId, 1, now).leave[0]!(answerMs);
  }

  it('gives a new endpoint one place until it has answered', () => {
    const first = fill('a');
    expect(first.count).toBe(1);
    first.leave[0]!(30);
    expect(fill('a').count).toBe(20);
  });

  it('gives a slow endpoint few places, until it is quick again', () => {
    answered('a', 10_000);
    const slow = fill('a');
    expect(slow.count).toBe(5);
    slow.leave.forEach((leave) => leave(50));
    expect(fill('a').count).toBe(20);
  });

  it('notices a slow endpoint before it has answered', () => {
    answered('a', 50);
    expect(fill('a', 6).count).toBe(6);
    expect(fill('a', 1, NOW + 1900).count).toBe(1);
    expect(fill('a', 1, NOW + 2100).count).toBe(0);
  });

  it('keeps places free for quick endpoints, whatever the others do', () => {
    answered('quick', 50);
    for (let i = 0; i < 20; i++) answered(`slow ${i}`, 10_000);
    let used = 0;
    // Again and again, while none of them ever answers.
    for (let now = NOW; now < NOW + 60_000; now += 1000) {
      for (let i = 0; i < 20; i++) used += fill(`slow ${i}`, 10, now).count;
      for (let i = 0; i < 100; i++) used += fill(`new ${i}`, 10, now).count;
    }
    expect(used).toBe(40);
    expect(fill('quick', PLACES, NOW + 60_000).count).toBeGreaterThanOrEqual(
      PLACES - used,
    );
  });

  it('lets a new endpoint in when slow ones have used up their share', () => {
    for (let i = 0; i < 10; i++) answered(`slow ${i}`, 10_000);
    let used = 0;
    for (let i = 0; i < 10; i++) used += fill(`slow ${i}`).count;
    expect(used).toBe(25);
    expect(fill('new').count).toBe(1);
  });

  it('spreads what has to wait over the time the endpoint needs', () => {
    answered('a', 10_000);
    const { waits } = fill('a', 5 + 200);
    // Five places and ten seconds each: one every two seconds.
    expect(waits.slice(0, 3)).toEqual([2000, 4000, 6000]);
    expect(Math.max(...waits)).toBeLessThanOrEqual(60_000);
    const last = waits.slice(30);
    expect(Math.min(...last)).toBeGreaterThanOrEqual(30_000);
    expect(new Set(last).size).toBeGreaterThan(100);
  });

  it('lets a new endpoint answer first, then its burst follows quickly', () => {
    const { waits } = fill('a', 1001);
    expect(Math.min(...waits)).toBeGreaterThanOrEqual(500);
    expect(Math.max(...waits)).toBeLessThan(3100);
  });

  it('learns nothing from a job that sent nothing', () => {
    answered('a', 10_000);
    fill('a', 1).leave[0]!();
    expect(fill('a').count).toBe(5);
  });

  it('forgets an endpoint after an hour without deliveries', () => {
    answered('a', 10_000);
    answered('b', 50, NOW + 61 * 60_000);
    expect(fill('a', PLACES, NOW + 61 * 60_000).count).toBe(1);
  });
});
