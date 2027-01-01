'use client';

import Link from 'next/link';
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useState,
} from 'react';
import { linesOf, MAX_LINES, outagesOf, spanOf } from '@/lib/timetable';
import type { Analytics, Counts, LateDelivery } from '@/lib/types';
import { countAttempts, statusText } from './delivery-status';
import { UrlInTitle } from './url';

/** From the bottom of a bar to its top. `late` is not part of `onTime`. */
const PARTS: [
  key: string,
  name: string,
  color: string,
  count: (counts: Counts) => number,
][] = [
  ['onTime', 'Delivered at once', 'bg-blue', (c) => c.succeeded - c.late],
  ['late', 'Delivered late', 'border border-blue bg-blue/30', (c) => c.late],
  ['unfinished', 'Waiting', 'bg-amber', (c) => c.unfinished],
  ['canceled', 'Canceled', 'bg-control', (c) => c.canceled],
  ['dead', 'Failed', 'bg-red', (c) => c.dead],
];
const totalOf = (counts: Counts) =>
  PARTS.reduce((sum, [, , , count]) => sum + count(counts), 0);

const LINE_HEIGHT = 14;
const SHOWN = 8;

export interface TimetableEndpoint {
  id: string;
  url: string;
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
      (data?.buckets ?? []).map((bucket) =>
        routes ? bucket.succeeded - bucket.late : totalOf(bucket),
      ),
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
        <h2 className="text-section font-semibold">Deliveries over time</h2>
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
            className="rounded-code outline-offset-4"
          >
            <div
              className="relative h-6 text-small text-soft @min-[40rem]:ml-48"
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
                  className="border-t border-line last:border-b @min-[40rem]:grid @min-[40rem]:grid-cols-[12rem_minmax(0,1fr)]"
                >
                  <LaneName
                    href={hrefOf({ endpointId: endpoint.id })}
                    url={endpoint.url}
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
                            className="absolute inset-y-0 bg-red-tint"
                            style={{
                              left: placeOf(index),
                              width: placeOf(1),
                            }}
                          />
                        ))
                    )}
                    {data?.buckets.map(({ index, ...counts }) => (
                      <Bar
                        key={index}
                        counts={counts}
                        max={max}
                        isTick={routes !== null}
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
              className="mt-3 font-medium underline pointer-coarse:min-h-11"
              onClick={() => setShowAll(!showAll)}
            >
              {showAll
                ? `Show only ${SHOWN} endpoints`
                : `Show all ${lanes.length} endpoints`}
            </button>
          )}
          <Key
            analytics={analytics}
            drawsRoutes={lanes.some(({ routes }) => routes?.length)}
            drawsTotals={lanes.some(({ data, routes }) => data && !routes)}
          />
        </>
      )}
    </section>
  );
}

function LaneName({
  href,
  url,
  counts,
}: {
  href: string;
  url: string;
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
  return (
    <div className="min-w-0 pt-2.5 pointer-coarse:pt-0 @min-[40rem]:pr-4 @min-[40rem]:pb-2.5">
      <Link
        href={href}
        title={url}
        className="block font-medium [overflow-wrap:anywhere] hover:underline pointer-coarse:py-3"
      >
        {/* Inside, because a cut line would show in the space of the link. */}
        <span className="line-clamp-2">
          <UrlInTitle url={url} />
        </span>
      </Link>
      <p className="text-small text-soft">
        {!!counts?.dead && (
          <span className="font-medium text-red">
            {count(counts.dead)} failed
          </span>
        )}
        {!!counts?.dead && notes.length > 0 && ', '}
        {notes.join(', ')}
        {total === 0 && 'No deliveries'}
        {total > 0 && !counts?.dead && notes.length === 0 && 'All on time'}
      </p>
    </div>
  );
}

const TICK_HEIGHT = 16;
const BAR_HEIGHT = 44;

/** All deliveries of one period, or only those that arrived at once. */
function Bar({
  counts,
  max,
  isTick,
  style,
}: {
  counts: Counts;
  max: number;
  isTick: boolean;
  style: CSSProperties;
}) {
  const parts = PARTS.map(([key, , color, count]) => ({
    key,
    color,
    value: count(counts),
  })).filter(({ key, value }) => value > 0 && (!isTick || key === 'onTime'));
  const height = isTick ? TICK_HEIGHT : BAR_HEIGHT;
  return (
    <span
      className="pointer-events-none absolute top-2.5 flex flex-col-reverse items-center gap-px"
      style={{ ...style, height }}
    >
      {parts.map(({ key, color, value }) => (
        <span
          key={key}
          className={`shrink-0 rounded-mark ${isTick ? 'w-0.75' : 'w-3/5 max-w-6'} ${color}`}
          // A single failure among thousands must still be visible.
          style={{ height: Math.max((value / max) * height, isTick ? 8 : 3) }}
        />
      ))}
    </span>
  );
}

function Routes({
  analytics,
  routes,
  lines,
  height,
  hrefOf,
}: {
  analytics: Analytics;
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
      {outagesOf(routes).map(({ start, end }) => (
        <span
          key={start}
          className="absolute inset-y-0 bg-red-tint"
          style={{
            left: `${percent(start - since)}%`,
            width: `${percent(end - start)}%`,
          }}
        />
      ))}
      <div
        className="relative"
        style={{ height: TICK_HEIGHT + 24 + height * LINE_HEIGHT }}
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
                top: TICK_HEIGHT + 16 + lines[index]! * LINE_HEIGHT,
              }}
            >
              <span className="relative block h-full">
                <span
                  className={`absolute inset-x-0 top-1.5 h-0.5 ${LINES[status]}`}
                />
                {attemptTimes.map((time, number) => (
                  <span
                    key={time}
                    className={`absolute top-1.75 -translate-y-1/2 ${shiftOf(time)} ${
                      number < last || !ENDS[status]
                        ? 'size-1.75 rounded-full border-[1.5px] border-red bg-ground'
                        : ENDS[status]
                    }`}
                    style={{ left: placeOf(time) }}
                  />
                ))}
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

const NEXT_ATTEMPT =
  'size-2.25 rounded-full border-[1.5px] border-dashed border-amber';
const LINES = {
  succeeded: 'bg-blue',
  dead: 'bg-red',
  pending: 'bg-amber',
  processing: 'bg-amber',
  canceled: 'bg-control',
};
const ENDS: Partial<Record<LateDelivery['status'], string>> = {
  succeeded: 'size-2.75 rounded-full bg-blue',
  dead: 'size-2.5 bg-red',
};

/** Explains only the marks that can be seen now. */
function Key({
  analytics,
  drawsRoutes,
  drawsTotals,
}: {
  analytics: Analytics;
  drawsRoutes: boolean;
  drawsTotals: boolean;
}) {
  const totals = drawsTotals
    ? PARTS.filter(([, , , count]) => count(analytics.deliveries) > 0).map(
        ([, name, color]) => [name, `size-2.5 rounded-mark ${color}`],
      )
    : [['Delivered at once', 'h-4 w-0.75 rounded-mark bg-blue']];
  const routes = [
    ['Attempt failed', 'size-1.75 rounded-full border-[1.5px] border-red'],
    ['Delivered late', ENDS.succeeded!],
    ['Gave up', ENDS.dead!],
    ...(analytics.deliveries.unfinished > 0
      ? [['Next attempt', NEXT_ATTEMPT]]
      : []),
  ];
  return (
    <ul
      data-marks
      className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-small text-soft @min-[40rem]:ml-48"
    >
      {[...totals, ...(drawsRoutes ? routes : [])].map(([name, mark]) => (
        <li key={mark} className="flex items-center gap-2">
          <span className={mark} />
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
