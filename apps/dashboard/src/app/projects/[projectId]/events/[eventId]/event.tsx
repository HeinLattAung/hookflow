'use client';

import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { AttemptTrack, StatusBadge } from '@/components/delivery-status';
import { Cell, Row, RowLink, Table } from '@/components/table';
import { CopyButton, Empty, Heading, Notice, Panel } from '@/components/ui';
import { apiText } from '@/lib/api';
import { fullTime } from '@/lib/format';
import { formatJson, splitEvent } from '@/lib/json';
import type { EventDetail } from '@/lib/types';
import { useEndpoints, useProject } from '@/lib/use-project';

export function Event() {
  const { eventId } = useParams<{ eventId: string }>();
  const { projectId, path } = useProject();
  const { urlOf } = useEndpoints();
  const query = useQuery({
    queryKey: [projectId, 'event', eventId],
    queryFn: async () =>
      splitEvent<EventDetail>(await apiText(`${path}/events/${eventId}`)),
    refetchInterval: ({ state }) =>
      state.data?.event.deliveries.some(({ finishedAt }) => !finishedAt)
        ? 2000
        : false,
  });
  if (!query.data) return <Notice error={query.error} />;
  const { event, data } = query.data;
  const payload = formatJson(data);
  return (
    <>
      <Heading title={event.eventType} />
      <p className="mb-6 text-muted">
        Received {fullTime(event.createdAt)}, ID{' '}
        <span className="break-all">{event.id}</span>
      </p>
      <h2 className="mb-2 font-semibold">Deliveries</h2>
      <Panel>
        {event.deliveries.length === 0 ? (
          <Empty title="No endpoint wanted it">
            No enabled endpoint was subscribed to {event.eventType} when it
            arrived.
          </Empty>
        ) : (
          <Table columns={['Endpoint', 'Status', 'Attempts']}>
            {event.deliveries.map((delivery) => (
              <Row key={delivery.id}>
                <Cell className="max-w-md truncate">
                  <RowLink
                    href={`/projects/${projectId}/deliveries/${delivery.id}`}
                  >
                    {urlOf(delivery.endpointId)}
                  </RowLink>
                </Cell>
                <Cell>
                  <StatusBadge status={delivery.status} />
                </Cell>
                <Cell>
                  <AttemptTrack {...delivery} />
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Panel>
      <div className="mt-6 mb-2 flex items-center justify-between">
        <h2 className="font-semibold">Data</h2>
        <CopyButton text={payload} />
      </div>
      <Panel>
        <pre className="max-h-[36rem] overflow-auto p-4 text-sm">{payload}</pre>
      </Panel>
    </>
  );
}
