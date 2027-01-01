import type { Analytics, Counts, LateDelivery } from './types';

/** More lines than this in one lane cannot be read, so it shows totals. */
export const MAX_LINES = 12;

const EDGE_MS = 60_000;
/** Failures closer together than this belong to the same outage. */
const OUTAGE_GAP_MS = 5 * 60_000;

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

/** Periods in which attempts of at least two deliveries failed. */
export function outagesOf(
  routes: LateDelivery[],
): { start: number; end: number }[] {
  const failures = routes
    .flatMap(({ id, status, attemptTimes }) =>
      (status === 'succeeded' ? attemptTimes.slice(0, -1) : attemptTimes).map(
        (time) => ({ id, time: Date.parse(time) }),
      ),
    )
    .sort((a, b) => a.time - b.time);
  const groups: (typeof failures)[] = [];
  for (const failure of failures) {
    const group = groups.at(-1);
    const last = group?.at(-1);
    if (group && last && failure.time - last.time <= OUTAGE_GAP_MS) {
      group.push(failure);
    } else groups.push([failure]);
  }
  return groups
    .filter((group) => new Set(group.map(({ id }) => id)).size > 1)
    .map((group) => ({ start: group[0]!.time, end: group.at(-1)!.time }));
}

const MANY = 1000;
const number = (value: number) => value.toLocaleString('en');

export interface Summary {
  title: string;
  text: string;
  failures: number;
  /** For a button, for example "10" or "1,000+". */
  failuresText: string;
  /** Set if all failures belong to one endpoint. */
  endpointId: string | undefined;
}

/** Answers "is everything fine?" in one sentence, and the period in another. */
export function summarize(
  { openFailures, deliveries, events }: Analytics,
  period: string,
  nameOf: (endpointId: string) => string,
): Summary {
  const failures = openFailures.reduce((sum, { count }) => sum + count, 0);
  const [first] = openFailures;
  const endpointId = openFailures.length === 1 ? first?.endpointId : undefined;
  const count = failures >= MANY ? `${number(MANY)} or more` : number(failures);
  const title =
    failures === 0
      ? 'Nothing needs you'
      : `${count} ${failures === 1 ? 'delivery' : 'deliveries'} did not ${
          endpointId ? `reach ${nameOf(endpointId)}` : 'arrive'
        }`;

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
    title,
    text,
    failures,
    failuresText: failures >= MANY ? `${number(MANY)}+` : number(failures),
    endpointId,
  };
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
