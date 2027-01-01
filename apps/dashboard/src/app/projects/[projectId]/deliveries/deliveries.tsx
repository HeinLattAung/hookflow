'use client';

import { useParams } from 'next/navigation';
import { type ReactNode, useMemo } from 'react';
import { Route, StatusWord, statusText } from '@/components/delivery-status';
import { Checkbox } from '@/components/forms';
import { Segments } from '@/components/segments';
import { Select } from '@/components/select';
import { ReplayFailures } from '@/components/replay-failures';
import { Inset, List, ListBody, ListHeader, Split } from '@/components/split';
import { Fetching } from '@/components/states';
import { Empty, LoadMore } from '@/components/ui';
import { UrlInRow } from '@/components/url';
import { shortUrl } from '@/lib/format';
import type { Delivery, DeliveryStatus } from '@/lib/types';
import { useFilters } from '@/lib/use-filters';
import { usePages } from '@/lib/use-pages';
import { useEndpoints, useProject } from '@/lib/use-project';

const QUICK: DeliveryStatus[] = ['dead', 'pending', 'succeeded'];

export function Deliveries({ children }: { children: ReactNode }) {
  const { deliveryId } = useParams<{ deliveryId?: string }>();
  const { projectId, path } = useProject();
  const endpoints = useEndpoints();
  const { filters, change, set, isFiltered, query } = useFilters(
    'status',
    'endpointId',
    'latest',
  );
  const { query: deliveries, rows } = usePages<Delivery>(
    [projectId, 'deliveries'],
    `${path}/deliveries`,
    filters,
  );
  const base = `/projects/${projectId}/deliveries`;
  const status = filters.status as DeliveryStatus | '';
  const rare = status && !QUICK.includes(status) ? [status] : [];
  const { urlOf } = endpoints;
  const items = useMemo(
    () =>
      (rows ?? []).map((delivery) => ({
        id: delivery.id,
        createdAt: delivery.createdAt,
        href: `${base}/${delivery.id}${query}`,
        title: delivery.eventType,
        note: <UrlInRow url={urlOf(delivery.endpointId)} />,
        mark: <Route {...delivery} />,
        word: <StatusWord status={delivery.status} />,
      })),
    [rows, base, query, urlOf],
  );
  const list = (
    <>
      <ListHeader title="Deliveries">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-3">
          <div className="-ml-0.5 max-w-full overflow-x-auto p-0.5">
            <Segments
              label="Status"
              value={status}
              onChange={(value) =>
                // A failure that was sent again needs nobody's attention.
                change({
                  status: value,
                  latest: value === 'dead' ? 'true' : '',
                })
              }
              options={[
                ['', 'All'],
                ...[...QUICK, ...rare].map((status): [string, string] => [
                  status,
                  statusText(status),
                ]),
              ]}
            />
          </div>
          {(endpoints.data?.length ?? 0) > 1 && (
            <Select
              label="Endpoint"
              hideLabel
              value={filters.endpointId}
              onChange={(value) => set('endpointId', value)}
              options={[
                ['', 'All endpoints'],
                ...(endpoints.data ?? []).map(
                  ({ id, url }): [string, string] => [id, shortUrl(url)],
                ),
              ]}
            />
          )}
        </div>
      </ListHeader>
      <ListBody>
        {status === 'dead' && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-3 sm:px-6 lg:pl-9">
            <Checkbox
              checked={filters.latest === 'true'}
              onChange={(event) =>
                set('latest', event.target.checked ? 'true' : '')
              }
            >
              Hide sent again
            </Checkbox>
            {!!rows?.length && (
              <ReplayFailures endpointId={filters.endpointId} />
            )}
          </div>
        )}
        {(deliveries.isLoading || deliveries.error) && (
          <Inset>
            <div className="px-3 py-4">
              <Fetching query={deliveries} />
            </div>
          </Inset>
        )}
        {rows?.length === 0 && (
          <Inset>
            <NoDeliveries status={status} isFiltered={isFiltered} />
          </Inset>
        )}
        {/* Other filters make another list, not new rows in this one. */}
        <List
          key={query}
          label="Deliveries"
          openId={deliveryId}
          items={items}
        />
        <Inset>
          <LoadMore query={deliveries} />
        </Inset>
      </ListBody>
    </>
  );
  return (
    <Split
      title="Deliveries"
      openId={deliveryId}
      back={{ href: base + query, text: 'All deliveries' }}
      list={list}
    >
      {children}
    </Split>
  );
}

function NoDeliveries({
  status,
  isFiltered,
}: {
  status: string;
  isFiltered: boolean;
}) {
  if (status === 'dead') {
    return (
      <Empty title="Nothing failed">
        Deliveries that HookFlow gave up on appear here.
      </Empty>
    );
  }
  return isFiltered ? (
    <Empty title="No deliveries match">Change the filters to see more.</Empty>
  ) : (
    <Empty title="No deliveries yet">
      Each event creates one delivery for every endpoint that wants it.
    </Empty>
  );
}
