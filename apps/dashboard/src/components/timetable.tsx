'use client';

import Link from 'next/link';
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useState,
} from 'react';
import {
  closuresOf,
  type Door,
  linesOf,
  MAX_LINES,
  spanOf,
} from '@/lib/timetable';
import type { Analytics, Counts, LateDelivery } from '@/lib/types';
import { countAttempts, statusText } from './delivery-status';
import { Shop } from './drawings';
import { UrlInRow } from './url';

/** From the bottom of a bar to its top. `late` is not part of `onTime`. */
const PARTS: [
  key: string,
  name: string,
  color: string,
  count: (counts: Counts) => number,
][] = [
  ['onTime', 'Delivered at once', 'bg-green', (c) => c.succeeded - c.late],
  ['late', 'Delivered late', 'border border-green bg-green/30', (c) => c.late],
  ['unfinished', 'Waiting', 'bg-amber', (c) => c.unfinished],
  ['canceled', 'Canceled', 'bg-soft', (c) => c.canceled],
  ['dead', 'Failed', 'bg-red', (c) => c.dead],
];
const totalOf = (counts: Counts) =>
  PARTS.reduce((sum, [, , , count]) => sum + count(counts), 0);

const LINE_HEIGHT = 14;
const SHOWN = 8;

export interface TimetableEndpoint {
  id: string;
  url: string;
  /** How it is drawn. A deleted one has no shop. */
  shop?: { sign: string; number: number };
  door?: Door;
}

/**
 * One lane for each endpoint, all on the same clock. The last hour shows every
 * delivery that did not arrive at once, longer periods show totals.
 */
export function Timetable({
  analytics,
  endpoints,
  hrefOf,
  children,
}: {
  analytics: Analytics;
  /** In this order. Those without deliveries get an empty lane. */
  endpoints: TimetableEndpoint[];
  hrefOf: (target: { endpointId: string; deliveryId?: string }) => string;
  /** The choice of the period. */
  children: ReactNode;
}) {
  const { buckets, bucketSeconds } = analytics;
  const [active, setActive] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const lanes = endpoints.map((endpoint) => {
    const data = analytics.endpoints.find(
      ({ endpointId }) => endpointId === endpoint.id,
    );
    const lines = linesOf(data?.routes ?? []);
    const height = Math.max(0, ...lines.map((line) => line + 1));
    return {
      endpoint,
      data,
      lines,
      height,
      routes: height <= MAX_LINES ? (data?.routes ?? null) : null,
    };
  });
  const max = Math.max(
    1,
    ...lanes.flatMap(({ data, routes }) =>
      routes ? [] : (data?.buckets ?? []).map(totalOf),
    ),
  );
  const labels = buckets.flatMap(({ start }, index) =>
    hasLabel(start, index, bucketSeconds)
      ? [{ index, text: shortLabel(start, bucketSeconds) }]
      : [],
  );
  const placeOf = (index: number) => `${(index / buckets.length) * 100}%`;

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step || event.target !== event.currentTarget) return;
    event.preventDefault();
    setActive((index) =>
      index === null
        ? buckets.length - 1
        : Math.min(Math.max(index + step, 0), buckets.length - 1),
    );
  }
  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - left) / width) * buckets.length);
    setActive(Math.min(Math.max(index, 0), buckets.length - 1));
  }

  const picked = active === null ? undefined : buckets[active];
  return (
    <section className="@container">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 className="headline text-section">Deliveries over time</h2>
        {children}
      </div>
      {/* Room for three lines, so that picking a time does not move the chart. */}
      <div
        className={`mt-2 mb-4 flex items-center justify-between gap-x-4 text-small text-soft @min-[40rem]:min-h-11 ${asTable ? 'min-h-11' : 'min-h-16'}`}
      >
        <p role="status">
          {picked ? (
            <>
              <span className="text-ink">
                {fullLabel(picked.start, bucketSeconds)}:
              </span>{' '}
              {describe(picked)}
            </>
          ) : asTable ? (
            endpoints.length > 1 && 'All endpoints together'
          ) : (
            'Pick a time to see its numbers'
          )}
        </p>
        <button
          type="button"
          className="shrink-0 text-ink underline pointer-coarse:min-h-11"
          onClick={() => {
            setAsTable(!asTable);
            setActive(null);
          }}
        >
          {asTable ? 'Show as timetable' : 'Show as table'}
        </button>
      </div>
      {asTable ? (
        <Totals analytics={analytics} />
      ) : (
        <>
          <div
            role="group"
            tabIndex={0}
            aria-label={`Deliveries over time, ${buckets.length} periods. Use the left and right arrow keys, or show it as a table.`}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
            className="outline-offset-4"
          >
            <div
              className="relative h-6 text-small text-soft @min-[40rem]:ml-60"
              aria-hidden
            >
              {labels.map(({ index, text }, position) => (
                <span
                  key={index}
                  className={`absolute whitespace-nowrap ${position % 2 ? '@max-[40rem]:hidden' : ''}`}
                  style={{
                    // Near the end, a label moves back so that it fits.
                    left: `min(${placeOf(index)}, calc(100% - ${text.length / 2}rem))`,
                  }}
                >
                  {text}
                </span>
              ))}
            </div>
            {lanes
              .slice(0, showAll ? undefined : SHOWN)
              .map(({ endpoint, data, routes, lines, height }) => (
                <div
                  key={endpoint.id}
                  className="border-t border-line last:border-b @min-[40rem]:grid @min-[40rem]:grid-cols-[15rem_minmax(0,1fr)]"
                >
                  <LaneName
                    href={hrefOf({ endpointId: endpoint.id })}
                    endpoint={endpoint}
                    counts={data?.deliveries}
                  />
                  <div
                    aria-hidden
                    data-marks
                    className="relative min-h-16 touch-pan-y overflow-hidden"
                    onPointerMove={onPointerMove}
                    onPointerDown={onPointerMove}
                    onPointerLeave={(event) =>
                      event.pointerType === 'mouse' && setActive(null)
                    }
                  >
                    {labels.map(({ index }) => (
                      <span
                        key={index}
                        className="absolute inset-y-0 w-px bg-line"
                        style={{ left: placeOf(index) }}
                      />
                    ))}
                    {active !== null && (
                      <span
                        className="absolute inset-y-0 bg-ink/8"
                        style={{
                          left: placeOf(active),
                          width: placeOf(1),
                        }}
                      />
                    )}
                    {routes ? (
                      <Routes
                        analytics={analytics}
                        lane={data!}
                        routes={routes}
                        lines={lines}
                        height={height}
                        hrefOf={(deliveryId) =>
                          hrefOf({ endpointId: endpoint.id, deliveryId })
                        }
                      />
                    ) : (
                      data?.buckets
                        .filter(({ dead }) => dead > 0)
                        .map(({ index }) => (
                          <span
                            key={index}
                            className="absolute inset-y-0 bg-red/10"
                            style={{
                              left: placeOf(index),
                              width: placeOf(1),
                            }}
                          />
                        ))
                    )}
                    {!routes &&
                      data?.buckets.map(({ index, ...counts }) => (
                        <Bar
                          key={index}
                          counts={counts}
                          max={max}
                          style={{ left: placeOf(index), width: placeOf(1) }}
                        />
                      ))}
                  </div>
                </div>
              ))}
          </div>
          {lanes.length > SHOWN && (
            <button
              type="button"
              className="mt-3 font-semibold underline pointer-coarse:min-h-11"
              onClick={() => setShowAll(!showAll)}
            >
              {showAll
                ? `Show only ${SHOWN} endpoints`
                : `Show all ${lanes.length} endpoints`}
            </button>
          )}
          <Key
            analytics={analytics}
            drawsRoutes={lanes.some(({ routes }) => routes)}
            hasLate={lanes.some(({ routes }) => routes?.length)}
            drawsTotals={lanes.some(({ data, routes }) => data && !routes)}
          />
        </>
      )}
    </section>
  );
}

function LaneName({
  href,
  endpoint: { url, shop, door },
  counts,
}: {
  href: string;
  endpoint: TimetableEndpoint;
  counts: Counts | undefined;
}) {
  const total = counts ? totalOf(counts) : 0;
  const notes = counts
    ? [
        counts.late > 0 && `${count(counts.late)} late`,
        counts.unfinished > 0 && `${count(counts.unfinished)} waiting`,
        counts.canceled > 0 && `${count(counts.canceled)} canceled`,
      ].filter(Boolean)
    : [];
  const isClosed = !!door?.isClosed;
  return (
    <div className="flex min-w-0 items-start gap-3 py-2.5 @min-[40rem]:pr-4">
      {shop && (
        <span className="rounded-small bg-stage p-1">
          <Shop {...shop} sign="" isOpen={!isClosed} className="h-10" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <Link href={href} title={url} className="tap block hover:underline">
          {shop && (
            <span className="block truncate font-semibold">{shop.sign}</span>
          )}
          <span
            className={shop ? 'block text-small text-soft' : 'font-semibold'}
          >
            <UrlInRow url={url} />
          </span>
        </Link>
        <p className="text-small text-soft">
          {isClosed && (
            <span
              className={`block font-semibold ${door?.isDisabled ? '' : 'text-bad'}`}
            >
              {door?.isDisabled
                ? 'Disabled'
                : door?.since
                  ? `Closed since ${time(new Date(door.since))}`
                  : 'Closed'}
            </span>
          )}
          {!!counts?.dead && (
            <span className="font-semibold text-bad">
              {count(counts.dead)} failed
            </span>
          )}
          {!!counts?.dead && notes.length > 0 && ', '}
          {notes.join(', ')}
          {total === 0 && 'No deliveries'}
          {total > 0 && !counts?.dead && notes.length === 0 && 'All on time'}
        </p>
      </div>
    </div>
  );
}

/** From the top of a lane to its line, and to the first route below it. */
const RAIL = 20;
const ROUTES = 34;
const BAR_HEIGHT = 44;

/** All deliveries of one period. */
function Bar({
  counts,
  max,
  style,
}: {
  counts: Counts;
  max: number;
  style: CSSProperties;
}) {
  const parts = PARTS.map(([key, , color, count]) => ({
    key,
    color,
    value: count(counts),
  })).filter(({ value }) => value > 0);
  return (
    <span
      className="pointer-events-none absolute top-2.5 flex flex-col-reverse items-center gap-px"
      style={{ ...style, height: BAR_HEIGHT }}
    >
      {parts.map(({ key, color, value }) => (
        <span
          key={key}
          className={`shrink-0 rounded-mark w-3/5 max-w-6 ${color}`}
          // A single failure among thousands must still be visible.
          style={{ height: Math.max((value / max) * BAR_HEIGHT, 3) }}
        />
      ))}
    </span>
  );
}

/** So many deliveries that arrived at once are one ring on the line. */
const RING_BUCKETS = 3;
const RING = 'size-3.25 rounded-full border-3 border-green bg-ground';

/**
 * An endpoint through the hour: a green line with a ring where webhooks
 * arrived, and a red dashed one while it accepted nothing.
 */
function Rail({
  analytics,
  lane,
}: {
  analytics: Analytics;
  lane: Analytics['endpoints'][number];
}) {
  const since = Date.parse(analytics.since);
  const length = Date.parse(analytics.until) - since;
  const percent = (time: number) =>
    Math.min(Math.max(((time - since) / length) * 100, 0), 100);
  const closures = closuresOf(lane, analytics).map(({ start, end }) => ({
    start: percent(start),
    end: end === null ? 100 : percent(end),
  }));
  // Nothing is known about an endpoint on which nothing arrived.
  const open = lane.deliveries.succeeded > 0 ? 'bg-green' : 'bg-line';
  const slots = new Set(
    lane.buckets
      .filter(({ succeeded, late }) => succeeded > late)
      .map(({ index }) => Math.floor(index / RING_BUCKETS)),
  );
  return (
    <div className="absolute inset-x-0 h-0" style={{ top: RAIL }}>
      {[...closures, { start: 100, end: 100 }].map(({ start }, index) => {
        const from = closures[index - 1]?.end ?? 0;
        return (
          <span
            key={from}
            className={`absolute h-1.5 -translate-y-1/2 ${open}`}
            style={{ left: `${from}%`, width: `${start - from}%` }}
          />
        );
      })}
      {closures.map(({ start, end }) => (
        <span
          key={start}
          className="absolute -translate-y-1/2 border-t-4 border-dashed border-red"
          style={{ left: `${start}%`, width: `${end - start}%` }}
        />
      ))}
      {[...slots].map((slot) => (
        <span
          key={slot}
          className={`absolute -translate-1/2 ${RING}`}
          style={{
            left: `${(((slot + 0.5) * RING_BUCKETS) / analytics.buckets.length) * 100}%`,
          }}
        />
      ))}
    </div>
  );
}

/** A failed attempt. */
const Cross = () => (
  <svg
    viewBox="0 0 10 10"
    className="size-2.5 rounded-full bg-ground stroke-red"
    strokeWidth="2.2"
    strokeLinecap="round"
  >
    <path d="m2 2 6 6m0-6-6 6" />
  </svg>
);

function Routes({
  analytics,
  lane,
  routes,
  lines,
  height,
  hrefOf,
}: {
  analytics: Analytics;
  lane: Analytics['endpoints'][number];
  routes: LateDelivery[];
  lines: number[];
  height: number;
  hrefOf: (deliveryId: string) => string;
}) {
  const since = Date.parse(analytics.since);
  const length = Date.parse(analytics.until) - since;
  const percent = (ms: number) => Math.min((ms / length) * 100, 100);
  /** At the edges of the lane, a mark moves inside instead of being cut. */
  const shiftOf = (time: string) => {
    const place = percent(Date.parse(time) - since);
    if (place > 98) return '-translate-x-full';
    return place < 2 ? '' : '-translate-x-1/2';
  };
  return (
    <>
      <Rail analytics={analytics} lane={lane} />
      <div
        className="relative"
        style={{ height: ROUTES + 8 + height * LINE_HEIGHT }}
      >
        {routes.map((route, index) => {
          const { start, end } = spanOf(route);
          const { id, status, attemptTimes } = route;
          const left = percent(start - since);
          const width = percent(end - since) - left;
          const placeOf = (time: string) =>
            `${((percent(Date.parse(time) - since) - left) / (width || 1)) * 100}%`;
          const last = attemptTimes.length - 1;
          return (
            <Link
              key={id}
              href={hrefOf(id)}
              // The names of the lanes lead to the same deliveries as a list.
              tabIndex={-1}
              prefetch={false}
              title={`${route.eventType}: ${statusText(status)}, ${countAttempts(route.attemptCount)}`}
              className="absolute h-3.5 px-2"
              style={{
                // Wider than the line, so that a single mark is easy to hit.
                left: `calc(${left}% - 0.5rem)`,
                width: `calc(${width}% + 1rem)`,
                top: ROUTES + lines[index]! * LINE_HEIGHT,
              }}
            >
              <span className="relative block h-full">
                <span
                  className={`absolute inset-x-0 top-1.5 h-0.5 ${LINES[status]}`}
                />
                {attemptTimes.map((time, number) => {
                  const end = number === last && ENDS[status];
                  return (
                    <span
                      key={time}
                      className={`absolute top-1.75 -translate-y-1/2 ${shiftOf(time)} ${end || ''}`}
                      style={{ left: placeOf(time) }}
                    >
                      {!end && <Cross />}
                    </span>
                  );
                })}
                {status === 'pending' && route.nextAttemptAt && (
                  <span
                    className={`absolute top-1.75 -translate-y-1/2 bg-ground ${shiftOf(route.nextAttemptAt)} ${NEXT_ATTEMPT}`}
                    style={{ left: placeOf(route.nextAttemptAt) }}
                  />
                )}
              </span>
            </Link>
          );
        })}
      </div>
    </>
  );
}

const NEXT_ATTEMPT = 'size-3 rounded-full border-3 border-dotted border-amber';
const LINES = {
  succeeded: 'bg-green',
  dead: 'bg-red',
  pending: 'bg-amber',
  processing: 'bg-amber',
  canceled: 'bg-soft',
};
const ENDS: Partial<Record<LateDelivery['status'], string>> = {
  succeeded: 'size-2.75 rounded-full bg-green',
  dead: 'size-2.5 bg-red',
};

/** Explains only the marks that can be seen now. */
function Key({
  analytics,
  drawsRoutes,
  hasLate,
  drawsTotals,
}: {
  analytics: Analytics;
  drawsRoutes: boolean;
  hasLate: boolean;
  drawsTotals: boolean;
}) {
  const totals = drawsTotals
    ? PARTS.filter(([, , , count]) => count(analytics.deliveries) > 0).map(
        ([, name, color]) => [name, `size-2.5 rounded-mark ${color}`],
      )
    : [];
  const routes: [string, string | null][] = [
    ['Delivered', RING],
    ...(analytics.deliveries.late > 0
      ? [['Delivered late', ENDS.succeeded!] as [string, string]]
      : []),
    ...(hasLate ? [['Attempt failed', null] as [string, null]] : []),
    ...(analytics.deliveries.dead > 0
      ? [['Gave up', ENDS.dead!] as [string, string]]
      : []),
    ...(analytics.deliveries.unfinished > 0
      ? [['Next attempt', NEXT_ATTEMPT] as [string, string]]
      : []),
  ];
  return (
    <ul
      data-marks
      className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-small text-soft @min-[40rem]:ml-60"
    >
      {[...totals, ...(drawsRoutes ? routes : [])].map(([name, mark]) => (
        <li key={name} className="flex items-center gap-2">
          {mark === null ? <Cross /> : <span className={mark} />}
          {name}
        </li>
      ))}
    </ul>
  );
}

function Totals({ analytics }: { analytics: Analytics }) {
  const { buckets, bucketSeconds } = analytics;
  // Failures first: a phone may not have room for every column.
  const columns = [PARTS.at(-1)!, ...PARTS.slice(0, -1)].filter(
    ([key]) => key !== 'canceled' || analytics.deliveries.canceled > 0,
  );
  return (
    <div
      className="max-h-96 overflow-auto"
      tabIndex={0}
      role="group"
      aria-label="Deliveries over time"
    >
      <table className="w-full text-small">
        <thead className="sticky top-0 bg-ground text-soft">
          <tr>
            <th className="py-1.5">Period</th>
            {columns.map(([key, name]) => (
              <th key={key} className="py-1.5 pl-2 text-end @min-[40rem]:pl-4">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {buckets.map((bucket) => (
            <tr key={bucket.start} className="border-t border-line">
              <td className="py-1.5 whitespace-nowrap">
                <PeriodName start={bucket.start} seconds={bucketSeconds} />
              </td>
              {columns.map(([key, , , value]) => (
                <td
                  key={key}
                  className="py-1.5 pl-2 text-end @min-[40rem]:pl-4"
                >
                  {count(value(bucket))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const count = (value: number) => value.toLocaleString('en');

function describe(counts: Counts): string {
  const parts = PARTS.map(
    ([, name, , value]) => [value(counts), name.toLowerCase()] as const,
  ).filter(([value]) => value > 0);
  return parts.length > 0
    ? parts.map(([value, name]) => `${count(value)} ${name}`).join(', ')
    : 'no deliveries';
}

const DAY = 86_400;
const HOUR = 3600;

const time = (date: Date) =>
  date.toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' });
const day = (date: Date) =>
  date.toLocaleDateString('en', { month: 'short', day: 'numeric' });

/** At round times: every 10 minutes, 6 hours, day or week. */
function hasLabel(start: string, index: number, seconds: number): boolean {
  const date = new Date(start);
  if (seconds >= DAY) return index % 7 === 0;
  if (seconds > HOUR) return date.getHours() === 0;
  if (seconds === HOUR) return date.getHours() % 6 === 0;
  return date.getMinutes() % 10 === 0;
}

const shortLabel = (start: string, seconds: number) =>
  seconds > HOUR ? day(new Date(start)) : time(new Date(start));

function labelParts(start: string, seconds: number): [string, string] {
  const from = new Date(start);
  if (seconds >= DAY) return [day(from), ''];
  const to = new Date(from.getTime() + seconds * 1000);
  return [`${day(from)}, ${time(from)}`, ` to ${time(to)}`];
}
const fullLabel = (start: string, seconds: number) =>
  labelParts(start, seconds).join('');

/** In a narrow table only its start, which leaves room for the numbers. */
function PeriodName({ start, seconds }: { start: string; seconds: number }) {
  const [from, to] = labelParts(start, seconds);
  return (
    <>
      {from}
      <span className="@max-[40rem]:sr-only">{to}</span>
    </>
  );
}
