'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { DeliveryRoute } from '@/components/delivery-route';
import { Status, statusText } from '@/components/delivery-status';
import { Shop } from '@/components/drawings';
import { DetailsTop } from '@/components/split';
import { Missing } from '@/components/missing';
import { Fetching, isMissing } from '@/components/states';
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
import {
  advice,
  headlineOf,
  isAccepted,
  longResult,
  tookIt,
} from '@/lib/attempts';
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

/** Sent again from this page, so its shop is still closed when it opens. */
let sentAgain: string | undefined;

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
  const before = sends.data?.data.find(
    (send) => send.id !== id && send.createdAt < delivery.createdAt,
  );
  const wasShut = before?.status === 'dead' || sentAgain === id;
  const newer = newest && newest.id !== id ? newest : undefined;

  const replay = useMutation({
    mutationFn: () =>
      api<{ deliveryId: string }>(`${path}/deliveries/${id}/replay`, {
        method: 'POST',
      }),
    onSuccess: (created) => {
      sentAgain = needsHelp ? created.deliveryId : undefined;
      void queries.invalidateQueries({ queryKey: [projectId, 'deliveries'] });
      void queries.invalidateQueries({ queryKey: [projectId, 'analytics'] });
      router.push(`${base}/deliveries/${created.deliveryId}${filters}`);
    },
  });

  const picked =
    attempts.find(({ attemptNumber }) => attemptNumber === pickedNumber) ??
    attempts.at(-1);
  const needsHelp = status === 'dead' && !newer;
  const shop = endpoints.shopOf(endpointId);
  const last = attempts.at(-1);
  const isFailing = status !== 'succeeded' && last && !isAccepted(last);
  return (
    <div className="appears">
      {/* Reads out what changes while the page is open, without the clock. */}
      <p role="status" className="sr-only">
        {delivery.eventType} {VERBS[status]} {shortUrl(url)}
      </p>
      <DetailsTop
        drawing={
          shop ? (
            <Door
              {...shop}
              isOpen={tookIt(status, attempts.length, wasShut)}
              startsShut={sentAgain === id}
            />
          ) : (
            endpoints.isPending && <div className="size-44" />
          )
        }
      >
        <h2 className="headline text-detail [overflow-wrap:anywhere]">
          {headlineOf(delivery, shop?.sign ?? 'The endpoint', wasShut)}
        </h2>
        <p className="mt-3 line-clamp-4 text-lead [overflow-wrap:anywhere]">
          <span className="font-semibold">
            <EventTypes text={delivery.eventType} />
          </span>{' '}
          to <UrlInTitle url={url} />
        </p>
        <p className="mt-3 flex flex-wrap gap-x-3">
          <span className="font-semibold">
            <Status status={status} />
          </span>
          <span>
            {isFailing && `${longResult(last)}. `}
            <span className="text-soft">
              <Explanation delivery={delivery} />
            </span>
          </span>
        </p>
        {isFailing && <p className="mt-1 max-w-prose">{advice(last)}</p>}
        {newer && (
          <p className="mt-3">
            It was sent again <Time value={newer.createdAt} />:{' '}
            {statusText(newer.status).toLowerCase()}.{' '}
            <Link
              href={`${base}/deliveries/${newer.id}${filters}`}
              className="tap font-semibold underline"
            >
              See the newest delivery
            </Link>
          </p>
        )}
        {finishedAt && can('developer') && (
          <Button
            kind={needsHelp ? 'primary' : 'secondary'}
            busy={replay.isPending}
            onClick={() => replay.mutate()}
            className="mt-5 @max-[30rem]:w-full"
          >
            Send again
          </Button>
        )}
        {replay.error && (
          <div className="mt-4">
            <Notice error={replay.error} />
          </div>
        )}
      </DetailsTop>
      <div className="mb-8">
        <DeliveryRoute
          delivery={delivery}
          picked={picked?.attemptNumber}
          onPick={setPicked}
        />
      </div>
      <div className="grid gap-x-9 gap-y-8 border-t border-line pt-6 @min-[42rem]:grid-cols-2">
        {picked && <Answer attempt={picked} />}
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

/** The shop, whose shutter goes up when sending again has worked. */
function Door({
  isOpen,
  startsShut,
  ...shop
}: {
  sign: string;
  number: number;
  isOpen: boolean;
  startsShut: boolean;
}) {
  const [isUp, setIsUp] = useState(isOpen && !startsShut);
  useEffect(() => {
    // Once the page is there, or nobody would see it move.
    const timer = setTimeout(() => setIsUp(isOpen), 200);
    return () => clearTimeout(timer);
  }, [isOpen]);
  return <Shop {...shop} isOpen={isUp} className="h-44" />;
}

function Explanation({ delivery }: { delivery: DeliveryDetail }) {
  const { status, attempts, nextAttemptAt } = delivery;
  const count = attempts.length;
  const took = duration(
    Date.parse(attempts.at(-1)?.startedAt ?? '') -
      Date.parse(attempts[0]?.startedAt ?? ''),
  ).replaceAll(' ', '\u00a0');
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

function Answer({ attempt }: { attempt: Attempt }) {
  const { attemptNumber, durationMs, responseStatus, responseBody } = attempt;
  const isFailure = !isAccepted(attempt);
  return (
    <section className="min-w-0">
      <h3 className="headline text-section">
        Answer to attempt {attemptNumber}
      </h3>
      <p
        className={`mt-1 ${isFailure ? 'font-semibold text-bad' : 'text-soft'}`}
      >
        {longResult(attempt)}
        {durationMs !== null && `, after ${duration(durationMs)}`}
      </p>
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
          <h3 className="headline text-section">What HookFlow sends</h3>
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
