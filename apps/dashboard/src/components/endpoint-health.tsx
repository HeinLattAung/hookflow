import type { Analytics } from '@/lib/types';

/**
 * One mark for each hour or day of the period, oldest first. Red is also
 * taller, so the colour is not the only difference. The words beside it say
 * the same to a screen reader.
 */
export const HealthStrip = ({ buckets }: Pick<Analytics, 'buckets'>) => (
  <span
    aria-hidden
    data-marks
    className="flex h-5 w-36 max-w-full items-end justify-between"
  >
    {buckets.map(({ start, dead, succeeded, unfinished }) => (
      <span
        key={start}
        className={`w-1 rounded-mark ${
          dead > 0
            ? 'h-5 bg-red'
            : unfinished > 0
              ? 'h-3 bg-amber'
              : succeeded > 0
                ? 'h-3 bg-green'
                : 'h-0.5 bg-edge/50'
        }`}
      />
    ))}
  </span>
);
