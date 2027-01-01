'use client';

import { later } from './later';

const load = () => import('./toast-list');

/** The place where they appear. */
export const Toasts = later(() => load().then(({ ToastList }) => ToastList));

/**
 * Says that something worked when the page itself does not show it. Errors
 * belong beside the thing that failed: use this only if that is gone.
 */
export const toast = (text: string, kind: 'done' | 'failed' = 'done') =>
  void load().then(({ manager }) =>
    manager.add({
      title: text,
      type: kind,
      // A failure is read out at once and stays until it is closed.
      ...(kind === 'failed' && { priority: 'high', timeout: 0 }),
    }),
  );
