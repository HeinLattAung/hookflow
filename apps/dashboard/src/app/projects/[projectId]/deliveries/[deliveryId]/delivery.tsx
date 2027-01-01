'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { DeliveryRoute } from '@/components/delivery-route';
import { Status, statusText } from '@/components/delivery-status';
import { Fetching, isMissing, Missing } from '@/components/states';
import {
  Button,
  Code,
  CopyButton,
  Fact,
  Facts,
  Notice,
  Time,
} from '@/components/ui';
import { api } from '@/lib/api';
import { advice, isAccepted, longResult } from '@/lib/attempts';
import { EventTypes, UrlInTitle } from '@/components/url';
import { duration, fullTime, shortUrl } from '@/lib/format';
import { formatJson } from '@/lib/json';
import type {
  Attempt,
  Delivery as DeliverySummary,
  DeliveryDetail,
  DeliveryStatus,
  Page,
} from '@/lib/types';
import { useEvent } from '@/lib/use-event';
import { useFilters } from '@/lib/use-filters';
import { useEndpoints, useProject } from '@/lib/use-project';

const ALL_ATTEMPTS = 5;

/** Between the event and the endpoint, as one sentence. */
const VERBS: Record<DeliveryStatus, string> = {
  succeeded: 'reached',
  dead: 'did not reach',
  pending: 'is on its way to',
  processing: 'is on its way to',
  canceled: 'was not sent to',
};

export function Delivery() {
  const { deliveryId } = useParams<{ deliveryId: string }>();
  const { projectId, path } = useProject();
  const query = useQuery({
    queryKey: [projectId, 'delivery', deliveryId],
    queryFn: () => api<DeliveryDetail>(`${path}/deliveries/${deliveryId}`),
    refetchInterval: ({ state }) =>
      state.data && !state.data.finishedAt ? 1000 : false,
  });
  if (query.data) {
    // Each delivery starts with its last attempt picked and nothing moving.
    return <Details key={deliveryId} delivery={query.data} />;
  }
  return isMissing(query.error) ? (
    <Missing
      inside
      title="This delivery does not exist"
      href={`/projects/${projectId}/deliveries`}
      link="See all deliveries"
    >
      It may belong to another project.
    </Missing>
  ) : (
    <Fetching query={query} />
  );
}

function Details({ delivery }: { delivery: DeliveryDetail }) {
  const { projectId, path, can } = useProject();
  const { query: filters } = useFilters();
  const endpoints = useEndpoints();
  const queries = useQueryClient();
  const router = useRouter();
  const [pickedNumber, setPicked] = useState<number>();
  const { id, eventId, endpointId, status, attempts, finishedAt } = delivery;
  const url = endpoints.urlOf(endpointId);
  const base = `/projects/${projectId}`;

  // Every time this event was sent to this endpoint, newest first.
  const sends = useQuery({
    queryKey: [projectId, 'deliveries', 'sends', eventId, endpointId],
    queryFn: () =>
      api<Page<DeliverySummary>>(
        `${path}/deliveries?eventId=${eventId}&endpointId=${endpointId}`,
      ),
    refetchInterval: ({ state }) =>
      state.data?.data.some((send) => !send.finishedAt) ? 2000 : false,
  });
  const newest = sends.data?.data[0];
  const newer = newest && newest.id !== id ? newest : undefined;

  const replay = useMutation({
    mutationFn: () =>
      api<{ deliveryId: string }>(`${path}/deliveries/${id}/replay`, {
        method: 'POST',
      }),
    onSuccess: (created) => {
      void queries.invalidateQueries({ queryKey: [projectId, 'deliveries'] });
      router.push(`${base}/deliveries/${created.deliveryId}${filters}`);
    },
  });

  const picked =
    attempts.find(({ attemptNumber }) => attemptNumber === pickedNumber) ??
    attempts.at(-1);
  const needsHelp = status === 'dead' && !newer;
  const title = `${delivery.eventType} ${VERBS[status]}`;
  return (
    <div className="appears">
      {/* Reads out what changes while the page is open, without the clock. */}
      <p role="status" className="sr-only">
        {title} {shortUrl(url)}
      </p>
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 flex-[1_1_18rem]">
          <h2 className="line-clamp-3 text-title-phone font-semibold [overflow-wrap:anywhere] @min-[35rem]:text-title">
            <EventTypes text={delivery.eventType} /> {VERBS[status]}{' '}
            <UrlInTitle url={url} />
          </h2>
          <p className="mt-3 flex flex-wrap gap-x-3">
            <Status status={status} />
            <span className="text-soft">
              <Explanation delivery={delivery} />
            </span>
          </p>
        </div>
        {finishedAt && can('developer') && (
          <Button
            kind={needsHelp ? 'primary' : 'secondary'}
            busy={replay.isPending}
            onClick={() => replay.mutate()}
            className="@max-[35rem]:w-full"
          >
            Send again
          </Button>
        )}
      </div>
      {replay.error && (
        <div className="mt-4">
          <Notice error={replay.error} />
        </div>
      )}
      {newer && (
        <p className="mt-4">
          It was sent again <Time value={newer.createdAt} />:{' '}
          {statusText(newer.status).toLowerCase()}.{' '}
          <Link
            href={`${base}/deliveries/${newer.id}${filters}`}
            className="tap font-medium underline"
          >
            See the newest delivery
          </Link>
        </p>
      )}
      <div className="mt-8 mb-8">
        <DeliveryRoute
          delivery={delivery}
          picked={picked?.attemptNumber}
          onPick={setPicked}
        />
      </div>
      <div className="grid gap-x-9 gap-y-8 border-t border-line pt-6 @min-[42rem]:grid-cols-2">
        {picked && (
          <Answer attempt={picked} showAdvice={status !== 'succeeded'} />
        )}
        <Request eventId={eventId} url={url} />
      </div>
      <div className="mt-10 border-t border-line pt-6">
        <Facts>
          <Fact name="Endpoint">
            {endpoints.has(endpointId) ? (
              <Link
                href={`${base}/endpoints/${endpointId}`}
                className="tap underline"
              >
                {url}
              </Link>
            ) : (
              url
            )}
          </Fact>
          <Fact name="Event">
            <Link href={`${base}/events/${eventId}`} className="tap underline">
              See the event and where else it went
            </Link>
          </Fact>
          <Fact name="Created">
            {fullTime(delivery.createdAt)}
            {delivery.replayRequestId && ', by sending it again'}
          </Fact>
          <Fact name="Delivery ID">
            <span className="break-all">{id}</span>
          </Fact>
        </Facts>
      </div>
    </div>
  );
}

function Explanation({ delivery }: { delivery: DeliveryDetail }) {
  const { status, attempts, nextAttemptAt } = delivery;
  const count = attempts.length;
  const took = duration(
    Date.parse(attempts.at(-1)?.startedAt ?? '') -
      Date.parse(attempts[0]?.startedAt ?? ''),
  );
  switch (status) {
    case 'succeeded':
      return count === 1
        ? 'Accepted on the first attempt'
        : `Accepted on attempt ${count}, after ${took}`;
    case 'dead':
      return count === ALL_ATTEMPTS
        ? `HookFlow stopped after ${count} attempts in ${took}`
        : 'HookFlow did not try again, because this will not change by itself';
    case 'processing':
      return `Attempt ${count + 1} is running`;
    case 'canceled':
      return 'The endpoint was disabled or deleted';
    case 'pending':
      return (
        <>
          Attempt {count + 1} is due{' '}
          {nextAttemptAt && <Time value={nextAttemptAt} />}
        </>
      );
  }
}

function Answer({
  attempt,
  showAdvice,
}: {
  attempt: Attempt;
  showAdvice: boolean;
}) {
  const { attemptNumber, durationMs, responseStatus, responseBody } = attempt;
  const isFailure = !isAccepted(attempt);
  return (
    <section className="min-w-0">
      <h3 className="text-section font-semibold">
        Answer to attempt {attemptNumber}
      </h3>
      <p className={`mt-1 ${isFailure ? 'font-medium text-red' : 'text-soft'}`}>
        {longResult(attempt)}
        {durationMs !== null && `, after ${duration(durationMs)}`}
      </p>
      {isFailure && showAdvice && <p className="mt-1">{advice(attempt)}</p>}
      {responseStatus !== null && (
        <div className="mt-3">
          {responseBody ? (
            <Code>{responseBody}</Code>
          ) : (
            <p className="text-soft">The answer had no text.</p>
          )}
        </div>
      )}
    </section>
  );
}

function Request({ eventId, url }: { eventId: string; url: string }) {
  const query = useEvent(eventId);
  if (!query.data) return <Fetching query={query} />;
  const { event, data } = query.data;
  const { id, eventType, createdAt } = event;
  // Joined as text like in the worker: parsing would change large numbers.
  const envelope = JSON.stringify({ id, eventType, createdAt });
  const body = formatJson(`${envelope.slice(0, -1)},"data":${data}}`);
  return (
    <section className="min-w-0">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-section font-semibold">What HookFlow sends</h3>
          <p className="mt-1 truncate text-soft" title={url}>
            POST {shortUrl(url)}
          </p>
        </div>
        <CopyButton text={body} />
      </div>
      <div className="mt-3">
        <Code>{body}</Code>
      </div>
    </section>
  );
}
