import { describe, expect, it } from 'vitest';
import {
  closuresOf,
  doorOf,
  healthOf,
  lastFailureOf,
  linesOf,
  onlyEndpoint,
  summarize,
  titleOf,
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

describe('a closed door', () => {
  const NONE = { succeeded: 0, late: 0, unfinished: 0, dead: 0, canceled: 0 };
  const hour = { since: at(0), bucketSeconds: 60 };
  /** With a delivery that arrived at once in each of these minutes. */
  const lane = (
    minutes: number[],
    routes: ReturnType<typeof route>[] | null,
  ) => ({
    endpointId: 'e',
    buckets: minutes.map((index) => ({ ...NONE, index, succeeded: 1 })),
    routes,
  });
  const analytics = (one: ReturnType<typeof lane>, failures = 0) =>
    ({
      ...hour,
      endpoints: [one],
      openFailures: failures ? [{ endpointId: 'e', count: failures }] : [],
    }) as unknown as Analytics;

  it('lasts from the first failure to the next success', () => {
    const routes = [
      route('a', 'dead', [100, 300]),
      route('b', 'succeeded', [200, 400, 650]),
      route('c', 'pending', [900, 1000], 1200),
    ];
    expect(closuresOf(lane([0, 11], routes), hour)).toEqual([
      { start: 100_000, end: 650_000 },
      { start: 900_000, end: null },
    ]);
  });

  it('is not one unlucky delivery', () => {
    const short = [route('a', 'succeeded', [0, 6, 42])];
    expect(closuresOf(lane([], short), hour)).toEqual([]);
    // Others arrived between its attempts.
    const alone = [route('a', 'dead', [0, 70, 140])];
    expect(closuresOf(lane([0, 1, 2], alone), hour)).toEqual([]);
  });

  it('is found in the counts if there are too many routes', () => {
    const busy = lane([0, 9], null);
    busy.buckets.push(
      ...[3, 5].map((index) => ({ ...NONE, index, dead: 400 })),
    );
    expect(closuresOf(busy, hour)).toEqual([{ start: 210_000, end: 570_000 }]);
  });

  it('is known from the newest attempt', () => {
    const down = lane([1], [route('a', 'pending', [300, 400], 900)]);
    expect(doorOf(analytics(down), 'e')).toEqual({
      isClosed: true,
      since: 300_000,
    });
    // Refused once and not tried again.
    const refused = lane([1], [route('a', 'dead', [300])]);
    expect(doorOf(analytics(refused, 1), 'e').isClosed).toBe(true);
    expect(doorOf(analytics(refused), 'e').isClosed).toBe(false);
    const again = lane([1, 8], [route('a', 'dead', [300])]);
    expect(doorOf(analytics(again, 1), 'e').isClosed).toBe(false);
    expect(doorOf(analytics(down, 1), 'other').isClosed).toBe(false);
  });

  it('is not an old failure and a new one that is tried again', () => {
    const fresh = [
      route('a', 'dead', [100]),
      route('b', 'pending', [3000], 3005),
    ];
    const calm = lane([40, 45], fresh);
    expect(doorOf(analytics(calm, 1), 'e').isClosed).toBe(false);
  });

  it('is not one of many deliveries each minute', () => {
    const busy = lane([], null);
    busy.buckets.push(
      ...[1, 2, 3, 4].map((index) => ({
        ...NONE,
        index,
        succeeded: 999,
        dead: index % 2,
        unfinished: 1,
      })),
    );
    expect(closuresOf(busy, hour)).toEqual([]);
    expect(doorOf(analytics(busy, 1), 'e').isClosed).toBe(false);
    busy.buckets.push({ ...NONE, index: 5, dead: 3 });
    expect(doorOf(analytics(busy, 1), 'e').isClosed).toBe(true);
  });

  it('names the delivery that failed last', () => {
    const routes = [
      route('a', 'dead', [100, 700]),
      route('b', 'pending', [200, 300], 900),
      route('c', 'succeeded', [750, 800]),
    ];
    expect(lastFailureOf(analytics(lane([], routes)), 'e')?.id).toBe('a');
    expect(lastFailureOf(analytics(lane([], null)), 'e')).toBeUndefined();
  });
});

describe('summarize', () => {
  const read = (
    counts: Partial<Counts>,
    openFailures: Analytics['openFailures'] = [],
    events = 1,
    closed: string[] = [],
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
    const summary = summarize(analytics, '24 hours');
    const title = titleOf(summary, closed, (id) => `Shop ${id}`);
    return { ...summary, title };
  };

  it('says what needs someone, and where', () => {
    const one = read({ succeeded: 9, dead: 1 }, [
      { endpointId: 'a', count: 1 },
    ]);
    expect(one.title).toBe('Shop a missed 1 delivery');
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
    expect(many.title).toBe('Shop a missed 1,000+ deliveries');
    expect(many.failuresText).toBe('1,000+');
  });

  it('first names the shops that are closed', () => {
    const failures = [{ endpointId: 'a', count: 2 }];
    expect(read({ dead: 2 }, failures, 1, ['Night Shop']).title).toBe(
      'Night Shop is not answering the door',
    );
    expect(read({}, [], 1, ['Night Shop', 'Email']).title).toBe(
      '2 shops are not answering the door',
    );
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
