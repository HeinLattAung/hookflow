'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { api, fieldError, otherError } from '@/lib/api';
import type { Endpoint } from '@/lib/types';
import { useProject } from '@/lib/use-project';
import { Field } from './forms';
import { Actions, Dialog, SecretDialog } from './overlays';
import { toast } from './toasts';
import { Button, Notice } from './ui';

/** Changes something about endpoints, then loads them again. */
export function useEndpointChange<T>(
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

/** Adds an endpoint, or changes the given one. */
export function EndpointForm({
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
  const save = useEndpointChange(
    (path) => {
      const types = [...new Set(events.split(/[\s,]+/).filter(Boolean))];
      const body = {
        url: url.trim(),
        description,
        subscribedEvents: types.length > 0 ? types : ['*'],
      };
      return endpoint
        ? api<{ secret?: string }>(`${path}/${endpoint.id}`, {
            method: 'PATCH',
            body,
          })
        : api<{ secret?: string }>(path, { method: 'POST', body });
    },
    // A new one shows its secret first.
    endpoint &&
      (() => {
        onClose();
        toast('Changes saved');
      }),
  );
  const title = endpoint ? 'Edit endpoint' : 'Add endpoint';
  if (save.data?.secret) {
    return (
      <SecretDialog
        title="Signing secret"
        secret={save.data.secret}
        onClose={onClose}
      >
        The endpoint is ready. Your receiver needs this secret to check that a
        webhook really comes from HookFlow.
      </SecretDialog>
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
          error={fieldError(save.error, 'url')}
          required
        />
        <Field
          label="Event types"
          placeholder="order.created, order.paid"
          hint="Separate them with commas. Leave it empty to receive all events."
          value={events}
          onChange={(event) => setEvents(event.target.value)}
          error={fieldError(save.error, 'subscribedEvents')}
        />
        <Field
          label="Description"
          maxLength={500}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <Notice error={otherError(save.error, 'url', 'subscribedEvents')} />
        <Actions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" kind="primary" busy={save.isPending}>
            {endpoint ? 'Save changes' : 'Add endpoint'}
          </Button>
        </Actions>
      </form>
    </Dialog>
  );
}
