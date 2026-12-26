import type { ReactNode } from 'react';
import { Deliveries } from './deliveries';

/** The list is in the layout, so it stays as it is while details change. */
export default function Layout({ children }: { children: ReactNode }) {
  return <Deliveries>{children}</Deliveries>;
}
