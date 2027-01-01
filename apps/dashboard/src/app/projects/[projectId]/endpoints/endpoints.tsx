'use client';

import { useQuery } from '@tanstack/react-query';
import { BandButton } from '@/components/band';
import { Pigeon, Shop } from '@/components/drawings';
import { EndpointForm } from '@/components/endpoint-form';
import { HealthStrip } from '@/components/endpoint-health';
import { Lead, PageTop } from '@/components/page-top';
import { Fetching } from '@/components/states';
import { RowLink } from '@/components/table';
import { Empty, Loading, Panel } from '@/components/ui';
import { EventTypes, WithUrl } from '@/components/url';
import { api } from '@/lib/api';
import { clockTime } from '@/lib/format';
import { type Door, doorOf, healthOf, onlyEndpoint } from '@/lib/timetable';
import type { Analytics, Endpoint } from '@/lib/types';
import { useLastHour } from '@/lib/use-analytics';
import { useFilters } from '@/lib/use-filters';
import { useLastAnswer } from '@/lib/use-last-answer';
import { useEndpoints, useProject } from '@/lib/use-project';

/** More do not fit on a street that can still be read. */
const MAX_SHOPS = 8;

export function Endpoints() {
  const { projectId, path, can } = useProject();
  const endpoints = useEndpoints();
  // The list is useful without these two, so their errors are not shown.
  const analytics = useQuery({
    queryKey: [projectId, 'analytics', '24h'],
    queryFn: () => {
      const utcOffset = -new Date().getTimezoneOffset();
      return api<Analytics>(`${path}/analytics?utcOffset=${utcOffset}`);
    },
    refetchInterval: 5000,
  });
  const hour = useLastHour();
  const canEdit = can('developer');
  // In the URL, so that the command menu can open the form too.
  const { filters, set } = useFilters('new');
  const isAdding = canEdit && !!filters.new;

  const shops: ShopProps[] = (endpoints.data ?? []).map((endpoint) => ({
    endpoint,
    look: endpoints.shopOf(endpoint.id)!,
    href: `/projects/${projectId}/endpoints/${endpoint.id}`,
    analytics: analytics.data && onlyEndpoint(analytics.data, endpoint.id),
    door: !endpoint.enabled
      ? { isClosed: true }
      : hour.data
        ? doorOf(hour.data, endpoint.id)
        : { isClosed: false },
  }));
  const count = shops.length;
  const isEmpty = endpoints.data?.length === 0;
  const isList = count > MAX_SHOPS;
  const byAge = (a: ShopProps, b: ShopProps) => a.look.number - b.look.number;
  // A shutter must not fall only because the page has just been opened.
  const isReady = endpoints.data && !analytics.isLoading && !hour.isLoading;

  const top = (
    <PageTop
      title="Your street"
      hasRoad={isEmpty || isList}
      action={
        canEdit && (
          <BandButton isOpen={isAdding} onOpen={() => set('new', 'true')}>
            Add endpoint
          </BandButton>
        )
      }
      drawing={isEmpty && <Pigeon className="h-24 max-sm:hidden" />}
    >
      <Lead>
        {isList
          ? `${count} endpoints. Those that need help stand first.`
          : 'Every endpoint that gets your webhooks. A closed shutter means that its server does not accept them.'}
      </Lead>
    </PageTop>
  );
  const sorted = isList
    ? shops.toSorted((a, b) => urgency(b) - urgency(a) || byAge(a, b))
    : shops.toSorted(byAge);
  return (
    // One tree for the street and the list: adding an endpoint can change one
    // into the other, and the form must stay to show the secret.
    <div className={isEmpty || isList ? undefined : 'staged pb-10'}>
      {top}
      {isAdding && <EndpointForm inBand onClose={() => set('new', '')} />}
      <Fetching query={endpoints} />
      {isEmpty ? (
        <Panel>
          <Empty title="No endpoints yet">
            An endpoint is a URL of yours that receives webhooks. Each one is a
            shop on this street.
          </Empty>
        </Panel>
      ) : !isReady ? (
        endpoints.data && <Loading />
      ) : isList ? (
        <Panel>
          <ul className="divide-y divide-line border-y border-line">
            {sorted.map((shop) => (
              <ShopRow key={shop.endpoint.id} {...shop} />
            ))}
          </ul>
        </Panel>
      ) : (
        <ul className="grid grid-cols-2 gap-y-10 sm:grid-cols-[repeat(auto-fill,minmax(15rem,1fr))]">
          {sorted.map((shop) => (
            <ShopOnStreet key={shop.endpoint.id} {...shop} />
          ))}
        </ul>
      )}
    </div>
  );
}

interface ShopProps {
  endpoint: Endpoint;
  look: { sign: string; number: number };
  href: string;
  /** Of the last 24 hours. */
  analytics: Analytics | undefined;
  /** Now. */
  door: Door;
}

const urgency = ({ endpoint, door, analytics }: ShopProps) =>
  !endpoint.enabled
    ? 0
    : (door.isClosed ? 2 : 0) +
      (analytics && healthOf(analytics).needsHelp ? 1 : 0);

function ShopOnStreet(props: ShopProps) {
  const { endpoint, look, href, analytics, door } = props;
  const isShut = endpoint.enabled && door.isClosed;
  // On a phone there is no room for it.
  const scheme = /^https?:\/\//.exec(endpoint.url)?.[0] ?? '';
  const answer = useLastAnswer(endpoint.id, isShut);
  return (
    <li className="group relative">
      <div className="roadside pr-4">
        <Shop {...look} isOpen={!door.isClosed} className="w-full max-w-50" />
      </div>
      <div className="mt-4 space-y-1.5 pr-4 sm:pr-8">
        <p className="line-clamp-4 break-words group-hover:underline max-sm:text-small">
          <RowLink href={href}>
            <span className="max-sm:sr-only">{scheme}</span>
            <WithUrl text={endpoint.url.slice(scheme.length)} />
          </RowLink>
        </p>
        {isShut && (
          <p className="font-semibold text-bad max-sm:text-small">
            {door.since
              ? `Closed since ${clockTime(new Date(door.since).toISOString())}`
              : 'Closed'}
            {answer && <span className="appears">. {answer.text}</span>}
          </p>
        )}
        <Health {...props} />
        {endpoint.enabled && analytics && (
          <HealthStrip buckets={analytics.buckets} />
        )}
        <Wants endpoint={endpoint} />
      </div>
    </li>
  );
}

function ShopRow(props: ShopProps) {
  const { endpoint, look, href, analytics, door } = props;
  return (
    <li className="relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 px-3 py-3 hover:bg-tint md:grid-cols-[auto_minmax(0,1fr)_9rem_14rem] md:gap-x-6">
      <span className="rounded-small bg-stage p-1">
        <Shop {...look} sign="" isOpen={!door.isClosed} className="h-10" />
      </span>
      <div className="min-w-0 break-words">
        <RowLink href={href}>
          <WithUrl text={endpoint.url} />
        </RowLink>
        <Wants endpoint={endpoint} />
      </div>
      <span className="max-md:hidden">
        {endpoint.enabled && analytics && (
          <HealthStrip buckets={analytics.buckets} />
        )}
      </span>
      <div className="max-md:col-start-2">
        {endpoint.enabled && door.isClosed && (
          <p className="text-small font-semibold text-bad">
            {door.since
              ? `Closed since ${clockTime(new Date(door.since).toISOString())}`
              : 'Closed'}
          </p>
        )}
        <Health {...props} />
      </div>
    </li>
  );
}

function Health({ endpoint, analytics }: ShopProps) {
  if (!endpoint.enabled)
    return <p className="text-small text-soft">Disabled</p>;
  if (!analytics) return null;
  const { text, needsHelp } = healthOf(analytics);
  return (
    <p
      className={`text-small ${needsHelp ? 'font-semibold text-bad' : 'text-soft'}`}
    >
      {text}
      {/* Nobody waits for 24 hours. */}
      {!needsHelp && !text.endsWith('waiting') && ' in 24 hours'}
    </p>
  );
}

const Wants = ({
  endpoint: { subscribedEvents, description },
}: {
  endpoint: Endpoint;
}) => (
  <p className="line-clamp-2 text-small break-words text-soft">
    <EventTypes
      text={
        subscribedEvents.includes('*')
          ? 'All events'
          : subscribedEvents.join(', ')
      }
    />
    {description && `. ${description}`}
  </p>
);
