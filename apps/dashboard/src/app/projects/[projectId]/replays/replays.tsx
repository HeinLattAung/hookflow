'use client';

import Link from 'next/link';
import { useState } from 'react';
import { BandButton } from '@/components/band';
import { statusText } from '@/components/delivery-status';
import { Pigeon } from '@/components/drawings';
import { Letters } from '@/components/page-drawings';
import { Lead, PageTop } from '@/components/page-top';
import { ReplayForm } from '@/components/replay-failures';
import { Fetching } from '@/components/states';
import { Empty, LoadMore, Panel, Time } from '@/components/ui';
import { WithUrl } from '@/components/url';
import type { DeliveryStatus, Replay } from '@/lib/types';
import { usePages } from '@/lib/use-pages';
import { useEndpoints, useProject } from '@/lib/use-project';

const STATUS: Record<Replay['status'], string> = {
  pending: 'Waiting to start',
  running: 'Running',
  completed: 'All queued',
  failed: 'Stopped by an error',
};

export function Replays() {
  const { projectId, path, can } = useProject();
  const [isAdding, setIsAdding] = useState(false);
  const { query: replays, rows } = usePages<Replay>(
    [projectId, 'replays'],
    `${path}/replays`,
  );
  return (
    <>
      <PageTop
        title="Replays"
        action={
          can('developer') && (
            <BandButton isOpen={isAdding} onOpen={() => setIsAdding(true)}>
              Send failures again
            </BandButton>
          )
        }
        drawing={
          <div className="flex items-end gap-6 max-sm:hidden">
            <Letters />
            <Pigeon />
          </div>
        }
      >
        <Lead>
          When a receiver was down for long, send everything it missed once it
          works again.
        </Lead>
      </PageTop>
      {isAdding && <ReplayForm inBand onClose={() => setIsAdding(false)} />}
      <Fetching query={replays} />
      {rows && (
        <div className="max-w-5xl">
          <Panel>
            {rows.length === 0 ? (
              <Empty title="No replays yet">
                Every time you send a delivery again, it is listed here with its
                result.
              </Empty>
            ) : (
              <ul className="divide-y divide-line border-y border-line">
                {rows.map((replay) => (
                  <ReplayItem key={replay.id} replay={replay} />
                ))}
              </ul>
            )}
            <LoadMore query={replays} />
          </Panel>
        </div>
      )}
    </>
  );
}

/** What needs attention first, as in the words of an event. */
const PARTS: [status: DeliveryStatus, color: string][] = [
  ['dead', 'bg-red'],
  ['processing', 'bg-amber'],
  ['pending', 'bg-amber'],
  ['canceled', 'bg-soft'],
  ['succeeded', 'bg-green'],
];

function ReplayItem({ replay }: { replay: Replay }) {
  const { projectId } = useProject();
  const { urlOf } = useEndpoints();
  const { filter, status, deliveries, createdAt } = replay;
  const { deliveryId, endpointId, eventType } = filter;
  const results = PARTS.map(([status, color]) => ({
    status,
    color,
    count: deliveries[status] ?? 0,
  })).filter(({ count }) => count > 0);
  return (
    <li className="px-3 py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="min-w-0 font-semibold break-words">
          {deliveryId ? (
            <Link
              href={`/projects/${projectId}/deliveries/${deliveryId}`}
              className="tap underline"
            >
              One delivery
            </Link>
          ) : (
            <>
              Failures of {eventType ?? 'all events'} to{' '}
              <WithUrl
                text={endpointId ? urlOf(endpointId) : 'all endpoints'}
              />
            </>
          )}
        </h2>
        <span className="text-small text-soft">
          <Time value={createdAt} />
        </span>
      </div>
      {results.length > 0 && (
        <div aria-hidden data-marks className="mt-3 flex h-3.5 gap-0.75">
          {results.map(({ status, color, count }) => (
            <span
              key={status}
              className={`min-w-1.5 rounded-mark ${color}`}
              style={{ flex: `${count} 0 0` }}
            />
          ))}
        </div>
      )}
      <p className="mt-2 text-small text-soft">
        {STATUS[status]}
        {': '}
        {results.length > 0
          ? results.map(({ status, count }, index) => (
              <span key={status}>
                {index > 0 && ', '}
                <span
                  className={status === 'dead' ? 'font-semibold text-bad' : ''}
                >
                  {count.toLocaleString('en')}{' '}
                  {statusText(status).toLowerCase()}
                </span>
              </span>
            ))
          : status === 'completed'
            ? 'there was nothing to send again'
            : 'nothing to send again so far'}
      </p>
    </li>
  );
}
