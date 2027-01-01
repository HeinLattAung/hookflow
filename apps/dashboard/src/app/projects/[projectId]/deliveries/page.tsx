import type { Metadata } from 'next';
import { Route } from '@/components/delivery-status';
import { NothingPicked } from '@/components/split';
import type { DeliveryStatus } from '@/lib/types';

export const metadata: Metadata = { title: 'Deliveries' };

/** Seconds from the first attempt to each of the others. */
const ROUTES: [status: DeliveryStatus, seconds: number[], text: string][] = [
  ['succeeded', [0], 'Delivered on the first attempt'],
  ['succeeded', [0, 6, 42], 'Two attempts failed, the third one arrived'],
  ['pending', [0, 6], 'Two attempts failed, the next one is to come'],
  ['dead', [0, 6, 42, 190, 900], 'Every attempt failed, so HookFlow gave up'],
];
const at = (seconds: number) => new Date(seconds * 1000).toISOString();

export default function Page() {
  return (
    <NothingPicked title="Pick a delivery to see what happened">
      <div className="max-w-prose">
        <p className="mb-3 headline text-section">How to read a route</p>
        <ul className="divide-y divide-line border-y border-line">
          {ROUTES.map(([status, seconds, text]) => (
            <li key={text} className="flex items-center gap-5 py-2.5">
              <span className="shrink-0">
                <Route
                  status={status}
                  attemptCount={seconds.length}
                  attemptTimes={seconds.map(at)}
                  nextAttemptAt={status === 'pending' ? at(42) : null}
                />
              </span>
              <span className="text-soft">{text}</span>
            </li>
          ))}
        </ul>
      </div>
    </NothingPicked>
  );
}
