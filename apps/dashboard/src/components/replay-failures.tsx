'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useEndpoints, useProject } from '@/lib/use-project';
import { Band } from './band';
import { Field } from './forms';
import { Select } from './select';
import { Actions, Dialog } from './overlays';
import { toast } from './toasts';
import { Button, Notice } from './ui';

/** Opens the form that sends failures again, in a dialog. */
export function ReplayFailures({
  endpointId,
  text = 'Send failures again',
}: {
  endpointId?: string;
  text?: string;
}) {
  const { can } = useProject();
  const [open, setOpen] = useState(false);
  if (!can('developer')) return null;
  return (
    <>
      <Button onClick={() => setOpen(true)}>{text}</Button>
      {open && (
        <ReplayForm endpointId={endpointId} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

/** Sends every failed delivery again that nobody has replayed yet. */
export function ReplayForm({
  endpointId = '',
  inBand = false,
  onClose,
}: {
  endpointId?: string;
  /** On the page of the replays, which also shows the result. */
  inBand?: boolean;
  onClose: () => void;
}) {
  const { projectId, path } = useProject();
  const endpoints = useEndpoints();
  const queries = useQueryClient();
  const [endpoint, setEndpoint] = useState(endpointId);
  const replay = useMutation({
    mutationFn: (body: object) =>
      api(`${path}/replays`, { method: 'POST', body }),
    onSuccess: async () => {
      void queries.invalidateQueries({ queryKey: [projectId, 'analytics'] });
      // Not the lists of deliveries: the worker needs a moment to add them.
      await queries.invalidateQueries({ queryKey: [projectId, 'replays'] });
      onClose();
      if (!inBand) {
        toast('The failures are being sent again. Replays shows how it goes.');
      }
    },
  });
  const Box = inBand ? Band : Dialog;
  return (
    <Box title="Send failures again" onClose={onClose}>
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
          Every failed delivery that was not sent again yet is sent now. Fix the
          receiver first.
        </p>
        <Select
          label="Endpoint"
          value={endpoint}
          onChange={setEndpoint}
          options={[
            ['', 'All endpoints'],
            ...(endpoints.data ?? []).map(({ id, url }): [string, string] => [
              id,
              url,
            ]),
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
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" kind="primary" busy={replay.isPending}>
            Send failures again
          </Button>
        </Actions>
      </form>
    </Box>
  );
}
