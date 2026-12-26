import { describe, expect, it } from 'vitest';
import { begin, isMoving, recovered, step } from './simulation';

const waits = (times: string[]) =>
  times
    .slice(1)
    .map((time, i) => (Date.parse(time) - Date.parse(times[i]!)) / 1000);

describe('the sample delivery', () => {
  it('gives up after five attempts with the waits of the worker', () => {
    let delivery = begin();
    while (isMoving(delivery)) delivery = step(delivery, true);
    expect(delivery.status).toBe('dead');
    expect(waits(delivery.attempts.map(({ startedAt }) => startedAt))).toEqual([
      5, 30, 120, 600,
    ]);
    expect(step(delivery, false)).toBe(delivery);
  });

  it('arrives once the receiver works', () => {
    const { status, attempts, nextAttemptAt } = recovered(3);
    expect(status).toBe('succeeded');
    expect(attempts.map(({ responseStatus }) => responseStatus)).toEqual([
      503, 503, 503, 200,
    ]);
    expect(nextAttemptAt).toBeNull();
  });
});
