'use client';

import { useEffect, useState } from 'react';
import { DeliveryRoute } from '@/components/delivery-route';
import { Button } from '@/components/ui';
import { longResult } from '@/lib/attempts';
import { begin, isMoving, recovered, step } from '@/lib/simulation';
import { Street } from './street';

/** How long a visitor waits instead of seconds and minutes. */
const SENDING_MS = 900;
const WAITING_MS = 1700;
const WAITS = ['5 seconds', '30 seconds', '2 minutes', '10 minutes'];

/**
 * A street with a shop that the visitor can close and open, and the route of
 * the delivery below it, drawn by the same part as in the dashboard. The route
 * draws itself once when the page opens. The style sheet does that, so it does
 * not wait for the scripts. Afterwards nothing moves before someone asks for it.
 */
export function LiveRoute() {
  const [run, setRun] = useState(0);
  const [delivery, setDelivery] = useState(() => recovered(3));
  const [isDown, setIsDown] = useState(false);
  const [picked, setPicked] = useState<number>();
  const { status, attempts, attemptCount } = delivery;
  const moving = isMoving(delivery);

  useEffect(() => {
    if (!moving) return;
    const timer = setTimeout(
      () => setDelivery(step(delivery, isDown)),
      status === 'pending' && attemptCount > 0 ? WAITING_MS : SENDING_MS,
    );
    return () => clearTimeout(timer);
  }, [delivery, isDown, moving, status, attemptCount]);

  function press() {
    if (moving) return setIsDown(!isDown);
    setIsDown(status === 'succeeded');
    setPicked(undefined);
    // Not sent yet: the courier fetches the letter first.
    setDelivery({ ...begin(), status: 'pending' });
    setRun(run + 1);
  }

  const shown = attempts.find(
    ({ attemptNumber }) => attemptNumber === (picked ?? attemptCount),
  );
  return (
    <>
      <Street
        spot={
          status === 'succeeded'
            ? 'done'
            : status === 'processing'
              ? 'door'
              : 'roof'
        }
        // Not on its way home to fetch a new one.
        hasLetter={
          status !== 'succeeded' &&
          (status === 'processing' || attemptCount > 0)
        }
        isOpen={!isDown}
      />
      <section
        aria-label="A delivery that fails and recovers"
        // The marks of the route are filled with the colour of the ground.
        className="-mt-0.5 bg-night [--ground:#0d1633]"
      >
        <div className="mx-auto grid max-w-330 items-start gap-x-14 gap-y-8 px-4 py-8 sm:px-6 lg:grid-cols-[21rem_minmax(0,1fr)] lg:px-9 lg:py-10">
          <div>
            {/* Room for the longest one, so that nothing below moves. */}
            <p role="status" className="min-h-[3lh] headline text-section">
              {sentenceOf()}
            </p>
            <Button kind="primary" className="mt-4" onClick={press}>
              {status === 'succeeded'
                ? 'Close Night Shop'
                : status === 'dead'
                  ? 'Open it and send again'
                  : isDown
                    ? 'Open Night Shop'
                    : 'Close it again'}
            </Button>
          </div>
          <div className="@container min-w-0">
            {/* The height of five attempts. */}
            <div className="min-h-[23.5rem] @min-[35rem]:min-h-28">
              <DeliveryRoute
                key={run}
                delivery={delivery}
                picked={shown?.attemptNumber}
                onPick={setPicked}
                draws={run === 0}
              />
            </div>
            <p className="mt-3 min-h-[2lh] text-small text-soft sm:min-h-[1lh]">
              {shown &&
                `Attempt ${shown.attemptNumber}: ${longResult(shown)}. `}
              Sample delivery, with the real waits, only faster.
            </p>
          </div>
        </div>
      </section>
    </>
  );

  function sentenceOf() {
    if (status === 'succeeded') {
      return attemptCount === 1
        ? 'Delivered at the first attempt.'
        : `Delivered at attempt ${attemptCount}. Night Shop was closed before.`;
    }
    if (status === 'dead') {
      return 'Night Shop never opened. After 5 attempts, HookFlow keeps the webhook for you.';
    }
    if (!isDown) {
      return attemptCount > 0
        ? 'Night Shop is open again. The next knock will work.'
        : 'Night Shop is open. The webhook is on its way.';
    }
    return attemptCount > 0
      ? `Nobody answered. The next knock comes after ${WAITS[attemptCount - 1]}.`
      : 'Night Shop is closed. Watch what happens.';
  }
}
