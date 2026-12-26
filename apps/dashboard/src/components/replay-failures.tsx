'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useEndpoints, useProject } from '@/lib/use-project';
import { Button, Dialog, Field, Notice, Select } from './ui';

/** Sends every failed delivery again that nobody has replayed yet. */
export function ReplayFailures({ endpointId = '' }: { endpointId?: string }) {
  const { projectId, path, can } = useProject();
  const endpoints = useEndpoints();
  const queries = useQueryClient();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [endpoint, setEndpoint] = useState(endpointId);
  const replay = useMutation({
    mutationFn: (body: object) =>
      api(`${path}/replays`, { method: 'POST', body }),
    onSuccess: async () => {
      await queries.invalidateQueries({ queryKey: [projectId, 'replays'] });
      setOpen(false);
      router.push(`/projects/${projectId}/replays`);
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
        Replay failures
      </Button>
      {open && (
        <Dialog title="Replay failures" onClose={() => setOpen(false)}>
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
            <p className="text-muted">
              Every failed delivery that was not replayed before is sent again.
              Fix the receiver first.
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
            <div className="flex justify-end gap-2">
              <Button onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" kind="primary" busy={replay.isPending}>
                Replay failures
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
