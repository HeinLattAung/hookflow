'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useEndpoints, useProject } from '@/lib/use-project';
import { Field } from './forms';
import { Select } from './select';
import { Actions, Dialog } from './overlays';
import { toast } from './toasts';
import { Button, Notice } from './ui';

/** Sends every failed delivery again that nobody has replayed yet. */
export function ReplayFailures({
  endpointId = '',
  text = 'Send failures again',
}: {
  endpointId?: string;
  text?: string;
}) {
  const { projectId, path, can } = useProject();
  const endpoints = useEndpoints();
  const queries = useQueryClient();
  const [open, setOpen] = useState(false);
  const [endpoint, setEndpoint] = useState(endpointId);
  const replay = useMutation({
    mutationFn: (body: object) =>
      api(`${path}/replays`, { method: 'POST', body }),
    onSuccess: async () => {
      // Not the lists of deliveries: the worker needs a moment to add them.
      await queries.invalidateQueries({ queryKey: [projectId, 'replays'] });
      setOpen(false);
      toast('The failures are being sent again. Replays shows how it goes.');
    },
  });
  if (!can('developer')) return null;
  return (
    <>
      <Button
        onClick={() => {
          replay.reset();
          setEndpoint(endpointId);
          setOpen(true);
        }}
      >
        {text}
      </Button>
      {open && (
        <Dialog title="Send failures again" onClose={() => setOpen(false)}>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const eventType = String(
                new FormData(event.currentTarget).get('eventType'),
              ).trim();
              replay.mutate({
                ...(endpoint && { endpointId: endpoint }),
                ...(eventType && { eventType }),
              });
            }}
          >
            <p className="text-soft">
              Every failed delivery that was not sent again yet is sent now. Fix
              the receiver first.
            </p>
            <Select
              label="Endpoint"
              value={endpoint}
              onChange={setEndpoint}
              options={[
                ['', 'All endpoints'],
                ...(endpoints.data ?? []).map(
                  ({ id, url }): [string, string] => [id, url],
                ),
              ]}
            />
            <Field
              label="Event type"
              name="eventType"
              placeholder="order.created"
              hint="Leave it empty for all event types."
            />
            <Notice error={replay.error} />
            <Actions>
              <Button onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" kind="primary" busy={replay.isPending}>
                Send failures again
              </Button>
            </Actions>
          </form>
        </Dialog>
      )}
    </>
  );
}
