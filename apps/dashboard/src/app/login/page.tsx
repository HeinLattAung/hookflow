import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import { AuthForm } from '@/components/auth-form';

export const metadata: Metadata = { title: 'Sign in' };

/** The blue band is the same in light and dark. */
export const viewport: Viewport = { themeColor: '#2a3f9f' };

export default function Page() {
  // The form reads where to go next from the URL, which only the browser knows.
  return (
    <Suspense>
      <AuthForm mode="login" />
    </Suspense>
  );
}
