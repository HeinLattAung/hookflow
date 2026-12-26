import type { Metadata } from 'next';
import { Parts } from './parts';

/** Needs no account and holds only sample data. Nothing links to it. */
export const metadata: Metadata = {
  title: 'Design parts',
  robots: { index: false },
};

export default function Page() {
  return <Parts />;
}
