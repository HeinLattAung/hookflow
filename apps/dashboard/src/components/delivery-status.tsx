import type { DeliveryStatus } from '@/lib/types';

const STATUS: Record<DeliveryStatus, [text: string, className: string]> = {
  succeeded: ['Delivered', 'bg-blue-soft text-blue-ink'],
  pending: ['Waiting', 'bg-amber-soft text-amber-ink'],
  processing: ['Sending', 'bg-amber-soft text-amber-ink'],
  dead: ['Failed', 'bg-red-soft text-red-ink'],
  canceled: ['Canceled', 'bg-page text-muted'],
};

export const statusText = (status: DeliveryStatus) => STATUS[status][0];

export function StatusBadge({ status }: { status: DeliveryStatus }) {
  const [text, className] = STATUS[status];
  return (
    <span
      className={`rounded px-2 py-0.5 text-sm font-medium whitespace-nowrap ${className}`}
    >
      {text}
    </span>
  );
}

const MAX_ATTEMPTS = 5;

/**
 * The attempts of a delivery in order: a cross for each failure, a tick for the
 * success, and an empty ring for each attempt it still has left.
 */
export function AttemptTrack({
  status,
  attemptCount,
}: {
  status: DeliveryStatus;
  attemptCount: number;
}) {
  const unfinished = status === 'pending' || status === 'processing';
  const failed =
    status === 'succeeded' || status === 'processing'
      ? attemptCount - 1
      : attemptCount;
  const marks = [
    ...Array<'failed'>(Math.max(failed, 0)).fill('failed'),
    ...(status === 'succeeded' ? ['delivered' as const] : []),
    ...(unfinished
      ? Array<'left'>(Math.max(MAX_ATTEMPTS - failed, 0)).fill('left')
      : []),
  ];
  const label = `${attemptCount} ${attemptCount === 1 ? 'attempt' : 'attempts'}`;
  if (marks.length === 0) return <span className="text-muted">Not sent</span>;
  const width = marks.length * 18 - 4;
  return (
    <svg
      role="img"
      aria-label={label}
      width={width}
      height="14"
      viewBox={`0 0 ${width} 14`}
      className="overflow-visible"
    >
      <title>{label}</title>
      <line x1="7" x2={width - 7} y1="7" y2="7" className="stroke-line" />
      {marks.map((mark, index) => (
        <g key={index} transform={`translate(${index * 18})`}>
          <circle
            cx="7"
            cy="7"
            r="6"
            strokeWidth="1.5"
            className={
              mark === 'delivered'
                ? 'fill-blue stroke-blue'
                : mark === 'failed'
                  ? 'fill-surface stroke-red'
                  : 'fill-surface stroke-line'
            }
          />
          {mark !== 'left' && (
            <path
              d={
                mark === 'delivered'
                  ? 'M4.2 7.2 6.3 9.2 9.9 5'
                  : 'M5 5 9 9 M9 5 5 9'
              }
              fill="none"
              strokeWidth="1.5"
              strokeLinecap="round"
              className={mark === 'delivered' ? 'stroke-white' : 'stroke-red'}
            />
          )}
        </g>
      ))}
    </svg>
  );
}
