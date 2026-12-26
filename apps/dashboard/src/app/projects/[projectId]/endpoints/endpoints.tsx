'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import {
  Button,
  Confirm,
  Dialog,
  Empty,
  Field,
  Heading,
  Notice,
  OneTimeSecret,
  Panel,
  Select,
} from '@/components/ui';
import { api } from '@/lib/api';
import type { Endpoint } from '@/lib/types';
import { useEndpoints, useProject } from '@/lib/use-project';

type Open =
  | { kind: 'create' }
  | { kind: 'edit' | 'rotate' | 'delete'; endpoint: Endpoint };

export function Endpoints() {
  const { can } = useProject();
  const endpoints = useEndpoints();
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const canEdit = can('developer');
  return (
    <>
      <Heading title="Endpoints">
        {canEdit && (
          <Button kind="primary" onClick={() => setOpen({ kind: 'create' })}>
            Add endpoint
          </Button>
        )}
      </Heading>
      <Notice error={endpoints.error} />
      {endpoints.data && (
        <Panel>
          {endpoints.data.length === 0 ? (
            <Empty title="No endpoints yet">
              An endpoint is a URL of yours that receives webhooks.
            </Empty>
          ) : (
            <ul className="divide-y divide-line">
              {endpoints.data.map((endpoint) => (
                <li
                  key={endpoint.id}
                  className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium break-all">
                      {endpoint.url}
                      {!endpoint.enabled && (
                        <span className="ml-2 rounded bg-page px-2 py-0.5 text-sm text-muted">
                          Disabled
                        </span>
                      )}
                    </p>
                    <p className="text-sm break-words text-muted">
                      {endpoint.subscribedEvents.includes('*')
                        ? 'All events'
                        : endpoint.subscribedEvents.join(', ')}
                    </p>
                    {endpoint.description && (
                      <p className="text-sm text-muted">
                        {endpoint.description}
                      </p>
                    )}
                  </div>
                  {canEdit && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        onClick={() => setOpen({ kind: 'edit', endpoint })}
                      >
                        Edit
                      </Button>
                      <Button
                        onClick={() => setOpen({ kind: 'rotate', endpoint })}
                      >
                        Rotate secret
                      </Button>
                      <Button
                        kind="danger"
                        onClick={() => setOpen({ kind: 'delete', endpoint })}
                      >
                        Delete
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
      {open?.kind === 'create' && <EndpointForm onClose={close} />}
      {open?.kind === 'edit' && (
        <EndpointForm endpoint={open.endpoint} onClose={close} />
      )}
      {open?.kind === 'rotate' && (
        <RotateSecret endpoint={open.endpoint} onClose={close} />
      )}
      {open?.kind === 'delete' && (
        <DeleteEndpoint endpoint={open.endpoint} onClose={close} />
      )}
    </>
  );
}

interface EndpointProps {
  endpoint: Endpoint;
  onClose: () => void;
}

function useEndpointChange<T>(
  change: (path: string) => Promise<T>,
  onSuccess?: () => void,
) {
  const { projectId, path } = useProject();
  const queries = useQueryClient();
  return useMutation({
    mutationFn: () => change(`${path}/endpoints`),
    onSuccess: async () => {
      await queries.invalidateQueries({ queryKey: [projectId, 'endpoints'] });
      onSuccess?.();
    },
  });
}

function EndpointForm({
  endpoint,
  onClose,
}: {
  endpoint?: Endpoint;
  onClose: () => void;
}) {
  const [url, setUrl] = useState(endpoint?.url ?? '');
  const [events, setEvents] = useState(
    endpoint?.subscribedEvents.filter((type) => type !== '*').join(', ') ?? '',
  );
  const [description, setDescription] = useState(endpoint?.description ?? '');
  const [enabled, setEnabled] = useState(endpoint?.enabled ?? true);
  const save = useEndpointChange((path) => {
    const types = [...new Set(events.split(/[\s,]+/).filter(Boolean))];
    const body = {
      url: url.trim(),
      description,
      enabled,
      subscribedEvents: types.length > 0 ? types : ['*'],
    };
    return endpoint
      ? api<{ secret?: string }>(`${path}/${endpoint.id}`, {
          method: 'PATCH',
          body,
        })
      : api<{ secret?: string }>(path, { method: 'POST', body });
  }, endpoint && onClose);
  const title = endpoint ? 'Edit endpoint' : 'Add endpoint';
  if (save.data?.secret) {
    return (
      <Dialog title="Signing secret" onClose={onClose}>
        <OneTimeSecret secret={save.data.secret} onClose={onClose}>
          Your receiver needs this secret to check that a webhook really comes
          from HookFlow.
        </OneTimeSecret>
      </Dialog>
    );
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate();
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        <Field
          label="URL"
          type="url"
          placeholder="https://example.com/webhooks"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          required
        />
        <Field
          label="Event types"
          placeholder="order.created, order.paid"
          hint="Separate them with commas. Leave it empty to receive all events."
          value={events}
          onChange={(event) => setEvents(event.target.value)}
        />
        <Field
          label="Description"
          maxLength={500}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
          />
          Send webhooks to this endpoint
        </label>
        <Notice error={save.error} />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" kind="primary" busy={save.isPending}>
            {endpoint ? 'Save changes' : 'Add endpoint'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function RotateSecret({ endpoint, onClose }: EndpointProps) {
  const [overlapHours, setOverlapHours] = useState('24');
  const rotate = useEndpointChange((path) =>
    api<{ secret: string }>(`${path}/${endpoint.id}/rotate-secret`, {
      method: 'POST',
      body: { overlapHours: Number(overlapHours) },
    }),
  );
  if (rotate.data) {
    return (
      <Dialog title="New signing secret" onClose={onClose}>
        <OneTimeSecret secret={rotate.data.secret} onClose={onClose}>
          {overlapHours === '0'
            ? 'The old secret has stopped working. Update your receiver now.'
            : `Webhooks are signed with both secrets for ${overlapHours} hours. Update your receiver before then.`}
        </OneTimeSecret>
      </Dialog>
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
        This creates a new signing secret for {endpoint.url}. If the old one has
        leaked, end it at once.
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

function DeleteEndpoint({ endpoint, onClose }: EndpointProps) {
  const remove = useEndpointChange(
    (path) => api(`${path}/${endpoint.id}`, { method: 'DELETE' }),
    onClose,
  );
  return (
    <Confirm
      title="Delete endpoint"
      action="Delete endpoint"
      busy={remove.isPending}
      error={remove.error}
      onConfirm={() => remove.mutate()}
      onClose={onClose}
    >
      <span className="break-words">
        {endpoint.url} stops receiving webhooks, including those that are
        waiting for a retry. This cannot be undone. Its past deliveries stay in
        the log.
      </span>
    </Confirm>
  );
}
