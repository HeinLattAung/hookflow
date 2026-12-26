'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { DeliveryChart } from '@/components/delivery-chart';
import { Cell, Row, RowLink, Table } from '@/components/table';
import { Heading, Notice, Panel, Select } from '@/components/ui';
import { api, API_URL } from '@/lib/api';
import { duration, percent } from '@/lib/format';
import type { Analytics, Delivery, EventSummary, Page } from '@/lib/types';
import { useFilters } from '@/lib/use-filters';
import { useEndpoints, useProject } from '@/lib/use-project';

const count = (value: number) => value.toLocaleString('en');

export function Overview() {
  const { projectId, path } = useProject();
  const base = `/projects/${projectId}`;
  const { filters, set } = useFilters('range');
  const range = filters.range || '24h';
  const endpoints = useEndpoints();
  const analytics = useQuery({
    queryKey: [projectId, 'analytics', range],
    queryFn: () => {
      const utcOffset = -new Date().getTimezoneOffset();
      return api<Analytics>(
        `${path}/analytics?range=${range}&utcOffset=${utcOffset}`,
      );
    },
    refetchInterval: 10_000,
    placeholderData: keepPreviousData,
  });
  const failures = useQuery({
    queryKey: [projectId, 'deliveries', 'open-failures'],
    queryFn: () =>
      api<Page<Delivery>>(`${path}/deliveries?status=dead&latest=true&limit=1`),
    refetchInterval: 10_000,
  });

  const newest = useQuery({
    queryKey: [projectId, 'events', 'newest'],
    queryFn: () => api<Page<EventSummary>>(`${path}/events?limit=1`),
    // Only until the first event ever has arrived.
    refetchInterval: ({ state }) => (state.data?.data.length ? false : 3000),
  });

  const data = analytics.data;
  if (newest.data?.data.length === 0) {
    return <GettingStarted base={base} />;
  }
  return (
    <>
      <Heading title="Overview">
        <Select
          label="Period"
          value={range}
          onChange={(value) => set('range', value)}
          options={[
            ['24h', 'Last 24 hours'],
            ['7d', 'Last 7 days'],
            ['30d', 'Last 30 days'],
          ]}
        />
      </Heading>
      <Notice error={analytics.error ?? endpoints.error} />
      {data && newest.data && (
        <div className="space-y-5">
          {!!failures.data?.data.length && (
            <p className="rounded-md bg-red-soft px-4 py-3 text-red-ink">
              Some deliveries failed for good and were not replayed.{' '}
              <Link
                href={`${base}/deliveries?status=dead&latest=true`}
                className="font-medium underline"
              >
                See the failures
              </Link>
            </p>
          )}
          <Panel>
            <dl className="flex flex-wrap items-end gap-x-12 gap-y-4 px-5 py-4">
              <Figure name="Delivered" large>
                {percent(data.successRate)}
              </Figure>
              <Figure name="Events">{count(data.events)}</Figure>
              <Figure name="Waiting">
                {count(data.deliveries.unfinished)}
              </Figure>
              <Figure name="Failed">{count(data.deliveries.dead)}</Figure>
              <Figure name="Typical response">
                {data.responseMs ? duration(data.responseMs.p50) : '–'}
              </Figure>
              <Figure name="Slowest 5% take over">
                {data.responseMs ? duration(data.responseMs.p95) : '–'}
              </Figure>
            </dl>
          </Panel>
          <section className="rounded-lg border border-line bg-surface">
            <DeliveryChart analytics={data} />
          </section>
          {data.endpoints.length > 0 && (
            <Panel>
              <h2 className="px-4 pt-4 font-semibold">Endpoints</h2>
              <Table
                columns={['URL', 'Delivered', 'Failed', 'Typical response']}
              >
                {data.endpoints.map((endpoint) => (
                  <Row key={endpoint.endpointId}>
                    <Cell className="max-w-md truncate">
                      <RowLink
                        href={`${base}/deliveries?endpointId=${endpoint.endpointId}`}
                      >
                        {endpoints.urlOf(endpoint.endpointId)}
                      </RowLink>
                    </Cell>
                    <Cell className="tabular-nums">
                      {percent(endpoint.successRate)}
                    </Cell>
                    <Cell className="tabular-nums">
                      {count(endpoint.deliveries.dead)}
                    </Cell>
                    <Cell className="whitespace-nowrap tabular-nums">
                      {endpoint.responseMs
                        ? duration(endpoint.responseMs.p50)
                        : '–'}
                    </Cell>
                  </Row>
                ))}
              </Table>
            </Panel>
          )}
        </div>
      )}
    </>
  );
}

const Figure = ({
  name,
  large,
  children,
}: {
  name: string;
  large?: boolean;
  children: string;
}) => (
  <div className="flex flex-col-reverse">
    <dt className="text-sm text-muted">{name}</dt>
    <dd
      className={`font-semibold tracking-tight ${large ? 'text-5xl' : 'text-2xl'}`}
    >
      {children}
    </dd>
  </div>
);

function GettingStarted({ base }: { base: string }) {
  const link = 'text-blue-ink underline';
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight">
        Send your first webhook
      </h1>
      <ol className="mt-5 list-decimal space-y-5 pl-5 marker:font-semibold">
        <li>
          <Link href={`${base}/endpoints`} className={link}>
            Add an endpoint
          </Link>
          , the URL that should receive your webhooks.
        </li>
        <li>
          <Link href={`${base}/api-keys`} className={link}>
            Create an API key
          </Link>{' '}
          for your server.
        </li>
        <li>
          Send an event:
          <pre className="mt-2 overflow-x-auto rounded-lg border border-line bg-surface p-4 text-sm">
            {`curl ${API_URL}/v1/events \\
  -H "Authorization: Bearer $HOOKFLOW_API_KEY" \\
  -H "Idempotency-Key: order-1" \\
  -H "Content-Type: application/json" \\
  -d '{"eventType":"order.created","data":{"orderId":"1"}}'`}
          </pre>
        </li>
      </ol>
    </div>
  );
}
