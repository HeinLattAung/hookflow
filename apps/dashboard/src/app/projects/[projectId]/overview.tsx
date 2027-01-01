'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pigeon, Shop } from '@/components/drawings';
import { EventResult } from '@/components/event-result';
import { FirstSteps } from '@/components/first-steps';
import { PageTop } from '@/components/page-top';
import { Reason } from '@/components/reason';
import { ReplayFailures } from '@/components/replay-failures';
import { Fetching } from '@/components/states';
import { Cell, Row, RowLink, Table } from '@/components/table';
import { Timetable } from '@/components/timetable';
import { ButtonLink, Panel } from '@/components/ui';
import { UrlInRow } from '@/components/url';
import { api } from '@/lib/api';
import { clockTime, dayName, duration, percent } from '@/lib/format';
import { type Door, doorOf, summarize, titleOf } from '@/lib/timetable';
import type { Endpoint, EventSummary, Page } from '@/lib/types';
import { useAnalytics, useLastHour } from '@/lib/use-analytics';
import { useEndpoints, useProject } from '@/lib/use-project';

const REFRESH_MS = 5000;

export function Overview() {
  const { projectId, path } = useProject();
  // Someone who sees the first event arrive here also sees what became of it.
  const [isNew, setIsNew] = useState(false);
  const newest = useQuery({
    queryKey: [projectId, 'events', 'newest'],
    queryFn: () => api<Page<EventSummary>>(`${path}/events?limit=10`),
    refetchInterval: isNew ? 3000 : REFRESH_MS,
  });
  // Asked for at once: waiting for the answer above would show them later.
  const figures = {
    endpoints: useEndpoints(),
    hour: useLastHour(),
    ...useAnalytics('1h'),
  };
  const events = newest.data?.data ?? [];
  const event =
    events.find(({ deliveries }) =>
      deliveries.some(({ status }) => status === 'succeeded'),
    ) ?? events[0];
  if (newest.data && !event && !isNew) setIsNew(true);
  if (isNew) {
    return <FirstSteps event={event} onFinish={() => setIsNew(false)} />;
  }
  return newest.data ? (
    <Figures {...figures} events={events.slice(0, 5)} />
  ) : (
    <Fetching query={newest} />
  );
}

function Figures({
  endpoints,
  hour,
  analytics,
  period,
  picker,
  events,
}: {
  endpoints: ReturnType<typeof useEndpoints>;
  hour: ReturnType<typeof useLastHour>;
  events: EventSummary[];
} & ReturnType<typeof useAnalytics>) {
  const { projectId } = useProject();
  const base = `/projects/${projectId}`;
  const problem = [analytics, hour, endpoints].find(({ error }) => error);
  const { data } = analytics;
  if (!data || !hour.data || !endpoints.data) {
    return <Fetching query={problem ?? analytics} />;
  }
  const now = hour.data;
  const summary = summarize(data, period);
  const { failures, failuresText, endpointId } = summary;
  const signOf = (id: string) => endpoints.shopOf(id)?.sign ?? 'An endpoint';
  // A disabled one is closed on purpose, and needs nobody.
  const closed = endpoints.data.filter(
    ({ id, enabled }) => enabled && doorOf(now, id).isClosed,
  );
  // Who needs help is drawn: those that are closed, or the one that missed some.
  const drawn =
    closed.length > 0
      ? closed.map(({ id }) => id)
      : endpointId
        ? [endpointId]
        : [];

  /** A deleted one needs nobody, but the chart still shows what it did. */
  const doorNow = (endpoint: Endpoint | undefined): Door => {
    if (!endpoint) return { isClosed: false };
    return endpoint.enabled
      ? doorOf(now, endpoint.id)
      : { isClosed: true, isDisabled: true };
  };
  const resultsOf = (id: string) =>
    data.endpoints.find(({ endpointId }) => endpointId === id);
  const failedAt = (id: string) => resultsOf(id)?.deliveries.dead ?? 0;
  // Those that need help first, then by name. The table has the same order.
  const lanes = [
    ...data.endpoints.map(({ endpointId }) => endpointId),
    ...endpoints.data
      .filter(({ id, enabled }) => enabled && !resultsOf(id))
      .map(({ id }) => id),
  ]
    .map((id) => ({
      id,
      url: endpoints.urlOf(id),
      shop: endpoints.shopOf(id),
      door: doorNow(endpoints.data.find((one) => one.id === id)),
    }))
    .sort(
      (a, b) =>
        Number(b.door.isClosed) - Number(a.door.isClosed) ||
        failedAt(b.id) - failedAt(a.id) ||
        a.url.localeCompare(b.url),
    );
  const results = lanes.flatMap(({ id }) => resultsOf(id) ?? []);
  return (
    <>
      {problem && <Fetching query={problem} />}
      <PageTop
        size="text-sentence"
        isLive
        title={titleOf(
          summary,
          closed.map(({ id }) => signOf(id)),
          signOf,
        )}
        drawing={
          <div className="flex items-end gap-3">
            {drawn.slice(0, 3).map((id, index) => {
              const shop = endpoints.shopOf(id);
              return (
                shop && (
                  <div
                    key={id}
                    className={`flex flex-col items-center ${index > 0 ? 'max-md:hidden' : ''}`}
                  >
                    {index === 0 && <Pigeon className="h-14 sm:h-20" />}
                    <Shop
                      {...shop}
                      isOpen={closed.length === 0}
                      className={
                        drawn.length > 1 ? 'h-32 lg:h-40' : 'h-32 sm:h-52'
                      }
                    />
                  </div>
                )
              );
            })}
            {drawn.length === 0 && (
              <Pigeon className="h-24 max-sm:hidden lg:h-32" />
            )}
          </div>
        }
      >
        {closed.length > 0 && (
          <Reason key={closed[0]!.id} id={closed[0]!.id} url={closed[0]!.url} />
        )}
        <p className="mt-3 max-w-prose text-lead text-soft">
          {failures > 0 ? (
            <>
              {closed.length > 0 &&
                `${failuresText} ${failures === 1 ? 'delivery waits' : 'deliveries wait'} for you. `}
            </>
          ) : (
            closed.length > 0 && 'HookFlow keeps trying by itself. '
          )}
          {summary.text}
        </p>
        {failures > 0 && (
          <div className="mt-5 flex flex-wrap gap-2">
            <ButtonLink
              kind="primary"
              href={`${base}/deliveries?status=dead&latest=true${endpointId ? `&endpointId=${endpointId}` : ''}`}
            >
              See the failures
            </ButtonLink>
            <ReplayFailures
              endpointId={endpointId}
              text={`Send ${failuresText} again`}
            />
          </div>
        )}
      </PageTop>
      <div className="space-y-12">
        <Timetable
          analytics={data}
          endpoints={lanes}
          hrefOf={({ endpointId, deliveryId }) =>
            `${base}/deliveries${deliveryId ? `/${deliveryId}` : ''}?endpointId=${endpointId}`
          }
        >
          {picker}
        </Timetable>
        <Panel>
          <h2 className="headline px-3 pb-2 text-section">Latest events</h2>
          <Table
            columns={['Event', 'What happened', { name: 'Time', number: true }]}
          >
            {events.map(({ id, eventType, deliveries, createdAt }) => (
              <Row key={id}>
                <Cell className="max-w-36 truncate sm:max-w-80">
                  <RowLink href={`${base}/events/${id}`}>{eventType}</RowLink>
                </Cell>
                <Cell>
                  <EventResult deliveries={deliveries} />
                </Cell>
                <Cell number className="text-soft">
                  {dayName(createdAt) === 'Today'
                    ? clockTime(createdAt)
                    : dayName(createdAt)}
                </Cell>
              </Row>
            ))}
          </Table>
        </Panel>
        {results.length > 0 && (
          <Panel>
            <h2 className="headline px-3 pb-2 text-section">Endpoints</h2>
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
                    <Cell className="max-w-44 min-w-40 sm:max-w-80">
                      <RowLink href={`${base}/endpoints/${endpointId}`}>
                        <UrlInRow url={endpoints.urlOf(endpointId)} />
                      </RowLink>
                    </Cell>
                    <Cell number>{percent(successRate)}</Cell>
                    <Cell
                      number
                      className={deliveries.dead > 0 ? 'text-bad' : ''}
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
