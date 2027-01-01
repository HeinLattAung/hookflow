'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { API_URL } from '@/lib/api';
import type { EventSummary } from '@/lib/types';
import { useApiKeys, useEndpoints, useProject } from '@/lib/use-project';
import { ApiKeyForm } from './api-key-form';
import { statusText } from './delivery-status';
import { Pigeon, PostOffice } from './drawings';
import { EndpointForm } from './endpoint-form';
import { PageTop } from './page-top';
import { Button, Code, CopyButton } from './ui';

const REQUEST = `curl ${API_URL}/v1/events \\
  -H "Authorization: Bearer $HOOKFLOW_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"eventType":"order.created","data":{"orderId":"1"}}'`;

/**
 * From an empty project to the first webhook that arrived. Every step notices
 * by itself that it is done.
 */
export function FirstSteps({
  event,
  onFinish,
}: {
  /** The newest event, once there is one. */
  event: EventSummary | undefined;
  onFinish: () => void;
}) {
  const { projectId, can, role } = useProject();
  const endpoints = useEndpoints();
  const keys = useApiKeys();
  const [open, setOpen] = useState<'endpoint' | 'key'>();
  const close = () => setOpen(undefined);

  const hasEndpoint = !!endpoints.data?.length;
  const hasKey = !!keys.data?.some(({ revokedAt }) => !revokedAt) || !!event;
  const arrived = !!event?.deliveries.some(
    ({ status }) => status === 'succeeded',
  );
  const isOnTheWay = !!event?.deliveries.some(({ status }) =>
    ['pending', 'processing'].includes(status),
  );
  const done = [hasEndpoint, hasKey, !!event, arrived];
  const current = done.indexOf(false);
  const step = (index: number) => ({
    isDone: done[index]!,
    isCurrent: index === current,
    isLast: index === done.length - 1,
  });
  if (!endpoints.data || !role || keys.isLoading) return null;
  return (
    <>
      <PageTop
        isLive
        title={
          arrived ? 'Your first webhook arrived' : 'Send your first webhook'
        }
        drawing={
          <div className="flex items-end gap-4 max-sm:hidden">
            <Pigeon className="h-16" />
            <PostOffice className="h-44" />
          </div>
        }
      >
        <p role="status" className="mt-3 text-lead text-soft">
          {arrived
            ? 'The overview shows from now on whether everything is fine.'
            : `${done.filter(Boolean).length} of ${done.length} steps done`}
        </p>
      </PageTop>
      <ol className="max-w-2xl">
        <Step
          {...step(0)}
          title="Add an endpoint"
          text="The URL of yours that receives webhooks."
        >
          {can('developer') ? (
            <Button
              kind={current === 0 ? 'primary' : 'secondary'}
              onClick={() => setOpen('endpoint')}
            >
              Add endpoint
            </Button>
          ) : (
            <p>A developer of your organization can do this.</p>
          )}
        </Step>
        <Step
          {...step(1)}
          title="Create an API key"
          text="Your server needs it to send events."
        >
          {can('admin') ? (
            <Button
              kind={current === 1 ? 'primary' : 'secondary'}
              onClick={() => setOpen('key')}
            >
              Create API key
            </Button>
          ) : (
            <p>An admin of your organization can give you one.</p>
          )}
        </Step>
        <Step
          {...step(2)}
          title="Send an event"
          text={`From a terminal, with ${can('admin') ? 'your key' : 'a key from an admin'} in HOOKFLOW_API_KEY. This page notices it.`}
        >
          <Request />
        </Step>
        <Step {...step(3)} title="See it arrive" text={arrivalText(event)}>
          {event && (
            <Link
              href={`/projects/${projectId}/events/${event.id}`}
              className="tap font-semibold underline"
            >
              See the event
            </Link>
          )}
          {event && !isOnTheWay && (
            <div className="mt-4">
              <p className="mb-2">Then try again:</p>
              <Request />
            </div>
          )}
        </Step>
      </ol>
      {arrived && (
        <Button kind="primary" onClick={onFinish}>
          Go to the overview
        </Button>
      )}
      {open === 'endpoint' && <EndpointForm onClose={close} />}
      {open === 'key' && <ApiKeyForm onClose={close} />}
    </>
  );
}

const Request = () => (
  <>
    <Code>{REQUEST}</Code>
    <div className="mt-3">
      <CopyButton text={REQUEST} />
    </div>
  </>
);

function arrivalText(event: EventSummary | undefined): string {
  if (!event) return 'HookFlow signs the event and sends it to your endpoint.';
  const [first] = event.deliveries;
  if (!first) {
    return `No endpoint wanted ${event.eventType}. Check the event types of your endpoint.`;
  }
  if (event.deliveries.some(({ status }) => status === 'succeeded')) {
    return `${event.eventType} was delivered.`;
  }
  return first.status === 'dead'
    ? `${event.eventType} did not arrive. The event shows why.`
    : `${event.eventType}: ${statusText(first.status).toLowerCase()}. If your endpoint does not answer, HookFlow tries again.`;
}

/** A stop on the way. What to do is open for the current step only. */
function Step({
  isDone,
  isCurrent,
  isLast,
  title,
  text,
  children,
}: {
  isDone: boolean;
  isCurrent: boolean;
  isLast: boolean;
  title: string;
  text: string;
  children: ReactNode;
}) {
  const [wasDone] = useState(isDone);
  // Only the last stop is a real delivery, and green means delivered.
  const mark = isDone
    ? isLast
      ? 'bg-green text-on-mark'
      : 'bg-action text-on-action'
    : isCurrent
      ? 'border-2 border-action'
      : 'border-2 border-dashed border-edge';
  return (
    <li
      aria-current={isCurrent ? 'step' : undefined}
      className="relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-4 pb-8"
    >
      {!isLast && (
        <span
          className={`absolute top-7 bottom-0 left-[0.8125rem] w-0.5 ${isDone ? 'bg-action' : 'bg-line'}`}
        />
      )}
      <span className={`grid size-7 place-items-center rounded-full ${mark}`}>
        {isDone && (
          <Check
            key="done"
            className={`size-4.5 ${wasDone ? '' : 'arrives'}`}
            strokeWidth={2.5}
            aria-hidden
          />
        )}
      </span>
      <div>
        <h2 className="pt-0.5 font-semibold">
          {title}
          {isDone && <span className="sr-only">, done</span>}
        </h2>
        <p className="mt-0.5 text-soft">{text}</p>
        {isCurrent && <div className="mt-3">{children}</div>}
      </div>
    </li>
  );
}
