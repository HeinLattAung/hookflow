import type { Analytics, Counts, LateDelivery } from './types';

/** More lines than this in one lane cannot be read, so it shows totals. */
export const MAX_LINES = 12;

const EDGE_MS = 60_000;
/** One failed attempt is no closed door. This long without success is. */
const CLOSED_MS = 60_000;

/** From the first attempt to the last one, or to the one that is to come. */
export function spanOf(route: LateDelivery): { start: number; end: number } {
  const times = route.attemptTimes.map((time) => Date.parse(time));
  if (route.nextAttemptAt) times.push(Date.parse(route.nextAttemptAt));
  return {
    start: Math.min(...times, Date.parse(route.createdAt)),
    end: Math.max(...times),
  };
}

/**
 * The line of each route in its lane, so that none covers another. A line is
 * used again once the route on it has ended.
 */
export function linesOf(routes: LateDelivery[]): number[] {
  const ends: number[] = [];
  return routes.map((route) => {
    const { start, end } = spanOf(route);
    const free = ends.findIndex((last) => last + EDGE_MS < start);
    const line = free < 0 ? ends.length : free;
    ends[line] = end;
    return line;
  });
}

type Lane = Analytics['endpoints'][number];

/** The middle of a period. */
const timeOf = (
  index: number,
  { since, bucketSeconds }: Pick<Analytics, 'since' | 'bucketSeconds'>,
) => Date.parse(since) + (index + 0.5) * bucketSeconds * 1000;

/**
 * Everything that is known to have worked or failed, oldest first. What arrived
 * at once is only counted for each period, so its time is the middle of that.
 */
function resultsOf(
  { buckets, routes }: Pick<Lane, 'buckets' | 'routes'>,
  hour: Pick<Analytics, 'since' | 'bucketSeconds'>,
): { time: number; isOk: boolean }[] {
  const results = buckets.flatMap(
    ({ index, succeeded, late, dead, unfinished }) => {
      const time = timeOf(index, hour);
      if (succeeded > late) return [{ time, isOk: true }];
      // Without routes, their times are not known any better.
      return !routes && dead + unfinished > 0 ? [{ time, isOk: false }] : [];
    },
  );
  for (const { status, attemptTimes } of routes ?? []) {
    results.push(
      ...attemptTimes.map((time, index) => ({
        time: Date.parse(time),
        isOk: status === 'succeeded' && index === attemptTimes.length - 1,
      })),
    );
  }
  return results.sort((a, b) => a.time - b.time);
}

/** When an endpoint accepted nothing. `end` is null if that is still so. */
export function closuresOf(
  lane: Pick<Lane, 'buckets' | 'routes'>,
  analytics: Pick<Analytics, 'since' | 'bucketSeconds'>,
): { start: number; end: number | null }[] {
  const closures: { start: number; end: number | null }[] = [];
  let start: number | null = null;
  let last = 0;
  for (const { time, isOk } of resultsOf(lane, analytics)) {
    if (isOk) {
      if (start !== null && time - start >= CLOSED_MS) {
        closures.push({ start, end: time });
      }
      start = null;
    } else {
      start ??= time;
      last = time;
    }
  }
  if (start !== null && last - start >= CLOSED_MS) {
    closures.push({ start, end: null });
  }
  return closures;
}

export interface Door {
  isClosed: boolean;
  /** Unknown if it is only closed because nothing else was tried since. */
  since?: number;
  /** Closed on purpose. */
  isDisabled?: boolean;
}

/**
 * Whether an endpoint accepts webhooks now, from the analytics of the last hour.
 * One that got nothing in that time is taken for open: nobody knows better.
 */
export function doorOf(analytics: Analytics, id: string): Door {
  const lane = analytics.endpoints.find(({ endpointId }) => endpointId === id);
  if (!lane) return { isClosed: false };
  const closure = closuresOf(lane, analytics).at(-1);
  if (closure?.end === null) return { isClosed: true, since: closure.start };
  // Too early to tell, but HookFlow gave up on something, nobody has sent it
  // again, and nothing arrived since.
  const hasFailures = analytics.openFailures.some(
    ({ endpointId }) => endpointId === id,
  );
  const results = resultsOf(lane, analytics);
  const lastOk = results.findLast(({ isOk }) => isOk)?.time ?? 0;
  const gaveUp = lane.routes
    ? lane.routes.some(
        ({ status, attemptTimes }) =>
          status === 'dead' &&
          attemptTimes.some((time) => Date.parse(time) > lastOk),
      )
    : lane.buckets.some(
        ({ index, dead }) => dead > 0 && timeOf(index, analytics) > lastOk,
      );
  return { isClosed: hasFailures && gaveUp };
}

/** The delivery whose attempt failed last, for the reason of a closed door. */
export const lastFailureOf = (
  analytics: Analytics,
  id: string,
): LateDelivery | undefined =>
  analytics.endpoints
    .find(({ endpointId }) => endpointId === id)
    ?.routes?.filter(
      ({ status, attemptTimes }) =>
        status !== 'succeeded' && attemptTimes.length > 0,
    )
    .toSorted((a, b) =>
      b.attemptTimes.at(-1)!.localeCompare(a.attemptTimes.at(-1)!),
    )[0];

const MANY = 1000;
const number = (value: number) => value.toLocaleString('en');

export interface Summary {
  text: string;
  failures: number;
  /** For a button, for example "10" or "1,000+". */
  failuresText: string;
  /** Set if all failures belong to one endpoint. */
  endpointId: string | undefined;
}

/** What waits for someone, and a sentence about the period. */
export function summarize(
  { openFailures, deliveries, events }: Analytics,
  period: string,
): Summary {
  const failures = openFailures.reduce((sum, { count }) => sum + count, 0);
  const [first] = openFailures;
  const endpointId = openFailures.length === 1 ? first?.endpointId : undefined;
  const { succeeded, late, unfinished, dead, canceled } = deliveries;
  const total = succeeded + unfinished + dead + canceled;
  const arrived =
    succeeded === total && total > 1
      ? `all ${number(total)} deliveries arrived`
      : `${number(succeeded)} of ${number(total)} ${total === 1 ? 'delivery' : 'deliveries'} arrived`;
  const text =
    total > 0
      ? `In the last ${period}, ${arrived}${late > 0 ? `, ${number(late)} of them late` : ''}.${
          unfinished > 0
            ? ` ${number(unfinished)} ${unfinished === 1 ? 'is' : 'are'} still on the way.`
            : ''
        }${
          // Otherwise the chart seems to disagree with the title.
          dead > failures && failures < MANY
            ? ' The chart also counts failures that were sent again or belong to a disabled endpoint.'
            : ''
        }`
      : events > 0
        ? `In the last ${period}, no endpoint wanted the events that arrived.`
        : `No events arrived in the last ${period}.`;
  return {
    text,
    failures,
    failuresText: failures >= MANY ? `${number(MANY)}+` : number(failures),
    endpointId,
  };
}

/** Answers "who needs help?" in one short sentence. */
export function titleOf(
  { failures, failuresText, endpointId }: Summary,
  /** The signs of the shops that are closed. */
  closed: string[],
  signOf: (endpointId: string) => string,
): string {
  if (closed.length > 1) {
    return `${closed.length} shops are not answering the door`;
  }
  if (closed.length === 1) return `${closed[0]} is not answering the door`;
  if (failures === 0) return 'Nothing needs you';
  const what = `${failuresText} ${failures === 1 ? 'delivery' : 'deliveries'}`;
  return endpointId
    ? `${signOf(endpointId)} missed ${what}`
    : `${what} did not arrive`;
}

const NO_COUNTS: Counts = {
  succeeded: 0,
  late: 0,
  unfinished: 0,
  dead: 0,
  canceled: 0,
};

/** The same period, as if the project had only this endpoint. */
export function onlyEndpoint(analytics: Analytics, id: string): Analytics {
  const own = analytics.endpoints.find(({ endpointId }) => endpointId === id);
  return {
    ...analytics,
    deliveries: own?.deliveries ?? NO_COUNTS,
    successRate: own?.successRate ?? null,
    responseMs: own?.responseMs ?? null,
    buckets: analytics.buckets.map(({ start }, index) => ({
      ...NO_COUNTS,
      ...own?.buckets.find((bucket) => bucket.index === index),
      start,
    })),
    openFailures: analytics.openFailures.filter(
      ({ endpointId }) => endpointId === id,
    ),
    endpoints: own ? [own] : [],
  };
}

/** How an endpoint does, in a few words. Open failures can be older. */
export function healthOf({ deliveries, openFailures }: Analytics): {
  text: string;
  needsHelp: boolean;
} {
  const failures = openFailures.reduce((sum, { count }) => sum + count, 0);
  if (failures > 0) {
    const text = failures >= MANY ? `${number(MANY)}+` : number(failures);
    return {
      text: `${text} ${failures === 1 ? 'needs' : 'need'} you`,
      needsHelp: true,
    };
  }
  const { succeeded, unfinished, dead, canceled } = deliveries;
  const total = succeeded + unfinished + dead + canceled;
  if (total === 0) return { text: 'No deliveries', needsHelp: false };
  const waiting = `${number(unfinished)} waiting`;
  return {
    text:
      succeeded === total
        ? `${total === 1 ? '1' : `All ${number(total)}`} arrived`
        : unfinished === total
          ? waiting
          : // What is only waiting is no failure.
            `${number(succeeded)} of ${number(total)} arrived${unfinished > 0 ? `, ${waiting}` : ''}`,
    needsHelp: false,
  };
}
