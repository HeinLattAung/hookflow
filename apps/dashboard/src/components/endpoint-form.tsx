'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { api, fieldError, otherError } from '@/lib/api';
import type { Endpoint } from '@/lib/types';
import { signsOf } from '@/lib/signs';
import { useEndpoints, useProject } from '@/lib/use-project';
import { Band } from './band';
import { Shop } from './drawings';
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
  inBand = false,
  onClose,
}: {
  endpoint?: Endpoint;
  /** On the page of the endpoints. Elsewhere it is a dialog. */
  inBand?: boolean;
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
  const form = (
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
  );
  return inBand ? (
    <Band
      title={title}
      onClose={onClose}
      drawing={<NewShop url={url.trim()} />}
    >
      {form}
    </Band>
  ) : (
    <Dialog title={title} onClose={onClose}>
      {form}
    </Dialog>
  );
}

/** How it is going to look on the street, while its address is typed. */
function NewShop({ url }: { url: string }) {
  const { data = [] } = useEndpoints();
  const sign = URL.canParse(url)
    ? signsOf([...data, { id: '', url }]).get('')
    : undefined;
  return (
    <Shop
      sign={sign || 'New shop'}
      number={data.length}
      isOpen
      className="h-52 max-md:hidden"
    />
  );
}
