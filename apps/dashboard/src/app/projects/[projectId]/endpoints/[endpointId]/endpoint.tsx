'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CirclePause, CirclePlay, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Route, StatusWord } from '@/components/delivery-status';
import { Shop } from '@/components/drawings';
import { EndpointForm, useEndpointChange } from '@/components/endpoint-form';
import { Select } from '@/components/select';
import { Confirm, Menu, SecretDialog } from '@/components/overlays';
import { PageTop } from '@/components/page-top';
import { ReplayFailures } from '@/components/replay-failures';
import { Missing } from '@/components/missing';
import { Fetching, isMissing } from '@/components/states';
import { RowLink } from '@/components/table';
import { Timetable } from '@/components/timetable';
import { toast } from '@/components/toasts';
import {
  Button,
  ButtonLink,
  Code,
  CopyButton,
  Fact,
  Facts,
  Loading,
  Notice,
  Panel,
  Time,
} from '@/components/ui';
import { api } from '@/lib/api';
import { UrlInTitle } from '@/components/url';
import { clockTime, duration, fullTime, shortUrl } from '@/lib/format';
import { doorOf, onlyEndpoint, summarize } from '@/lib/timetable';
import type { Delivery, Endpoint, EndpointDetail, Page } from '@/lib/types';
import { useAnalytics, useLastHour } from '@/lib/use-analytics';
import { useLastAnswer } from '@/lib/use-last-answer';
import { useEndpoints, useProject } from '@/lib/use-project';

type Open = 'edit' | 'rotate' | 'disable' | 'delete';

export function EndpointPage() {
  const { endpointId } = useParams<{ endpointId: string }>();
  const { projectId, path } = useProject();
  const all = `/projects/${projectId}/endpoints`;
  const query = useQuery({
    // Under "endpoints", so that every change to one loads this again.
    queryKey: [projectId, 'endpoints', endpointId],
    queryFn: () => api<EndpointDetail>(`${path}/endpoints/${endpointId}`),
  });
  // Asked for at once, and shown together: nothing moves once it can be read.
  const figures = { ...useAnalytics(), hour: useLastHour() };
  const { isLoading } = useEndpoints();
  if (query.data) {
    return isLoading ||
      figures.analytics.isLoading ||
      figures.hour.isLoading ? (
      <Loading />
    ) : (
      <Details endpoint={query.data} {...figures} />
    );
  }
  return isMissing(query.error) ? (
    <Missing
      title="This endpoint does not exist"
      href={all}
      link="See all endpoints"
    >
      It may have been deleted. Its past deliveries are still in the log.
    </Missing>
  ) : (
    <Fetching query={query} />
  );
}

function Details({
  endpoint,
  analytics,
  hour,
  period,
  picker,
}: {
  endpoint: EndpointDetail;
  hour: ReturnType<typeof useLastHour>;
} & ReturnType<typeof useAnalytics>) {
  const { projectId, can } = useProject();
  const { shopOf } = useEndpoints();
  const [open, setOpen] = useState<Open>();
  const close = () => setOpen(undefined);
  const canEdit = can('developer');
  const { id, url, enabled, subscribedEvents, description, createdAt } =
    endpoint;
  const enable = useEndpointChange(
    (path) =>
      api(`${path}/${id}`, { method: 'PATCH', body: { enabled: true } }),
    () => toast('The endpoint gets webhooks again'),
  );
  const shop = shopOf(id);
  const door =
    enabled && hour.data
      ? doorOf(hour.data, id)
      : { isClosed: !enabled, isDisabled: !enabled };
  const isShut = enabled && door.isClosed;
  const answer = useLastAnswer(id, isShut);
  const data = analytics.data && onlyEndpoint(analytics.data, id);
  const { text, failures, failuresText } = data
    ? summarize(data, period)
    : { text: '', failures: 0, failuresText: '' };
  const deliveries = `/projects/${projectId}/deliveries`;
  return (
    <div className="@container">
      <PageTop
        size="text-detail"
        before={
          <Link
            href={`/projects/${projectId}/endpoints`}
            className="-mt-2 mb-2 inline-flex min-h-11 items-center gap-2 font-semibold hover:underline"
          >
            <ArrowLeft className="size-4.5" aria-hidden />
            All endpoints
          </Link>
        }
        title={<UrlInTitle url={url} />}
        action={
          canEdit && (
            <div className="flex gap-2">
              <Button onClick={() => setOpen('edit')}>Edit</Button>
              <Menu
                items={[
                  ...(enabled
                    ? [
                        {
                          text: 'Disable endpoint',
                          icon: CirclePause,
                          onSelect: () => setOpen('disable'),
                        },
                      ]
                    : []),
                  {
                    text: 'Delete endpoint',
                    icon: Trash2,
                    danger: true,
                    onSelect: () => setOpen('delete'),
                  },
                ]}
              />
            </div>
          )
        }
        drawing={
          shop && (
            <Shop
              {...shop}
              isOpen={!door.isClosed}
              className="h-44 max-sm:hidden lg:h-48"
            />
          )
        }
      >
        {enabled ? (
          <p className="mt-3 max-w-prose text-lead text-soft">
            {isShut && (
              <span className="font-semibold text-bad">
                {door.since
                  ? `Closed since ${clockTime(new Date(door.since).toISOString())}`
                  : 'Closed'}
                {answer && (
                  <span className="appears">
                    {': '}
                    <Link href={answer.href} className="tap underline">
                      {answer.text}
                    </Link>
                    , <Time value={answer.time} />
                  </span>
                )}
                {'. '}
              </span>
            )}
            {failures > 0 && (
              <>
                <span className="font-semibold text-bad">
                  {failuresText}{' '}
                  {failures === 1 ? 'delivery needs' : 'deliveries need'} you
                </span>
                {'. '}
              </>
            )}
            {text}
            {data?.responseMs &&
              ` It typically answers in ${duration(data.responseMs.p50)}.`}
          </p>
        ) : (
          <p className="mt-3 max-w-prose text-lead text-soft">
            <span className="font-semibold text-ink">Disabled.</span> Events
            that arrive now are not sent here, and also not later.
          </p>
        )}
        {!enabled && canEdit && (
          <div className="mt-5 space-y-3">
            <Button
              kind="primary"
              busy={enable.isPending}
              onClick={() => enable.mutate()}
            >
              <CirclePlay aria-hidden />
              Enable endpoint
            </Button>
            <Notice error={enable.error} />
          </div>
        )}
        {failures > 0 && (
          <div className="mt-5 flex flex-wrap gap-2">
            <ButtonLink
              kind={enabled ? 'primary' : 'secondary'}
              href={`${deliveries}?status=dead&latest=true&endpointId=${id}`}
            >
              See the failures
            </ButtonLink>
            <ReplayFailures
              endpointId={id}
              text={`Send ${failuresText} again`}
            />
          </div>
        )}
      </PageTop>
      <div className="space-y-12">
        {data ? (
          <Timetable
            analytics={data}
            endpoints={[{ id, url, shop, door }]}
            hrefOf={({ deliveryId }) =>
              `${deliveries}${deliveryId ? `/${deliveryId}` : ''}?endpointId=${id}`
            }
          >
            {picker}
          </Timetable>
        ) : (
          <Fetching query={analytics} />
        )}
        <Recent endpoint={endpoint} />
        <section>
          <h2 className="mb-3 headline text-section">Settings</h2>
          <Facts>
            <Fact name="URL">{url}</Fact>
            <Fact name="Events">
              {subscribedEvents.includes('*')
                ? 'All, also types that are new'
                : subscribedEvents.join(', ')}
            </Fact>
            {description && <Fact name="Description">{description}</Fact>}
            <Fact name="Added">{fullTime(createdAt)}</Fact>
          </Facts>
        </section>
        <Secret
          endpoint={endpoint}
          onRotate={canEdit ? () => setOpen('rotate') : undefined}
        />
      </div>
      {open === 'edit' && <EndpointForm endpoint={endpoint} onClose={close} />}
      {open === 'rotate' && (
        <RotateSecret endpoint={endpoint} onClose={close} />
      )}
      {open === 'disable' && <Disable endpoint={endpoint} onClose={close} />}
      {open === 'delete' && <Delete endpoint={endpoint} onClose={close} />}
    </div>
  );
}

function Recent({ endpoint: { id } }: { endpoint: Endpoint }) {
  const { projectId, path } = useProject();
  const base = `/projects/${projectId}/deliveries`;
  const query = useQuery({
    queryKey: [projectId, 'deliveries', 'recent', id],
    queryFn: () =>
      api<Page<Delivery>>(`${path}/deliveries?endpointId=${id}&limit=5`),
    refetchInterval: 5000,
  });
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6">
        <h2 className="headline text-section">Newest deliveries</h2>
        {!!query.data?.data.length && (
          <Link href={`${base}?endpointId=${id}`} className="tap underline">
            See all
          </Link>
        )}
      </div>
      {query.isLoading ? <Loading rows={3} /> : <Fetching query={query} />}
      {query.data?.data.length === 0 && (
        <p className="text-soft">
          Nothing was sent here yet. The next event of a matching type will be.
        </p>
      )}
      {!!query.data?.data.length && (
        <Panel>
          <ul className="divide-y divide-line border-y border-line">
            {query.data.data.map((delivery) => (
              <li
                key={delivery.id}
                className="relative grid grid-cols-[minmax(0,1fr)_auto_7.5rem] items-center gap-3 px-3 py-2.5 hover:bg-tint"
              >
                <span className="min-w-0">
                  <span className="block truncate">
                    <RowLink href={`${base}/${delivery.id}?endpointId=${id}`}>
                      {delivery.eventType}
                    </RowLink>
                  </span>
                  <span className="text-small font-semibold">
                    <StatusWord status={delivery.status} />
                  </span>
                </span>
                <Route {...delivery} />
                <span className="text-end text-small text-soft">
                  <Time value={delivery.createdAt} />
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </section>
  );
}

const VERIFY = `import { verifyWebhook } from '@hookflow/sdk';

// Throws if the webhook does not come from HookFlow.
const event = verifyWebhook({
  body: request.body, // the raw text, before it is parsed
  headers: request.headers,
  secret: process.env.HOOKFLOW_SECRET,
});`;

function Secret({
  endpoint: { secrets },
  onRotate,
}: {
  endpoint: EndpointDetail;
  onRotate: (() => void) | undefined;
}) {
  const current = secrets.find(({ expiresAt }) => !expiresAt);
  const old = secrets.flatMap(({ expiresAt }) => expiresAt ?? []).sort();
  const last = old.at(-1);
  return (
    <section>
      <h2 className="headline text-section">Signing secret</h2>
      <p className="mt-2 max-w-prose text-soft">
        HookFlow signs every webhook with it, so that your receiver can refuse
        requests from anyone else. It was shown once, when it was created
        {current && (
          <>
            {' '}
            <Time value={current.createdAt} />
          </>
        )}
        .
      </p>
      {last && (
        <p className="mt-2">
          {old.length === 1
            ? 'The old secret also works'
            : `${old.length} old secrets also work, the last one`}{' '}
          until {fullTime(last)}.
        </p>
      )}
      {onRotate && (
        <Button className="mt-4" onClick={onRotate}>
          Rotate secret
        </Button>
      )}
      <details className="mt-4">
        <summary className="w-fit cursor-pointer py-1 font-semibold pointer-coarse:py-2.5">
          How to check the signature
        </summary>
        <div className="mt-3 max-w-prose space-y-3">
          <Code>{VERIFY}</Code>
          <CopyButton text={VERIFY} />
        </div>
      </details>
    </section>
  );
}

interface DialogProps {
  endpoint: Endpoint;
  onClose: () => void;
}

function RotateSecret({ endpoint, onClose }: DialogProps) {
  const [overlapHours, setOverlapHours] = useState('24');
  const rotate = useEndpointChange((path) =>
    api<{ secret: string }>(`${path}/${endpoint.id}/rotate-secret`, {
      method: 'POST',
      body: { overlapHours: Number(overlapHours) },
    }),
  );
  if (rotate.data) {
    return (
      <SecretDialog
        title="New signing secret"
        secret={rotate.data.secret}
        onClose={onClose}
      >
        {overlapHours === '0'
          ? 'The old secret has stopped working. Update your receiver now.'
          : `Webhooks are signed with both secrets for ${overlapHours === '24' ? '24 hours' : '7 days'}. Update your receiver before then.`}
      </SecretDialog>
    );
  }
  return (
    <Confirm
      title="Rotate secret"
      action="Rotate secret"
      kind="primary"
      busy={rotate.isPending}
      error={rotate.error}
      onConfirm={() => rotate.mutate()}
      onClose={onClose}
    >
      <p className="mb-3 break-words">
        This creates a new signing secret for {shortUrl(endpoint.url)}. If the
        old one has leaked, end it at once.
      </p>
      <Select
        label="Old secret"
        value={overlapHours}
        onChange={setOverlapHours}
        options={[
          ['24', 'Keep the old secret for 24 hours'],
          ['168', 'Keep the old secret for 7 days'],
          ['0', 'End the old secret now'],
        ]}
      />
    </Confirm>
  );
}

function Disable({ endpoint, onClose }: DialogProps) {
  const disable = useEndpointChange(
    (path) =>
      api(`${path}/${endpoint.id}`, {
        method: 'PATCH',
        body: { enabled: false },
      }),
    onClose,
  );
  return (
    <Confirm
      title="Disable endpoint"
      action="Disable endpoint"
      kind="primary"
      busy={disable.isPending}
      error={disable.error}
      onConfirm={() => disable.mutate()}
      onClose={onClose}
    >
      <span className="break-words">
        {shortUrl(endpoint.url)} gets no new events, and retries that come due
        are canceled. You can enable it again, but HookFlow does not send later
        what it missed.
      </span>
    </Confirm>
  );
}

function Delete({ endpoint, onClose }: DialogProps) {
  const { projectId } = useProject();
  const router = useRouter();
  const remove = useEndpointChange(
    (path) => api(`${path}/${endpoint.id}`, { method: 'DELETE' }),
    () => {
      router.push(`/projects/${projectId}/endpoints`);
      toast('Endpoint deleted');
    },
  );
  return (
    <Confirm
      title="Delete endpoint"
      action="Delete endpoint"
      busy={remove.isPending || remove.isSuccess}
      error={remove.error}
      onConfirm={() => remove.mutate()}
      onClose={onClose}
    >
      <span className="break-words">
        {shortUrl(endpoint.url)} stops receiving webhooks, including those that
        are waiting for a retry. This cannot be undone. Its past deliveries stay
        in the log.
      </span>
    </Confirm>
  );
}
