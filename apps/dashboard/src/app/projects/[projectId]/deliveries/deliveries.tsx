'use client';

import {
  AttemptTrack,
  StatusBadge,
  statusText,
} from '@/components/delivery-status';
import { ReplayFailures } from '@/components/replay-failures';
import { Cell, Row, RowLink, Table } from '@/components/table';
import {
  Empty,
  Heading,
  LoadMore,
  Notice,
  Panel,
  Select,
  Time,
} from '@/components/ui';
import type { Delivery, DeliveryStatus } from '@/lib/types';
import { useFilters } from '@/lib/use-filters';
import { usePages } from '@/lib/use-pages';
import { useEndpoints, useProject } from '@/lib/use-project';

const STATUSES: DeliveryStatus[] = [
  'succeeded',
  'pending',
  'processing',
  'dead',
  'canceled',
];

export function Deliveries() {
  const { projectId, path } = useProject();
  const endpoints = useEndpoints();
  const { filters, set, isFiltered } = useFilters(
    'status',
    'endpointId',
    'latest',
  );
  const deliveries = usePages<Delivery>(
    [projectId, 'deliveries'],
    `${path}/deliveries`,
    filters,
  );
  return (
    <>
      <Heading title="Deliveries">
        <Select
          label="Status"
          value={filters.status}
          onChange={(value) => set('status', value)}
          options={[
            ['', 'Any status'],
            ...STATUSES.map((status): [string, string] => [
              status,
              statusText(status),
            ]),
          ]}
        />
        <Select
          label="Endpoint"
          value={filters.endpointId}
          onChange={(value) => set('endpointId', value)}
          options={[
            ['', 'All endpoints'],
            ...(endpoints.data ?? []).map(({ id, url }): [string, string] => [
              id,
              url,
            ]),
          ]}
        />
        <label className="flex items-center gap-1.5 text-sm">
          <input
            type="checkbox"
            checked={filters.latest === 'true'}
            onChange={(event) =>
              set('latest', event.target.checked ? 'true' : '')
            }
          />
          Hide replayed
        </label>
        <ReplayFailures endpointId={filters.endpointId} />
      </Heading>
      <Notice error={deliveries.error} />
      {deliveries.rows && (
        <Panel>
          {deliveries.rows.length === 0 ? (
            <Empty
              title={isFiltered ? 'No deliveries match' : 'No deliveries yet'}
            >
              {isFiltered
                ? 'Change the filters to see more.'
                : 'Each event creates one delivery for every endpoint that wants it.'}
            </Empty>
          ) : (
            <Table
              columns={['Event', 'Status', 'Attempts', 'Endpoint', 'Created']}
            >
              {deliveries.rows.map((delivery) => (
                <Row key={delivery.id}>
                  <Cell>
                    <RowLink
                      href={`/projects/${projectId}/deliveries/${delivery.id}`}
                    >
                      {delivery.eventType}
                    </RowLink>
                  </Cell>
                  <Cell>
                    <StatusBadge status={delivery.status} />
                  </Cell>
                  <Cell>
                    <AttemptTrack {...delivery} />
                  </Cell>
                  <Cell className="max-w-72 truncate text-muted">
                    {endpoints.urlOf(delivery.endpointId)}
                  </Cell>
                  <Cell className="text-muted">
                    <Time value={delivery.createdAt} />
                  </Cell>
                </Row>
              ))}
            </Table>
          )}
          <LoadMore query={deliveries} />
        </Panel>
      )}
    </>
  );
}
