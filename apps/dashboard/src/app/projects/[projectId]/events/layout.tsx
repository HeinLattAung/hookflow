import type { ReactNode } from 'react';
import { Events } from './events';

/** The list is in the layout, so it stays as it is while details change. */
export default function Layout({ children }: { children: ReactNode }) {
  return <Events>{children}</Events>;
}
