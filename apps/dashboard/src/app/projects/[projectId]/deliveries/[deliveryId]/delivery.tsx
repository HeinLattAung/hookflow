'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { StatusBadge } from '@/components/delivery-status';
import { Button, Heading, Notice, Time } from '@/components/ui';
import { api } from '@/lib/api';
import { duration, fullTime } from '@/lib/format';
import type { Attempt, DeliveryDetail } from '@/lib/types';
import { useEndpoints, useProject } from '@/lib/use-project';

const ERRORS: Record<string, string> = {
  timeout: 'The receiver did not answer in time',
  dns: 'The host name was not found',
  connection: 'The connection failed',
  blocked_ip: 'Blocked: the address is not public',
  worker_lost: 'HookFlow was interrupted, so the result is unknown',
};

export function Delivery() {
  const { deliveryId } = useParams<{ deliveryId: string }>();
  const { projectId, path, can } = useProject();
  const base = `/projects/${projectId}`;
  const router = useRouter();
  const endpoints = useEndpoints();
  const deliveryPath = `${path}/deliveries/${deliveryId}`;
  const query = useQuery({
    queryKey: [projectId, 'delivery', deliveryId],
    queryFn: () => api<DeliveryDetail>(deliveryPath),
    refetchInterval: ({ state }) =>
      state.data && !state.data.finishedAt ? 2000 : false,
  });
  const replay = useMutation({
    mutationFn: () =>
      api<{ deliveryId: string }>(`${deliveryPath}/replay`, { method: 'POST' }),
    onSuccess: (created) =>
      router.push(`${base}/deliveries/${created.deliveryId}`),
  });

  if (!query.data) return <Notice error={query.error} />;
  const delivery = query.data;
  return (
    <>
      <Heading
        title={
          <span className="flex items-center gap-3">
            Delivery <StatusBadge status={delivery.status} />
          </span>
        }
      >
        {delivery.finishedAt && can('developer') && (
          <Button
            kind="primary"
            busy={replay.isPending}
            onClick={() => replay.mutate()}
          >
            Replay
          </Button>
        )}
      </Heading>
      <Notice error={replay.error} />
      <dl className="mb-7 grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr] [&_dt]:text-muted">
        <dt>Endpoint</dt>
        <dd className="break-all">{endpoints.urlOf(delivery.endpointId)}</dd>
        <dt>Event</dt>
        <dd>
          <Link
            href={`${base}/events/${delivery.eventId}`}
            className="text-blue-ink underline"
          >
            See the event and its data
          </Link>
        </dd>
        <dt>Created</dt>
        <dd>
          {fullTime(delivery.createdAt)}
          {delivery.replayRequestId && ', by a replay'}
        </dd>
      </dl>
      <h2 className="mb-3 font-semibold">Attempts</h2>
      <ol className="space-y-3">
        {delivery.attempts.map((attempt) => (
          <AttemptItem key={attempt.attemptNumber} attempt={attempt} />
        ))}
        {delivery.status === 'pending' && delivery.nextAttemptAt && (
          <li className="rounded-lg border border-dashed border-grey px-4 py-3 text-muted">
            Next attempt <Time value={delivery.nextAttemptAt} />
          </li>
        )}
        {delivery.status === 'processing' && (
          <li className="rounded-lg border border-dashed border-grey px-4 py-3 text-muted">
            Sending now
          </li>
        )}
      </ol>
      {delivery.status === 'canceled' && (
        <p className="mt-3 text-muted">
          The endpoint was disabled or deleted, so HookFlow stopped.
        </p>
      )}
    </>
  );
}

function AttemptItem({ attempt }: { attempt: Attempt }) {
  const { responseStatus, responseBody, errorCode, durationMs } = attempt;
  const ok =
    responseStatus !== null && responseStatus >= 200 && responseStatus < 300;
  return (
    <li
      className={`rounded-lg border border-l-4 border-line bg-surface px-4 py-3 ${ok ? 'border-l-blue' : 'border-l-red'}`}
    >
      <div className="flex flex-wrap justify-between gap-x-6 gap-y-1">
        <p className="font-medium">
          {responseStatus !== null
            ? `Attempt ${attempt.attemptNumber}: ${ok ? 'accepted' : 'refused'} with ${responseStatus}`
            : `Attempt ${attempt.attemptNumber}: ${ERRORS[errorCode ?? ''] ?? errorCode}`}
        </p>
        <p className="text-sm text-muted">
          {fullTime(attempt.startedAt)}
          {durationMs !== null && `, took ${duration(durationMs)}`}
        </p>
      </div>
      {responseBody && (
        <pre className="mt-2 max-h-60 overflow-auto rounded-md bg-page p-3 text-sm break-all whitespace-pre-wrap">
          {responseBody}
        </pre>
      )}
    </li>
  );
}
