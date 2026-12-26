'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useProject } from '@/lib/use-project';
import { Field, Select } from './forms';
import { Actions, Dialog, SecretDialog } from './overlays';
import { Button, Notice } from './ui';

const DAY = 24 * 60 * 60 * 1000;

/** Creates a key and shows it once. Closing it forgets the key. */
export function ApiKeyForm({ onClose }: { onClose: () => void }) {
  const { projectId, path } = useProject();
  const queries = useQueryClient();
  const [days, setDays] = useState('');
  const create = useMutation({
    mutationFn: (name: string) =>
      api<{ key: string }>(`${path}/api-keys`, {
        method: 'POST',
        body: {
          name,
          ...(days && {
            expiresAt: new Date(Date.now() + Number(days) * DAY).toISOString(),
          }),
        },
      }),
    onSuccess: () =>
      queries.invalidateQueries({ queryKey: [projectId, 'api-keys'] }),
  });
  if (create.data) {
    return (
      <SecretDialog
        title="Your new API key"
        secret={create.data.key}
        onClose={onClose}
      >
        Anyone with this key can send events to this project. Keep it on your
        server, never in a browser or an app.
      </SecretDialog>
    );
  }
  return (
    <Dialog title="Create API key" onClose={onClose}>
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
          hint="Where the key is used, so that you know later which one to revoke."
          maxLength={100}
          required
        />
        <Select
          label="Expires"
          value={days}
          onChange={setDays}
          options={[
            ['', 'Never'],
            ['30', 'In 30 days'],
            ['90', 'In 90 days'],
            ['365', 'In a year'],
          ]}
        />
        <Notice error={create.error} />
        <Actions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" kind="primary" busy={create.isPending}>
            Create API key
          </Button>
        </Actions>
      </form>
    </Dialog>
  );
}
