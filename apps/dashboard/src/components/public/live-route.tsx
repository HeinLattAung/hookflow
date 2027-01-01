'use client';

import { useEffect, useState } from 'react';
import { DeliveryRoute } from '@/components/delivery-route';
import { Button } from '@/components/ui';
import { longResult } from '@/lib/attempts';
import { begin, isMoving, recovered, step } from '@/lib/simulation';

/** How long a visitor waits instead of seconds and minutes. */
const SENDING_MS = 700;
const WAITING_MS = 1500;

/**
 * A delivery that the visitor can break and repair. It is drawn by the same part
 * as in the dashboard, and draws itself once when the page
 * opens: the one special moment. The style sheet does that, so it does not wait
 * for the scripts. Afterwards nothing moves before someone asks for it.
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
      status === 'pending' ? WAITING_MS : SENDING_MS,
    );
    return () => clearTimeout(timer);
  }, [delivery, isDown, moving, status]);

  function start(down: boolean) {
    setIsDown(down);
    setPicked(undefined);
    setDelivery(begin());
    setRun(run + 1);
  }

  const shown = attempts.find(
    ({ attemptNumber }) => attemptNumber === (picked ?? attemptCount),
  );
  return (
    <div className="@container">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <p role="status" className="text-section font-medium text-balance">
          {status === 'succeeded' &&
            (attemptCount === 1
              ? 'order.created arrived at the first attempt'
              : `order.created arrived at attempt ${attemptCount}`)}
          {status === 'dead' &&
            'The receiver stayed down, so HookFlow stopped after 5 attempts'}
          {moving &&
            (isDown
              ? 'The receiver is down. HookFlow keeps trying.'
              : attemptCount > 0
                ? 'Repaired. The next attempt will arrive.'
                : 'Sending it again')}
        </p>
        {status === 'succeeded' && (
          <Button onClick={() => start(true)}>Break the receiver</Button>
        )}
        {status === 'dead' && (
          <Button onClick={() => start(false)}>Repair and send again</Button>
        )}
        {moving && (
          <Button disabled={!isDown} onClick={() => setIsDown(false)}>
            Repair the receiver
          </Button>
        )}
      </div>
      {/* The height of five attempts, so the page below does not jump. */}
      <div className="mt-8 min-h-[23.5rem] @min-[35rem]:min-h-28 lg:[zoom:1.3]">
        <div className="@container">
          <DeliveryRoute
            key={run}
            delivery={delivery}
            picked={shown?.attemptNumber}
            onPick={setPicked}
            draws={run === 0}
          />
        </div>
      </div>
      <p className="mt-2 min-h-[1.45em] text-soft">
        {shown && `Attempt ${shown.attemptNumber}: ${longResult(shown)}. `}
        Sample delivery, with the real waits, only faster.
      </p>
    </div>
  );
}
