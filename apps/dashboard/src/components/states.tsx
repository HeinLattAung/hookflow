'use client';

import { RotateCw } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { Button, Loading, Notice } from './ui';

export interface Fetch {
  error: Error | null;
  isLoading: boolean;
  isFetching: boolean;
  refetch: () => unknown;
}

/** What a page shows while data is on its way, or when it did not arrive. */
export function Fetching({ query }: { query: Fetch }) {
  if (query.isLoading) return <Loading />;
  if (!query.error) return null;
  return (
    <div className="mb-6 space-y-3">
      <Notice error={query.error} />
      <Button busy={query.isFetching} onClick={() => void query.refetch()}>
        <RotateCw aria-hidden />
        Try again
      </Button>
    </div>
  );
}

/** The API answers 400 to an ID that is not a UUID. */
export const isMissing = (error: Error | null) =>
  error instanceof ApiError && [400, 403, 404].includes(error.status);
