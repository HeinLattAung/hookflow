'use client';

import { Button } from './button';

/** In place of a page that stopped with an error of our own. */
export const Broken = ({ retry }: { retry: () => void }) => (
  <div role="alert" className="max-w-prose">
    <h1 className="headline text-title">This page stopped working</h1>
    <p className="mt-2 mb-6 text-soft">
      Something in the dashboard broke. Your webhooks are not affected: they are
      sent by another part of HookFlow.
    </p>
    <Button kind="primary" onClick={retry}>
      Try again
    </Button>
  </div>
);
