import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { SHOWCASE } from '@/lib/showcase';
import { Providers } from './providers';

/**
 * For pages with live data, menus or dialogs. The first page and the sign-in
 * form do without the scripts for those.
 */
export async function AppLayout({ children }: { children: ReactNode }) {
  const nonce = SHOWCASE
    ? undefined
    : ((await headers()).get('X-Nonce') ?? undefined);
  return <Providers nonce={nonce}>{children}</Providers>;
}
