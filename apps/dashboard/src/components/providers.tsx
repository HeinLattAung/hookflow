'use client';

import { CSPProvider } from '@base-ui/react/csp-provider';
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { type ReactNode, useEffect, useState } from 'react';
import { ApiError, onSignOut, SignedOutError } from '@/lib/api';
import { Toasts } from './toasts';

function goToLogin(): void {
  if (window.location.pathname === '/login') return;
  const { pathname, search } = window.location;
  // A full page load also drops everything the last user had in memory.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- see above
  window.location.assign(
    `/login?next=${encodeURIComponent(pathname + search)}`,
  );
}

const onError = (error: Error) => {
  if (error instanceof SignedOutError) goToLogin();
};

export function Providers({
  nonce,
  children,
}: {
  /** Allows the few styles that Base UI adds to the page. */
  nonce: string | undefined;
  children: ReactNode;
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({ onError }),
        mutationCache: new MutationCache({ onError }),
        defaultOptions: {
          // Otherwise a request waits in silence while the computer is offline.
          mutations: { networkMode: 'always' },
          queries: {
            networkMode: 'always',
            staleTime: 2000,
            // Trying again only helps if the API was unreachable or broken.
            retry: (count, error) =>
              count < 2 &&
              error instanceof ApiError &&
              (error.status === 0 || error.status >= 500),
          },
        },
      }),
  );
  useEffect(() => onSignOut(goToLogin), []);
  return (
    <QueryClientProvider client={client}>
      <CSPProvider nonce={nonce}>
        {children}
        <Toasts />
      </CSPProvider>
    </QueryClientProvider>
  );
}
