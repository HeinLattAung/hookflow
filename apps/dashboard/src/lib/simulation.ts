import type { DeliveryDetail } from './types';

/** The waits of the real worker, which adds up to half of each at random. */
const WAITS = [5, 30, 120, 600];

// Made from parts, so that the clock says the same in every time zone. The
// server draws the first picture, and the browser must draw the same one.
const START = new Date(2026, 0, 5, 9, 41, 7).getTime();
const at = (time: number) => new Date(time).toISOString();

/** A new delivery whose first attempt is being sent. */
export const begin = (): DeliveryDetail => ({
  id: 'sample',
  eventId: 'sample',
  eventType: 'order.created',
  endpointId: 'sample',
  replayRequestId: null,
  status: 'processing',
  attemptCount: 0,
  nextAttemptAt: at(START),
  createdAt: at(START),
  finishedAt: null,
  attempts: [],
});

export const isMoving = ({ status }: DeliveryDetail) =>
  status === 'pending' || status === 'processing';

/** What happens next: the wait ends, or the receiver answers. */
export function step(
  delivery: DeliveryDetail,
  isReceiverDown: boolean,
): DeliveryDetail {
  if (delivery.status === 'pending') {
    return { ...delivery, status: 'processing' };
  }
  if (delivery.status !== 'processing') return delivery;
  const startedAt = delivery.nextAttemptAt!;
  const attemptCount = delivery.attemptCount + 1;
  const attempts = [
    ...delivery.attempts,
    {
      attemptNumber: attemptCount,
      startedAt,
      durationMs: 60,
      responseStatus: isReceiverDown ? 503 : 200,
      responseBody: '',
      errorCode: null,
    },
  ];
  const wait = WAITS[attemptCount - 1];
  if (isReceiverDown && wait !== undefined) {
    const nextAttemptAt = at(Date.parse(startedAt) + wait * 1000);
    return {
      ...delivery,
      attempts,
      attemptCount,
      status: 'pending',
      nextAttemptAt,
    };
  }
  return {
    ...delivery,
    attempts,
    attemptCount,
    status: isReceiverDown ? 'dead' : 'succeeded',
    nextAttemptAt: null,
    finishedAt: startedAt,
  };
}

/** A finished delivery that arrived after some failures. */
export function recovered(failures: number): DeliveryDetail {
  let delivery = begin();
  while (isMoving(delivery)) {
    delivery = step(delivery, delivery.attemptCount < failures);
  }
  return delivery;
}
