'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { FirstSteps } from '@/components/first-steps';
import { ReplayFailures } from '@/components/replay-failures';
import { Fetching } from '@/components/states';
import { Cell, Row, RowLink, Table } from '@/components/table';
import { Timetable } from '@/components/timetable';
import { ButtonLink, Panel } from '@/components/ui';
import { api } from '@/lib/api';
import { duration, percent, shortUrl } from '@/lib/format';
import { summarize } from '@/lib/timetable';
import type { EventSummary, Page } from '@/lib/types';
import { useAnalytics } from '@/lib/use-analytics';
import { useEndpoints, useProject } from '@/lib/use-project';

export function Overview() {
  const { projectId, path } = useProject();
  const newest = useQuery({
    queryKey: [projectId, 'events', 'newest'],
    queryFn: () => api<Page<EventSummary>>(`${path}/events?limit=10`),
    refetchInterval: 3000,
  });
  // Someone who sees the first event arrive here also sees what became of it.
  const [isNew, setIsNew] = useState(false);
  const events = newest.data?.data ?? [];
  const event =
    events.find(({ deliveries }) =>
      deliveries.some(({ status }) => status === 'succeeded'),
    ) ?? events[0];
  if (newest.data && !event && !isNew) setIsNew(true);
  if (isNew) {
    return <FirstSteps event={event} onFinish={() => setIsNew(false)} />;
  }
  return newest.data ? <Figures /> : <Fetching query={newest} />;
}

function Figures() {
  const { projectId } = useProject();
  const base = `/projects/${projectId}/deliveries`;
  const endpoints = useEndpoints();
  const { analytics, period, picker } = useAnalytics();

  const problem = [analytics, endpoints].find(({ error }) => error);
  const { data } = analytics;
  if (!data || !endpoints.data) {
    return <Fetching query={problem ?? analytics} />;
  }
  const summary = summarize(data, period, (id) =>
    shortUrl(endpoints.urlOf(id)),
  );
  const { failures, failuresText, endpointId } = summary;

  const resultsOf = (id: string) =>
    data.endpoints.find(({ endpointId }) => endpointId === id);
  const failedAt = (id: string) => resultsOf(id)?.deliveries.dead ?? 0;
  // Failures first, then by name. The table has the same order.
  const lanes = [
    ...data.endpoints.map(({ endpointId }) => endpointId),
    ...endpoints.data
      .filter(({ id, enabled }) => enabled && !resultsOf(id))
      .map(({ id }) => id),
  ]
    .map((id) => ({ id, url: endpoints.urlOf(id) }))
    .sort(
      (a, b) => failedAt(b.id) - failedAt(a.id) || a.url.localeCompare(b.url),
    );
  const results = lanes.flatMap(({ id }) => resultsOf(id) ?? []);
  return (
    <>
      {problem && <Fetching query={problem} />}
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 flex-[1_1_20rem]">
          <div role="status">
            <h1 className="line-clamp-3 text-title-phone font-semibold [overflow-wrap:anywhere] sm:text-title">
              {summary.title}
            </h1>
          </div>
          <p className="mt-2 text-soft">{summary.text}</p>
        </div>
        {failures > 0 && (
          <div className="flex flex-wrap gap-2">
            <ReplayFailures
              endpointId={endpointId}
              text={`Send ${failuresText} again`}
            />
            <ButtonLink
              kind="primary"
              href={`${base}?status=dead&latest=true${endpointId ? `&endpointId=${endpointId}` : ''}`}
            >
              See the failures
            </ButtonLink>
          </div>
        )}
      </div>
      <div className="mt-10 space-y-10">
        <Timetable
          analytics={data}
          endpoints={lanes}
          hrefOf={({ endpointId, deliveryId }) =>
            `${base}${deliveryId ? `/${deliveryId}` : ''}?endpointId=${endpointId}`
          }
        >
          {picker}
        </Timetable>
        {results.length > 0 && (
          <Panel>
            <h2 className="px-3 pb-2 text-section font-semibold">Endpoints</h2>
            <Table
              columns={[
                'URL',
                { name: 'Delivered', number: true },
                { name: 'Failed', number: true },
                { name: 'Typical response', number: true },
                { name: 'Slowest 5% over', number: true },
              ]}
            >
              {results.map(
                ({ endpointId, successRate, deliveries, responseMs }) => (
                  <Row key={endpointId}>
                    <Cell className="max-w-80 min-w-40 truncate">
                      <RowLink
                        href={`/projects/${projectId}/endpoints/${endpointId}`}
                      >
                        {shortUrl(endpoints.urlOf(endpointId))}
                      </RowLink>
                    </Cell>
                    <Cell number>{percent(successRate)}</Cell>
                    <Cell
                      number
                      className={deliveries.dead > 0 ? 'text-red' : ''}
                    >
                      {deliveries.dead.toLocaleString('en')}
                    </Cell>
                    <Cell number>
                      {responseMs ? duration(responseMs.p50) : '–'}
                    </Cell>
                    <Cell number>
                      {responseMs ? duration(responseMs.p95) : '–'}
                    </Cell>
                  </Row>
                ),
              )}
            </Table>
          </Panel>
        )}
      </div>
    </>
  );
}
