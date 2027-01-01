'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Route, Status } from '@/components/delivery-status';
import { Fetching, isMissing, Missing } from '@/components/states';
import { Code, CopyButton } from '@/components/ui';
import { EventTypes, UrlInRow } from '@/components/url';
import { fullTime } from '@/lib/format';
import { formatJson } from '@/lib/json';
import { useEvent } from '@/lib/use-event';
import { useEndpoints, useProject } from '@/lib/use-project';

export function Event() {
  const { eventId } = useParams<{ eventId: string }>();
  const { projectId } = useProject();
  const { urlOf } = useEndpoints();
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
      <h2 className="text-title-phone font-semibold break-words @min-[35rem]:text-title">
        <EventTypes text={event.eventType} />
      </h2>
      <p className="mt-2 text-soft">
        Received {fullTime(event.createdAt)}
        {/* On its own line, so that it can be read and selected in one piece. */}
        <span className="block break-all">ID {event.id}</span>
      </p>
      <h3 className="mt-10 mb-3 text-section font-semibold">Where it went</h3>
      {event.deliveries.length === 0 ? (
        <p className="max-w-prose text-soft">
          No endpoint wanted it: none that was enabled had subscribed to{' '}
          {event.eventType} when it arrived.
        </p>
      ) : (
        <ul className="-mx-3 divide-y divide-line border-y border-line">
          {event.deliveries.map((delivery) => (
            <li key={delivery.id}>
              <Link
                href={`/projects/${projectId}/deliveries/${delivery.id}`}
                className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 px-3 py-2.5 hover:bg-tint focus-visible:-outline-offset-2 @min-[35rem]:grid-cols-[minmax(0,1fr)_7rem_auto]"
              >
                <span className="col-span-full min-w-0 font-medium @min-[35rem]:col-auto">
                  <UrlInRow url={urlOf(delivery.endpointId)} />
                </span>
                <Status status={delivery.status} />
                <Route {...delivery} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-10 mb-3 flex items-center justify-between gap-4">
        <h3 className="text-section font-semibold">Data</h3>
        <CopyButton text={payload} />
      </div>
      <Code>{payload}</Code>
    </div>
  );
}
