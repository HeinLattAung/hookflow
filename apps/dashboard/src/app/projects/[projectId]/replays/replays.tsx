'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { statusText } from '@/components/delivery-status';
import { ReplayFailures } from '@/components/replay-failures';
import { Fetching } from '@/components/states';
import {
  Button,
  Empty,
  Heading,
  LoadMore,
  Notice,
  Panel,
  Time,
} from '@/components/ui';
import { api } from '@/lib/api';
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
  const { projectId, path } = useProject();
  const { query: replays, rows } = usePages<Replay>(
    [projectId, 'replays'],
    `${path}/replays`,
  );
  return (
    <>
      <Heading title="Replays">
        <ReplayFailures />
      </Heading>
      <Fetching query={replays} />
      {rows && (
        <Panel>
          {rows.length === 0 ? (
            <Empty title="No replays yet">
              When a receiver was down for long, replay its failed deliveries
              here once it works again.
            </Empty>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {rows.map((replay, index) => (
                <ReplayItem
                  key={replay.id}
                  replay={replay}
                  initiallyOpen={index === 0}
                />
              ))}
            </ul>
          )}
          <LoadMore query={replays} />
        </Panel>
      )}
    </>
  );
}

function ReplayItem({
  replay,
  initiallyOpen,
}: {
  replay: Replay;
  initiallyOpen: boolean;
}) {
  const { projectId, path } = useProject();
  const { urlOf } = useEndpoints();
  const [open, setOpen] = useState(initiallyOpen);
  const detail = useQuery({
    queryKey: [projectId, 'replays', replay.id],
    queryFn: () => api<Replay>(`${path}/replays/${replay.id}`),
    enabled: open,
    refetchInterval: ({ state }) => {
      const data = state.data;
      const done =
        data &&
        ['completed', 'failed'].includes(data.status) &&
        !data.deliveries?.pending &&
        !data.deliveries?.processing;
      return done ? false : 2000;
    },
  });
  const { deliveryId, endpointId, eventType } = replay.filter;
  const results = Object.entries(detail.data?.deliveries ?? {}) as [
    DeliveryStatus,
    number,
  ][];
  return (
    <li className="px-3 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="min-w-0 break-words">
          {deliveryId ? (
            <Link
              href={`/projects/${projectId}/deliveries/${deliveryId}`}
              className="tap font-medium underline"
            >
              One delivery
            </Link>
          ) : (
            <span className="font-medium">
              Failures of {eventType ?? 'all events'} to{' '}
              {endpointId ? urlOf(endpointId) : 'all endpoints'}
            </span>
          )}
          <span className="ml-3 text-small text-soft">
            <Time value={replay.createdAt} />
          </span>
        </p>
        <Button aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide result' : 'Show result'}
        </Button>
      </div>
      {open && detail.error && <Notice error={detail.error} />}
      {open && detail.data && (
        <p className="mt-1 text-small text-soft">
          {STATUS[detail.data.status]}
          {': '}
          {results.length > 0
            ? results
                .map(
                  ([status, count]) =>
                    `${count.toLocaleString('en')} ${statusText(status).toLowerCase()}`,
                )
                .join(', ')
            : 'nothing to replay so far'}
        </p>
      )}
    </li>
  );
}
