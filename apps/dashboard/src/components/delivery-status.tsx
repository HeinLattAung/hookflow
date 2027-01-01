'use client';

import {
  Ban,
  CircleCheck,
  CircleX,
  Clock,
  type LucideIcon,
  Send,
} from 'lucide-react';
import { useState } from 'react';
import { placesOf } from '@/lib/route';
import type { Delivery, DeliveryStatus } from '@/lib/types';

const STATUS: Record<
  DeliveryStatus,
  [text: string, color: string, icon: LucideIcon]
> = {
  succeeded: ['Delivered', 'text-blue', CircleCheck],
  pending: ['Waiting', 'text-amber', Clock],
  processing: ['Sending', 'text-amber', Send],
  dead: ['Failed', 'text-red', CircleX],
  canceled: ['Canceled', 'text-soft', Ban],
};

export const statusText = (status: DeliveryStatus) => STATUS[status][0];

export function Status({ status }: { status: DeliveryStatus }) {
  const [text, color, Icon] = STATUS[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 align-bottom whitespace-nowrap ${color}`}
    >
      <Icon className="size-4.5 shrink-0" aria-hidden />
      {text}
    </span>
  );
}

const WIDTH = 72;
/** Half of the largest mark, and the smallest distance between two. */
const EDGE = 6;
const GAP = 12;

export const countAttempts = (count: number) =>
  count === 0
    ? 'Not sent yet'
    : `${count} ${count === 1 ? 'attempt' : 'attempts'}`;

/**
 * The route of a delivery, small enough for a row. The marks are explained in
 * DESIGN.md.
 */
export function Route({
  status,
  attemptCount,
  attemptTimes,
  nextAttemptAt,
}: Pick<
  Delivery,
  'status' | 'attemptCount' | 'attemptTimes' | 'nextAttemptAt'
>) {
  const label = countAttempts(attemptCount);
  const result = `${status} ${attemptCount}`;
  const [first] = useState(result);
  const [, color] = STATUS[status];
  const times = attemptTimes.map((time) => Date.parse(time));
  const last = times.at(-1) ?? 0;
  // The last mark is the result, or an attempt that has no result yet.
  if (status === 'pending') {
    times.push(Math.max(Date.parse(nextAttemptAt ?? ''), last) || last);
  } else if (status === 'processing' || status === 'canceled') {
    times.push(last);
  }
  const places = placesOf(times, WIDTH - 2 * EDGE, GAP).map((x) => x + EDGE);
  const end = places.pop() ?? EDGE;
  return (
    <svg
      role="img"
      aria-label={label}
      width={WIDTH}
      height="14"
      className={color}
    >
      <title>{label}</title>
      {places.length > 0 && (
        <line x1={EDGE} x2={end} y1="7" y2="7" stroke="currentColor" />
      )}
      {places.map((x) => (
        <circle
          key={x}
          cx={x}
          cy="7"
          r="3.5"
          strokeWidth="1.5"
          className="fill-ground stroke-red"
        />
      ))}
      {/* A new result pops up, but not those that were there from the start. */}
      <g key={result} className={result === first ? '' : 'arrives'}>
        {status === 'succeeded' && places.length === 0 ? (
          <rect
            x={end - 2}
            y="1"
            width="4"
            height="12"
            rx="1"
            fill="currentColor"
          />
        ) : status === 'succeeded' ? (
          <circle cx={end} cy="7" r="5" fill="currentColor" />
        ) : status === 'dead' ? (
          <rect x={end - 5} y="2" width="10" height="10" fill="currentColor" />
        ) : status === 'canceled' ? (
          <path d={`M${end} 2v10`} stroke="currentColor" strokeWidth="2" />
        ) : (
          <circle
            cx={end}
            cy="7"
            r="4.25"
            strokeWidth="1.5"
            strokeDasharray={status === 'pending' ? '2 2' : undefined}
            stroke="currentColor"
            className="fill-ground"
          />
        )}
      </g>
    </svg>
  );
}
