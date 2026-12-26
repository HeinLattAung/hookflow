'use client';

import { type KeyboardEvent, useState } from 'react';
import type { Analytics, Counts } from '@/lib/types';

const SERIES: [key: keyof Counts, name: string, color: string][] = [
  ['succeeded', 'Delivered', 'bg-blue'],
  ['unfinished', 'Waiting', 'bg-amber'],
  ['dead', 'Failed', 'bg-red'],
  ['canceled', 'Canceled', 'bg-grey'],
];
const PLOT_HEIGHT = 180;

/** Deliveries over time, stacked by result. */
export function DeliveryChart({ analytics }: { analytics: Analytics }) {
  const { buckets, bucketSeconds } = analytics;
  const [active, setActive] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const isDaily = bucketSeconds >= 86_400;
  const totalOf = (counts: Counts) =>
    SERIES.reduce((sum, [key]) => sum + counts[key], 0);
  const max = niceMaximum(Math.max(...buckets.map(totalOf)));
  const labelEvery = isDaily ? 7 : bucketSeconds > 3600 ? 4 : 6;
  const series = SERIES.filter(([key]) => analytics.deliveries[key] > 0);

  const label = (start: string, full = false) => {
    const from = new Date(start);
    if (isDaily || (!full && bucketSeconds > 3600)) {
      return from.toLocaleDateString('en', { month: 'short', day: 'numeric' });
    }
    const time = (date: Date) =>
      date.toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' });
    if (!full) return time(from);
    const day = from.toLocaleDateString('en', {
      month: 'short',
      day: 'numeric',
    });
    return `${day}, ${time(from)} to ${time(new Date(from.getTime() + bucketSeconds * 1000))}`;
  };

  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setActive((index) =>
      index === null
        ? buckets.length - 1
        : Math.min(Math.max(index + step, 0), buckets.length - 1),
    );
  }

  const hovered = active === null ? undefined : buckets[active];
  return (
    <div className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Deliveries</h2>
        <div className="flex flex-wrap items-center gap-4 text-sm text-muted">
          {series.map(([key, name, color]) => (
            <span key={key} className="flex items-center gap-1.5">
              <span className={`size-2.5 rounded-sm ${color}`} />
              {name}
            </span>
          ))}
          <button
            type="button"
            className="text-blue-ink underline"
            onClick={() => setAsTable(!asTable)}
          >
            {asTable ? 'Show as chart' : 'Show as table'}
          </button>
        </div>
      </div>

      {asTable ? (
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="sticky top-0 bg-surface text-muted">
              <tr>
                <th className="py-1">Period</th>
                {SERIES.map(([key, name]) => (
                  <th key={key} className="py-1 text-end">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {buckets.map((bucket) => (
                <tr key={bucket.start} className="border-t border-line">
                  <td className="py-1">{label(bucket.start, true)}</td>
                  {SERIES.map(([key]) => (
                    <td key={key} className="py-1 text-end">
                      {bucket[key].toLocaleString('en')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex gap-3 text-xs text-muted">
          <div
            className="flex flex-col justify-between text-end tabular-nums"
            style={{ height: PLOT_HEIGHT }}
            aria-hidden
          >
            {[max, max / 2, 0].map((value) => (
              <span key={value} className="-my-2 leading-4">
                {compact(value)}
              </span>
            ))}
          </div>
          <div className="relative min-w-0 flex-1">
            <div
              role="group"
              tabIndex={0}
              aria-label={`Deliveries over time, ${buckets.length} periods. Use the left and right arrow keys, or show it as a table.`}
              onKeyDown={onKeyDown}
              onBlur={() => setActive(null)}
              onMouseLeave={() => setActive(null)}
              className="relative flex items-stretch"
              style={{ height: PLOT_HEIGHT }}
            >
              {[0, 50, 100].map((top) => (
                <span
                  key={top}
                  className="absolute inset-x-0 h-px bg-line"
                  style={{ top: `${top}%` }}
                />
              ))}
              {buckets.map((bucket, index) => (
                <div
                  key={bucket.start}
                  onMouseEnter={() => setActive(index)}
                  className={`relative flex min-w-0 flex-1 flex-col-reverse items-center gap-0.5 ${index === active ? 'bg-ink/5' : ''}`}
                >
                  {SERIES.filter(([key]) => bucket[key] > 0).map(
                    ([key, , color], position, visible) => (
                      <span
                        key={key}
                        className={`w-3/5 max-w-6 shrink-0 ${color} ${position === visible.length - 1 ? 'rounded-t' : ''}`}
                        style={{
                          // The gaps come out of the bar, so its top stays true.
                          height: Math.max(
                            (bucket[key] / max) * PLOT_HEIGHT -
                              (position > 0 ? 2 : 0),
                            2,
                          ),
                        }}
                      />
                    ),
                  )}
                </div>
              ))}
            </div>
            <div className="mt-2 flex h-4" aria-hidden>
              {buckets.map((bucket, index) => (
                <span key={bucket.start} className="relative flex-1">
                  {index % labelEvery === 0 && (
                    <span className="absolute left-0 whitespace-nowrap">
                      {label(bucket.start)}
                    </span>
                  )}
                </span>
              ))}
            </div>
            {hovered && active !== null && (
              <div
                role="status"
                className="pointer-events-none absolute top-0 z-10 rounded-md border border-line bg-surface p-3 text-sm text-ink shadow-lg"
                style={
                  active < buckets.length / 2
                    ? { left: `${((active + 1) / buckets.length) * 100}%` }
                    : { right: `${(1 - active / buckets.length) * 100}%` }
                }
              >
                <p className="mb-1 whitespace-nowrap text-muted">
                  {label(hovered.start, true)}
                </p>
                {SERIES.filter(([key]) => hovered[key] > 0).map(
                  ([key, name, color]) => (
                    <p key={key} className="flex items-center gap-2">
                      <span className={`size-2.5 rounded-sm ${color}`} />
                      <span className="font-semibold tabular-nums">
                        {hovered[key].toLocaleString('en')}
                      </span>
                      {name}
                    </p>
                  ),
                )}
                {totalOf(hovered) === 0 && <p>No deliveries</p>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const compact = (value: number) =>
  value < 10_000
    ? value.toLocaleString('en')
    : value.toLocaleString('en', { notation: 'compact' });

/** The next even 1, 2 or 5 times a power of ten, so the middle line is whole. */
function niceMaximum(value: number): number {
  if (value <= 2) return 2;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 4, 6, 8, 10].find((step) => step * power >= value) ?? 10;
  return step * power;
}
