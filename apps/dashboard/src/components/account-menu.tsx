'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { api, signOut } from '@/lib/api';
import type { User } from '@/lib/types';
import { Button, Notice } from './ui';

export function AccountMenu() {
  const user = useQuery({
    queryKey: ['me'],
    queryFn: () => api<User>('/v1/me'),
  });
  const leave = useMutation({
    mutationFn: signOut,
    // A full page load drops everything this user had in memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- see above
    onSuccess: () => window.location.assign('/login'),
  });
  return (
    <div className="flex min-w-0 items-center gap-3 text-sm">
      <Notice error={leave.error} />
      <span
        className="hidden truncate text-muted sm:inline"
        title={user.data?.email}
      >
        {user.data?.name}
      </span>
      <Button busy={leave.isPending} onClick={() => leave.mutate()}>
        Sign out
      </Button>
    </div>
  );
}
