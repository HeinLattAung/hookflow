'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Cell, Row, Table } from '@/components/table';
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
  Time,
} from '@/components/ui';
import { api } from '@/lib/api';
import type { ApiKey } from '@/lib/types';
import { useProject } from '@/lib/use-project';

export function ApiKeys() {
  const { projectId, path, can, role } = useProject();
  const queries = useQueryClient();
  const queryKey = [projectId, 'api-keys'];
  const refresh = () => queries.invalidateQueries({ queryKey });
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);
  const canManage = can('admin');
  const keys = useQuery({
    queryKey,
    queryFn: () => api<ApiKey[]>(`${path}/api-keys`),
    enabled: canManage,
  });
  const create = useMutation({
    mutationFn: (name: string) =>
      api<{ key: string }>(`${path}/api-keys`, {
        method: 'POST',
        body: { name },
      }),
    onSuccess: refresh,
  });
  const revoke = useMutation({
    mutationFn: (id: string) =>
      api(`${path}/api-keys/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await refresh();
      setRevoking(null);
    },
  });
  const closeCreate = () => {
    setCreating(false);
    create.reset(); // forget the key
  };
  return (
    <>
      <Heading title="API keys">
        {canManage && (
          <Button kind="primary" onClick={() => setCreating(true)}>
            Create API key
          </Button>
        )}
      </Heading>
      <Notice error={keys.error} />
      {role && !canManage && (
        <p className="text-muted">Only admins and owners can see API keys.</p>
      )}
      {keys.data && (
        <Panel>
          {keys.data.length === 0 ? (
            <Empty title="No API keys yet">
              Your server needs one to send events.
            </Empty>
          ) : (
            <Table columns={['Name', 'Key', 'Created', 'Last used', '']}>
              {keys.data.map((key) => (
                <Row key={key.id}>
                  <Cell className="font-medium">{key.name}</Cell>
                  <Cell className="text-muted">{key.prefix}…</Cell>
                  <Cell className="text-muted">
                    <Time value={key.createdAt} />
                  </Cell>
                  <Cell className="text-muted">
                    {key.lastUsedAt ? <Time value={key.lastUsedAt} /> : 'Never'}
                  </Cell>
                  <Cell className="text-end">
                    {key.revokedAt ? (
                      <span className="text-muted">Revoked</span>
                    ) : (
                      <Button
                        kind="danger"
                        onClick={() => {
                          revoke.reset();
                          setRevoking(key);
                        }}
                      >
                        Revoke
                      </Button>
                    )}
                  </Cell>
                </Row>
              ))}
            </Table>
          )}
        </Panel>
      )}
      {creating && (
        <Dialog
          title={create.data ? 'Your new API key' : 'Create API key'}
          onClose={closeCreate}
        >
          {create.data ? (
            <OneTimeSecret secret={create.data.key} onClose={closeCreate}>
              Anyone with this key can send events to this project. Keep it on
              your server.
            </OneTimeSecret>
          ) : (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                create.mutate(String(form.get('name')));
              }}
            >
              <Field
                label="Name"
                name="name"
                placeholder="Production server"
                maxLength={100}
                required
              />
              <Notice error={create.error} />
              <div className="flex justify-end gap-2">
                <Button onClick={closeCreate}>Cancel</Button>
                <Button type="submit" kind="primary" busy={create.isPending}>
                  Create API key
                </Button>
              </div>
            </form>
          )}
        </Dialog>
      )}
      {revoking && (
        <Confirm
          title="Revoke API key"
          action="Revoke API key"
          busy={revoke.isPending}
          error={revoke.error}
          onConfirm={() => revoke.mutate(revoking.id)}
          onClose={() => setRevoking(null)}
        >
          Servers that use “{revoking.name}” can no longer send events. This
          cannot be undone.
        </Confirm>
      )}
    </>
  );
}
