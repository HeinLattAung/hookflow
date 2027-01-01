import { describe, expect, it } from 'vitest';
import {
  healthOf,
  linesOf,
  onlyEndpoint,
  outagesOf,
  summarize,
} from './timetable';
import type { Analytics, Counts, DeliveryStatus } from './types';

const at = (seconds: number) => new Date(seconds * 1000).toISOString();
const route = (
  id: string,
  status: DeliveryStatus,
  seconds: number[],
  next?: number,
) => ({
  id,
  status,
  eventType: 'x',
  endpointId: 'e',
  attemptCount: seconds.length,
  attemptTimes: seconds.map(at),
  nextAttemptAt: next === undefined ? null : at(next),
  createdAt: at(seconds[0]!),
});

describe('linesOf', () => {
  it('uses a line again once it is free', () => {
    const routes = [
      route('a', 'dead', [0, 600]),
      route('b', 'succeeded', [60, 70]),
      route('c', 'succeeded', [200, 210]), // after b
      route('d', 'succeeded', [220, 230]), // too close to c
      route('e', 'succeeded', [700, 710]), // after a
    ];
    expect(linesOf(routes)).toEqual([0, 1, 1, 2, 0]);
  });

  it('keeps the line until the next attempt has come', () => {
    const waiting = route('a', 'pending', [0], 600);
    expect(linesOf([waiting, route('b', 'dead', [300])])).toEqual([0, 1]);
  });
});

describe('outagesOf', () => {
  it('joins failures of several deliveries, without the one that arrived', () => {
    const routes = [
      route('a', 'dead', [100, 300]),
      route('b', 'succeeded', [200, 400, 650]),
    ];
    expect(outagesOf(routes)).toEqual([{ start: 100_000, end: 400_000 }]);
  });

  it('does not call one unlucky delivery an outage', () => {
    expect(outagesOf([route('a', 'dead', [0, 10, 40])])).toEqual([]);
    const far = [route('a', 'dead', [0]), route('b', 'dead', [900])];
    expect(outagesOf(far)).toEqual([]);
  });
});

describe('summarize', () => {
  const read = (
    counts: Partial<Counts>,
    openFailures: Analytics['openFailures'] = [],
    events = 1,
  ) => {
    const deliveries = {
      succeeded: 0,
      late: 0,
      unfinished: 0,
      dead: 0,
      canceled: 0,
      ...counts,
    };
    const analytics = { deliveries, openFailures, events } as Analytics;
    return summarize(analytics, '24 hours', (id) => `${id}.test`);
  };

  it('says what needs someone, and where', () => {
    const one = read({ succeeded: 9, dead: 1 }, [
      { endpointId: 'a', count: 1 },
    ]);
    expect(one.title).toBe('1 delivery did not reach a.test');
    expect(one.text).toBe('In the last 24 hours, 9 of 10 deliveries arrived.');
    expect(one.endpointId).toBe('a');
    // The chart shows more failures than the title, so the text says why.
    const again = read({ dead: 2 }, [{ endpointId: 'a', count: 1 }]);
    expect(again.text).toContain('also counts failures that were sent again');
    const capped = read({ dead: 2000 }, [{ endpointId: 'a', count: 1000 }]);
    expect(capped.text).not.toContain('sent again');
    const two = read({}, [
      { endpointId: 'a', count: 2 },
      { endpointId: 'b', count: 1 },
    ]);
    expect(two.title).toBe('3 deliveries did not arrive');
    expect(two.endpointId).toBeUndefined();
    const many = read({}, [{ endpointId: 'a', count: 1000 }]);
    expect(many.title).toBe('1,000 or more deliveries did not reach a.test');
    expect(many.failuresText).toBe('1,000+');
  });

  it('is calm if nobody has to act', () => {
    const { title, text } = read({ succeeded: 1200, late: 3 });
    expect(title).toBe('Nothing needs you');
    expect(text).toBe(
      'In the last 24 hours, all 1,200 deliveries arrived, 3 of them late.',
    );
    expect(read({ succeeded: 1, unfinished: 1 }).text).toBe(
      'In the last 24 hours, 1 of 2 deliveries arrived. 1 is still on the way.',
    );
    expect(read({}).text).toContain('no endpoint wanted');
    expect(read({}, [], 0).text).toBe(
      'No events arrived in the last 24 hours.',
    );
  });
});

describe('one endpoint', () => {
  const counts = (some: Partial<Counts>): Counts => ({
    succeeded: 0,
    late: 0,
    unfinished: 0,
    dead: 0,
    canceled: 0,
    ...some,
  });
  const project = {
    deliveries: counts({ succeeded: 1500, dead: 2 }),
    buckets: [0, 3600].map((seconds) => ({
      start: at(seconds),
      ...counts({ succeeded: 700 }),
    })),
    openFailures: [{ endpointId: 'a', count: 2 }],
    endpoints: [
      {
        endpointId: 'a',
        deliveries: counts({ succeeded: 8, dead: 2 }),
        buckets: [{ index: 1, ...counts({ succeeded: 8, dead: 2 }) }],
      },
      {
        endpointId: 'b',
        deliveries: counts({ succeeded: 1492 }),
        buckets: [],
      },
    ],
  } as unknown as Analytics;

  it('gets only its own numbers', () => {
    const a = onlyEndpoint(project, 'a');
    expect(a.deliveries).toMatchObject({ succeeded: 8, dead: 2 });
    expect(a.buckets).toMatchObject([
      { start: at(0), succeeded: 0 },
      { start: at(3600), succeeded: 8, dead: 2 },
    ]);
    expect(a.endpoints).toHaveLength(1);
    expect(onlyEndpoint(project, 'b').openFailures).toEqual([]);
    expect(onlyEndpoint(project, 'new').deliveries).toEqual(counts({}));
  });

  it('is described in a few words', () => {
    const read = (id: string) => healthOf(onlyEndpoint(project, id));
    expect(read('a')).toEqual({ text: '2 need you', needsHelp: true });
    expect(read('b')).toEqual({ text: 'All 1,492 arrived', needsHelp: false });
    expect(read('new').text).toBe('No deliveries');
    // Waiting is not failing.
    const waiting = (some: Partial<Counts>) =>
      healthOf({ ...onlyEndpoint(project, 'b'), deliveries: counts(some) })
        .text;
    expect(waiting({ unfinished: 1 })).toBe('1 waiting');
    expect(waiting({ succeeded: 8, unfinished: 2 })).toBe(
      '8 of 10 arrived, 2 waiting',
    );
    // Failures that were sent again need nobody.
    const again = { ...onlyEndpoint(project, 'a'), openFailures: [] };
    expect(healthOf(again)).toEqual({
      text: '8 of 10 arrived',
      needsHelp: false,
    });
  });
});
