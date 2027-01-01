'use client';

import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react';
import { shortResult, isAccepted, longResult } from '@/lib/attempts';
import { clockTime, duration } from '@/lib/format';
import { moveFrom } from '@/lib/motion';
import { lengthOf } from '@/lib/route';
import type { DeliveryDetail } from '@/lib/types';

const MARKS = {
  bad: 'fill-ground stroke-red [&_path]:stroke-red',
  end: 'fill-red stroke-red [&_path]:stroke-on-mark',
  good: 'fill-green stroke-green [&_path]:stroke-on-mark',
  next: 'fill-ground stroke-amber [stroke-dasharray:0.1_4.9] [stroke-linecap:round]',
  now: 'breathes fill-ground stroke-amber',
  stopped: 'fill-ground stroke-soft [&_path]:stroke-soft',
};
type MarkKind = keyof typeof MARKS;

const PATHS: Partial<Record<MarkKind, string>> = {
  bad: 'm7 7 6 6m0-6-6 6',
  end: 'm7 7 6 6m0-6-6 6',
  good: 'm6 10.3 2.8 2.7L14 7.4',
  stopped: 'M6.5 10h7',
};

const Mark = ({ kind, motion }: { kind: MarkKind; motion: string }) => (
  <svg
    viewBox="0 0 20 20"
    aria-hidden
    className={`size-7 shrink-0 @max-[35rem]:order-first [stroke-width:2.6] ${MARKS[kind]} ${motion}`}
  >
    {kind === 'end' ? (
      <rect x="2" y="2" width="16" height="16" rx="1" />
    ) : (
      <circle cx="10" cy="10" r="8.5" />
    )}
    {PATHS[kind] && (
      <path
        d={PATHS[kind]}
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    )}
  </svg>
);

interface Stop {
  kind: MarkKind;
  text: string;
  startedAt?: string;
}

// In a narrow place the route runs downwards, otherwise to the right.
const STOP =
  'relative min-h-18 last:min-h-0 @min-[35rem]:min-h-0 @min-[35rem]:[flex:var(--length)_0_5.75rem] @min-[35rem]:last:flex-none';
const LINE =
  'origin-top-left absolute top-3.5 -bottom-3.5 left-2.75 w-1.5 @min-[35rem]:top-[2.5625rem] @min-[35rem]:right-0 @min-[35rem]:bottom-auto @min-[35rem]:left-0 @min-[35rem]:h-1.5 @min-[35rem]:w-auto';
const CONTENT =
  'relative grid grid-cols-[1.75rem_6rem_auto] items-center gap-x-3 text-start @min-[35rem]:flex @min-[35rem]:flex-col @min-[35rem]:items-start';
const TIME =
  'text-small whitespace-nowrap text-soft @min-[35rem]:block @min-[35rem]:h-7';

/** The route of one delivery. Each finished attempt can be picked. */
export function DeliveryRoute({
  delivery,
  picked,
  onPick,
  draws = false,
}: {
  delivery: DeliveryDetail;
  picked: number | undefined;
  onPick: (attemptNumber: number) => void;
  /** Draws the whole route once, stop by stop, when the page opens. */
  draws?: boolean;
}) {
  const { attempts, status, nextAttemptAt } = delivery;
  const stops: Stop[] = attempts.map((attempt, index) => ({
    kind: isAccepted(attempt)
      ? 'good'
      : status === 'dead' && index === attempts.length - 1
        ? 'end'
        : 'bad',
    text: shortResult(attempt),
    startedAt: attempt.startedAt,
  }));
  if (status === 'pending') {
    stops.push({
      kind: 'next',
      text: attempts.length ? 'Next' : 'Waiting',
      startedAt: nextAttemptAt ?? undefined,
    });
  }
  if (status === 'processing') stops.push({ kind: 'now', text: 'Sending' });
  if (status === 'canceled') {
    stops.push({
      kind: 'stopped',
      text: 'Canceled',
      startedAt: delivery.finishedAt ?? undefined,
    });
  }
  // Only what happens while someone watches may move.
  const [known] = useState(stops.length);
  const [knownAttempts] = useState(attempts.length);
  const list = useRef<HTMLOListElement>(null);
  const last = useRef<{ width: number; stops: { x: number; w: number }[] }>(
    undefined,
  );
  useLayoutEffect(() => {
    // A new stop takes its place from the others, so they move over to it.
    const items = [...list.current!.children] as HTMLElement[];
    const before = last.current;
    const now = {
      width: list.current!.offsetWidth,
      stops: items.map((item) => ({ x: item.offsetLeft, w: item.offsetWidth })),
    };
    last.current = now;
    if (before?.width !== now.width) return;
    before.stops.forEach((old, index) => {
      const place = now.stops[index];
      if (!place) return;
      const item = items[index]!;
      moveFrom(item, { x: old.x - place.x }, 300);
      // The line of the last one is new, and draws itself.
      if (index === before.stops.length - 1) return;
      const [line, wait] = ['line', 'wait'].map((name) =>
        item.querySelector(`[data-${name}]`),
      );
      moveFrom(line, { width: old.w / place.w }, 300);
      moveFrom(wait, { x: (old.w - place.w) / 2 }, 300);
    });
  }, [attempts.length, status]);
  const line = {
    succeeded: 'bg-green',
    dead: 'bg-red',
    canceled: 'bg-soft',
    pending: 'bg-amber',
    processing: 'bg-amber',
  }[status];
  return (
    <ol
      ref={list}
      aria-label="Route of this delivery"
      className="@min-[35rem]:flex @min-[35rem]:pb-1"
    >
      {stops.map(({ kind, text, startedAt }, index) => {
        const next = stops[index + 1];
        const wait =
          startedAt && next?.startedAt
            ? Date.parse(next.startedAt) - Date.parse(startedAt)
            : 0;
        const attempt = attempts[index];
        const motion = draws
          ? 'arrives'
          : attempt && index >= knownAttempts
            ? 'arrives'
            : index >= known
              ? 'appears'
              : '';
        const lineIsNew = draws || index >= known - 1;
        const content = (
          <>
            <span className={`${TIME} ${motion && 'appears'}`}>
              {startedAt ? clockTime(startedAt, true) : 'Now'}
            </span>{' '}
            {/* Only once: a second one for the other direction would play its
                motion again whenever the width changes. */}
            <Mark key={kind} kind={kind} motion={motion} />
            <span
              className={`${motion && 'appears'} font-semibold whitespace-nowrap underline-offset-5 @min-[35rem]:mt-2 @min-[35rem]:block ${attempt && attempt.attemptNumber === picked ? 'underline decoration-2' : ''}`}
            >
              {text}
            </span>
          </>
        );
        return (
          <li
            key={index}
            className={STOP}
            style={
              {
                '--length': lengthOf(wait).toFixed(1),
                ...(draws && { '--delay': `${index * 260}ms` }),
              } as CSSProperties
            }
          >
            {next && (
              <span
                data-line
                className={`${LINE} ${line} ${lineIsNew ? 'draws' : ''}`}
              />
            )}
            {attempt ? (
              <button
                type="button"
                aria-pressed={attempt.attemptNumber === picked}
                // Holds the visible words in their order, for control by voice.
                aria-label={`Attempt ${attempt.attemptNumber}, ${clockTime(attempt.startedAt, true)} ${text}: ${longResult(attempt)}`}
                onClick={() => onPick(attempt.attemptNumber)}
                className={`${CONTENT} tap rounded-control`}
              >
                {content}
              </button>
            ) : (
              <div className={CONTENT}>{content}</div>
            )}
            {wait > 0 && (
              <span
                data-wait
                className={`${lineIsNew ? 'appears' : ''} absolute top-8 left-10 text-small whitespace-nowrap text-soft @min-[35rem]:top-12 @min-[35rem]:right-0 @min-[35rem]:left-7 @min-[35rem]:text-center`}
              >
                <span className="@min-[35rem]:sr-only">Waited </span>
                {duration(wait < 1000 ? wait : Math.round(wait / 1000) * 1000)}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
