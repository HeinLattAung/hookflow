'use client';

import { Logo } from '@/components/logo';
import { Broken } from '@/components/broken';

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto max-w-3xl space-y-10 px-4 py-10 sm:px-6">
      <Logo />
      <Broken retry={retry} />
    </main>
  );
}
