'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Route, Status } from '@/components/delivery-status';
import { Shop } from '@/components/drawings';
import { Missing } from '@/components/missing';
import { Fetching, isMissing } from '@/components/states';
import { Code, CopyButton } from '@/components/ui';
import { EventTypes, UrlInRow, WithUrl } from '@/components/url';
import { tookIt } from '@/lib/attempts';
import { fullTime, shortUrl } from '@/lib/format';
import { formatJson } from '@/lib/json';
import type { EventDetail } from '@/lib/types';
import { useEvent } from '@/lib/use-event';
import { useEndpoints, useProject } from '@/lib/use-project';

export function Event() {
  const { eventId } = useParams<{ eventId: string }>();
  const { projectId } = useProject();
  const query = useEvent(eventId);
  if (!query.data) {
    return isMissing(query.error) ? (
      <Missing
        inside
        title="This event does not exist"
        href={`/projects/${projectId}/events`}
        link="See all events"
      >
        It may belong to another project.
      </Missing>
    ) : (
      <Fetching query={query} />
    );
  }
  const { event, data } = query.data;
  const payload = formatJson(data);
  return (
    <div key={event.id} className="appears">
      <header className="staged pb-6">
        <h2 className="headline text-detail break-words">
          <EventTypes text={event.eventType} />
        </h2>
        <p className="mt-2 text-soft">
          Received {fullTime(event.createdAt)}
          {/* On its own line, so that it can be read and selected in one piece. */}
          <span className="block break-all">ID {event.id}</span>
        </p>
        <h3 className="mt-8 mb-4 headline text-section">Where it went</h3>
        {event.deliveries.length === 0 ? (
          <p className="max-w-prose text-soft">
            No endpoint wanted it: none that was enabled had subscribed to{' '}
            {event.eventType} when it arrived.
          </p>
        ) : (
          <Street deliveries={event.deliveries} />
        )}
      </header>
      <div className="mt-10 mb-3 flex items-center justify-between gap-4">
        <h3 className="headline text-section">Data</h3>
        <CopyButton text={payload} />
      </div>
      <Code>{payload}</Code>
    </div>
  );
}

const MAX_SHOPS = 4;

/** One shop for each endpoint, or rows if there are many. */
function Street({ deliveries }: Pick<EventDetail, 'deliveries'>) {
  const { projectId } = useProject();
  const { data, urlOf, shopOf } = useEndpoints();
  const base = `/projects/${projectId}/deliveries`;
  const doors = deliveries.map((delivery) => ({
    delivery,
    url: urlOf(delivery.endpointId),
    shop: {
      // A deleted one is not in the list any more.
      ...(shopOf(delivery.endpointId) ?? {
        sign: data ? 'Deleted' : '',
        number: 0,
      }),
      isOpen: tookIt(delivery.status, delivery.attemptCount),
    },
  }));
  if (deliveries.length <= MAX_SHOPS) {
    return (
      <ul className="grid max-w-3xl grid-cols-[repeat(auto-fill,minmax(min(10rem,50%),1fr))] gap-y-6">
        {doors.map(({ delivery, url, shop }) => (
          <li key={delivery.id}>
            <Link
              href={`${base}/${delivery.id}`}
              className="group block h-full"
            >
              <span className="roadside block pr-4">
                <Shop {...shop} className="w-full max-w-44" />
              </span>
              <span className="mt-3 block space-y-1 pr-4">
                <span
                  title={url}
                  className="line-clamp-3 text-small break-words underline"
                >
                  <WithUrl text={shortUrl(url)} />
                </span>
                <span className="block font-semibold">
                  <Status status={delivery.status} />
                </span>
                <span className="block">
                  <Route {...delivery} />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="divide-y divide-edge/30 border-y border-edge/30">
      {doors.map(({ delivery, url, shop }) => (
        <li key={delivery.id}>
          <Link
            href={`${base}/${delivery.id}`}
            className="grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 py-2 focus-visible:-outline-offset-2 @min-[35rem]:grid-cols-[auto_minmax(0,1fr)_7rem_auto]"
          >
            <Shop {...shop} sign="" className="h-10 @max-[35rem]:row-span-2" />
            <span className="min-w-0 font-semibold hover:underline @max-[35rem]:col-span-2">
              <UrlInRow url={url} />
            </span>
            <Status status={delivery.status} />
            <Route {...delivery} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
