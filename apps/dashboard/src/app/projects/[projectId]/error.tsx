'use client';

import { Broken } from '@/components/states';

/** Inside the frame, so the other pages stay in reach. */
export default function ErrorPage({ retry }: { retry: () => void }) {
  return <Broken retry={retry} />;
}
