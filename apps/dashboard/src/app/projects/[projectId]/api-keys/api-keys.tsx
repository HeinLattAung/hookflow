'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { ApiKeyForm } from '@/components/api-key-form';
import { BandButton } from '@/components/band';
import { Confirm } from '@/components/overlays';
import { Keys } from '@/components/page-drawings';
import { Lead, PageTop } from '@/components/page-top';
import { Fetching } from '@/components/states';
import { Button, Empty, Panel, Time } from '@/components/ui';
import { api } from '@/lib/api';
import type { ApiKey } from '@/lib/types';
import { useFilters } from '@/lib/use-filters';
import { useApiKeys, useProject } from '@/lib/use-project';

export function ApiKeys() {
  const { projectId, path, can } = useProject();
  const queries = useQueryClient();
  const queryKey = [projectId, 'api-keys'];
  const refresh = () => queries.invalidateQueries({ queryKey });
  // In the URL, so that the command menu can open the form too.
  const { filters, set } = useFilters('new');
  const [revoking, setRevoking] = useState<ApiKey | null>(null);
  const canManage = can('admin');
  const keys = useApiKeys();
  const revoke = useMutation({
    mutationFn: (id: string) =>
      api(`${path}/api-keys/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await refresh();
      setRevoking(null);
    },
  });
  const isEmpty = keys.data?.length === 0;
  // By the time of the answer, because rendering must not read the clock.
  const isActive = ({ revokedAt, expiresAt }: ApiKey) =>
    !revokedAt && !(expiresAt && Date.parse(expiresAt) <= keys.dataUpdatedAt);
  const active = (keys.data ?? []).filter(isActive);
  const ended = (keys.data ?? []).filter((key) => !isActive(key));
  const isAdding = canManage && !!filters.new;
  return (
    <>
      <PageTop
        title="API keys"
        action={
          canManage && (
            <BandButton isOpen={isAdding} onOpen={() => set('new', 'true')}>
              Create API key
            </BandButton>
          )
        }
        drawing={<Keys />}
      >
        <Lead>Your server shows a key with every event it hands in.</Lead>
      </PageTop>
      {isAdding && <ApiKeyForm inBand onClose={() => set('new', '')} />}
      <Fetching query={keys} />
      {isEmpty && (
        <Panel>
          <Empty title="No API keys yet">
            Your server needs one to send events.{' '}
            {!canManage && 'An admin or owner can create it.'}
          </Empty>
        </Panel>
      )}
      {active.length > 0 && (
        <KeyList>
          {active.map((key) => (
            <Item key={key.id} item={key} isActive>
              {canManage && (
                <Button
                  aria-label={`Revoke ${key.name}`}
                  onClick={() => {
                    revoke.reset();
                    setRevoking(key);
                  }}
                >
                  Revoke
                </Button>
              )}
            </Item>
          ))}
        </KeyList>
      )}
      {!isEmpty && keys.data && active.length === 0 && (
        <p className="text-soft">
          No key works now, so your server cannot send events.
        </p>
      )}
      {ended.length > 0 && (
        <details className="mt-8">
          <summary className="w-fit cursor-pointer py-1 font-semibold pointer-coarse:py-2.5">
            {ended.length} revoked or expired
          </summary>
          <div className="mt-3">
            <KeyList>
              {ended.map((key) => (
                <Item key={key.id} item={key} />
              ))}
            </KeyList>
          </div>
        </details>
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

const KeyList = ({ children }: { children: ReactNode }) => (
  <div className="max-w-5xl">
    <Panel>
      <ul className="divide-y divide-line border-y border-line">{children}</ul>
    </Panel>
  </div>
);

function Item({
  item,
  isActive,
  children,
}: {
  item: ApiKey;
  isActive?: boolean;
  children?: ReactNode;
}) {
  const { name, prefix, createdAt, lastUsedAt, expiresAt, revokedAt } = item;
  return (
    <li className="flex items-center justify-between gap-4 px-3 py-4">
      <div className="min-w-0">
        <p className="flex flex-wrap items-baseline gap-x-3">
          <span className="font-semibold [overflow-wrap:anywhere]">{name}</span>
          <code className="text-soft">{prefix}…</code>
        </p>
        <p className="mt-0.5 flex flex-wrap gap-x-4 text-small text-soft">
          <span>
            Created <Time value={createdAt} />
          </span>
          <span>
            {lastUsedAt ? (
              <>
                Last used <Time value={lastUsedAt} />
              </>
            ) : (
              'Never used'
            )}
          </span>
          {revokedAt ? (
            <span>
              Revoked <Time value={revokedAt} />
            </span>
          ) : (
            expiresAt && (
              <span>
                {isActive ? 'Expires' : 'Expired'} <Time value={expiresAt} />
              </span>
            )
          )}
        </p>
      </div>
      {children}
    </li>
  );
}
