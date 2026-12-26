'use client';

import { type CSSProperties, useState } from 'react';
import { shortResult, isAccepted, longResult } from '@/lib/attempts';
import { clockTime, duration } from '@/lib/format';
import { lengthOf } from '@/lib/route';
import type { DeliveryDetail } from '@/lib/types';

const MARKS = {
  bad: 'fill-ground stroke-red [&_path]:stroke-red',
  end: 'fill-red stroke-red [&_path]:stroke-on-action',
  good: 'fill-blue stroke-blue [&_path]:stroke-on-action',
  next: 'fill-ground stroke-amber [stroke-dasharray:3_3]',
  now: 'fill-ground stroke-amber',
  stopped: 'fill-ground stroke-soft [&_path]:stroke-soft',
};
type MarkKind = keyof typeof MARKS;

const PATHS: Partial<Record<MarkKind, string>> = {
  bad: 'm7 7 6 6m0-6-6 6',
  end: 'm7 7 6 6m0-6-6 6',
  good: 'm6 10.3 2.8 2.7L14 7.4',
  stopped: 'M6.5 10h7',
};

const Mark = ({ kind, isNew }: { kind: MarkKind; isNew: boolean }) => (
  <svg
    viewBox="0 0 20 20"
    aria-hidden
    className={`size-7 shrink-0 [stroke-width:1.8] ${MARKS[kind]} ${isNew ? 'arrives' : ''}`}
  >
    {kind === 'end' ? (
      <rect x="2" y="2" width="16" height="16" rx="1" />
    ) : (
      <circle cx="10" cy="10" r="8.9" />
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
  'absolute top-3.5 -bottom-3.5 left-3 w-0.75 @min-[35rem]:top-[2.625rem] @min-[35rem]:right-0 @min-[35rem]:bottom-auto @min-[35rem]:left-0 @min-[35rem]:h-0.75 @min-[35rem]:w-auto';
const CONTENT =
  'relative grid grid-cols-[1.75rem_6rem_auto] items-center gap-x-3 text-start @min-[35rem]:block';
const TIME =
  'text-small whitespace-nowrap text-soft @min-[35rem]:block @min-[35rem]:h-7';

/** The route of one delivery. Each finished attempt can be picked. */
export function DeliveryRoute({
  delivery,
  picked,
  onPick,
}: {
  delivery: DeliveryDetail;
  picked: number | undefined;
  onPick: (attemptNumber: number) => void;
}) {
  const { attempts, status, nextAttemptAt } = delivery;
  // Only what happens while someone watches may move.
  const [known] = useState(attempts.length);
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
  const line = {
    succeeded: 'bg-blue',
    dead: 'bg-red',
    canceled: 'bg-soft',
    pending: 'bg-amber',
    processing: 'bg-amber',
  }[status];
  return (
    <ol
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
        const content = (
          <>
            <span className="@min-[35rem]:hidden">
              <Mark
                key={kind}
                kind={kind}
                isNew={index >= known && !!attempt}
              />
            </span>
            <span className={TIME}>
              {startedAt ? clockTime(startedAt, true) : 'Now'}
            </span>{' '}
            <span className="hidden @min-[35rem]:block">
              <Mark
                key={kind}
                kind={kind}
                isNew={index >= known && !!attempt}
              />
            </span>
            <span
              className={`font-semibold whitespace-nowrap underline-offset-5 @min-[35rem]:mt-2 @min-[35rem]:block ${attempt?.attemptNumber === picked ? 'underline decoration-2' : ''}`}
            >
              {text}
            </span>
          </>
        );
        return (
          <li
            key={index}
            className={STOP}
            style={{ '--length': lengthOf(wait).toFixed(1) } as CSSProperties}
          >
            {next && <span className={`${LINE} ${line}`} />}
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
              <span className="absolute top-8 left-10 text-small whitespace-nowrap text-soft @min-[35rem]:top-12 @min-[35rem]:right-0 @min-[35rem]:left-7 @min-[35rem]:text-center">
                <span className="sr-only">Then a wait of </span>
                {duration(wait < 1000 ? wait : Math.round(wait / 1000) * 1000)}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
