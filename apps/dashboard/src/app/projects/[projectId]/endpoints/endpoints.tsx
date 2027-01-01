'use client';

import { useQuery } from '@tanstack/react-query';
import { EndpointForm } from '@/components/endpoint-form';
import { HealthStrip } from '@/components/endpoint-health';
import { Fetching } from '@/components/states';
import { RowLink } from '@/components/table';
import { Button, Empty, Heading, Panel } from '@/components/ui';
import { EventTypes, WithUrl } from '@/components/url';
import { api } from '@/lib/api';
import { healthOf, onlyEndpoint } from '@/lib/timetable';
import type { Analytics, Endpoint } from '@/lib/types';
import { useFilters } from '@/lib/use-filters';
import { useEndpoints, useProject } from '@/lib/use-project';

export function Endpoints() {
  const { projectId, path, can } = useProject();
  const endpoints = useEndpoints();
  // The list is useful without it, so its errors are not shown.
  const analytics = useQuery({
    queryKey: [projectId, 'analytics', '24h'],
    queryFn: () => {
      const utcOffset = -new Date().getTimezoneOffset();
      return api<Analytics>(`${path}/analytics?utcOffset=${utcOffset}`);
    },
    refetchInterval: 5000,
  });
  const canEdit = can('developer');
  // In the URL, so that the command menu can open the form too.
  const { filters, set } = useFilters('new');
  const add = (
    <Button kind="primary" onClick={() => set('new', 'true')}>
      Add endpoint
    </Button>
  );
  const isEmpty = endpoints.data?.length === 0;
  return (
    <>
      <Heading title="Endpoints">{canEdit && !isEmpty && add}</Heading>
      <Fetching query={endpoints} />
      {isEmpty && (
        <Panel>
          <Empty title="No endpoints yet" action={canEdit && add}>
            An endpoint is a URL of yours that receives webhooks.
          </Empty>
        </Panel>
      )}
      {endpoints.data && !isEmpty && (
        <Panel>
          <p
            className={`${COLUMNS} pb-2 text-small text-soft max-sm:hidden`}
            aria-hidden
          >
            <span>URL</span>
            <span>Last 24 hours</span>
          </p>
          <ul className="divide-y divide-line border-y border-line">
            {endpoints.data.map((endpoint) => (
              <Item
                key={endpoint.id}
                endpoint={endpoint}
                href={`/projects/${projectId}/endpoints/${endpoint.id}`}
                analytics={
                  analytics.data && onlyEndpoint(analytics.data, endpoint.id)
                }
              />
            ))}
          </ul>
        </Panel>
      )}
      {canEdit && filters.new && (
        <EndpointForm onClose={() => set('new', '')} />
      )}
    </>
  );
}

const COLUMNS =
  'grid gap-x-8 gap-y-2 px-3 sm:grid-cols-[minmax(0,1fr)_9rem_9rem]';

function Item({
  endpoint,
  href,
  analytics,
}: {
  endpoint: Endpoint;
  href: string;
  analytics: Analytics | undefined;
}) {
  const { url, enabled, subscribedEvents, description } = endpoint;
  const health = analytics && healthOf(analytics);
  return (
    <li className={`${COLUMNS} relative items-center py-3 hover:bg-tint`}>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <RowLink href={href}>
          <WithUrl text={url} />
        </RowLink>
        <p className="line-clamp-2 text-small text-soft">
          <EventTypes text={eventsText(subscribedEvents)} />
          {description && `. ${description}`}
        </p>
      </div>
      {!enabled ? (
        <p className="text-small text-soft sm:col-span-2">Disabled</p>
      ) : (
        health && (
          <div className="flex items-center gap-x-4 sm:contents">
            <HealthStrip buckets={analytics.buckets} />
            <p
              className={`text-small ${health.needsHelp ? 'font-medium text-red' : 'text-soft'}`}
            >
              {health.text}
              {/* Nobody waits for 24 hours. */}
              {!health.needsHelp && !health.text.endsWith('waiting') && (
                <span className="sm:sr-only"> in 24 hours</span>
              )}
            </p>
          </div>
        )
      )}
    </li>
  );
}

const eventsText = (types: string[]) =>
  types.includes('*') ? 'All events' : types.join(', ');
