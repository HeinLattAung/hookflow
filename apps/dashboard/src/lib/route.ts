/** The four waits of the retry schedule, each at its longest, in milliseconds. */
const FULL_ROUTE = 1_132_500;

/** Waits go from seconds to minutes, so lengths use the square root. */
export const lengthOf = (ms: number) => Math.sqrt(Math.max(ms, 0) / 1000);

/**
 * Where the marks of a small route stand, from 0 to `width`. The same time has
 * the same length in every row, unless a receiver asked for a longer wait.
 * Marks keep a distance of `gap`, because the first waits are very short.
 */
export function placesOf(
  times: number[],
  width: number,
  gap: number,
): number[] {
  const [start = 0] = times;
  const total = Math.max((times.at(-1) ?? 0) - start, FULL_ROUTE);
  let previous = -gap;
  return times.map((time, index) => {
    const place = (lengthOf(time - start) / lengthOf(total)) * width;
    const roomForTheRest = width - gap * (times.length - 1 - index);
    previous = Math.min(Math.max(place, previous + gap), roomForTheRest);
    return previous;
  });
}
