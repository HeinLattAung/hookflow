'use client';

import { RotateCw } from 'lucide-react';
import Link from 'next/link';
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

/** In place of a whole page that is not there. */
export const Missing = ({
  title,
  children,
  href,
  link,
  inside = false,
}: {
  title: string;
  children: string;
  href: string;
  link: string;
  /** Beside a list, which has the title of the page. */
  inside?: boolean;
}) => (
  <div className="max-w-prose">
    {inside ? (
      <h2 className="text-title-phone font-semibold">{title}</h2>
    ) : (
      <h1 className="text-title-phone font-semibold sm:text-title">{title}</h1>
    )}
    <p className="mt-2 mb-6 text-soft">{children}</p>
    <Link href={href} className="tap font-medium underline">
      {link}
    </Link>
  </div>
);

/** In place of a page that stopped with an error of our own. */
export const Broken = ({ retry }: { retry: () => void }) => (
  <div role="alert" className="max-w-prose">
    <h1 className="text-title-phone font-semibold sm:text-title">
      This page stopped working
    </h1>
    <p className="mt-2 mb-6 text-soft">
      Something in the dashboard broke. Your webhooks are not affected: they are
      sent by another part of HookFlow.
    </p>
    <Button kind="primary" onClick={retry}>
      Try again
    </Button>
  </div>
);
