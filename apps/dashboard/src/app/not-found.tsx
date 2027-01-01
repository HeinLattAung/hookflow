import type { Metadata } from 'next';
import { Logo } from '@/components/logo';
import { Missing } from '@/components/missing';
import { SHOWCASE } from '@/lib/showcase';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <main className="mx-auto max-w-3xl space-y-10 px-4 py-10 sm:px-6">
      <Logo />
      <Missing
        title="This page does not exist"
        href={SHOWCASE ? '/' : '/projects'}
        link={SHOWCASE ? 'Go to the first page' : 'See your projects'}
      >
        The address may be old or mistyped.
      </Missing>
    </main>
  );
}
