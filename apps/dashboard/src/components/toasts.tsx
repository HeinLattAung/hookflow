'use client';

import { Toast } from '@base-ui/react/toast';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import type { ReactNode } from 'react';

const manager = Toast.createToastManager();

/**
 * Says that something worked when the page itself does not show it. Errors
 * belong beside the thing that failed: use this only if that is gone.
 */
export const toast = (text: string, kind: 'done' | 'failed' = 'done') =>
  manager.add({
    title: text,
    type: kind,
    // A failure is read out at once and stays until it is closed.
    ...(kind === 'failed' && { priority: 'high', timeout: 0 }),
  });

export function Toasts({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider toastManager={manager}>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="fixed right-4 bottom-4 z-20 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2">
          <List />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

function List() {
  const { toasts } = Toast.useToastManager();
  return toasts.map((toast) => {
    const failed = toast.type === 'failed';
    const Icon = failed ? CircleAlert : CircleCheck;
    return (
      <Toast.Root
        key={toast.id}
        toast={toast}
        swipeDirection="right"
        className="floats translate-x-(--toast-swipe-movement-x) rounded-control"
      >
        <Toast.Content className="flex items-start gap-2.5 p-3">
          <Icon
            className={`mt-0.5 size-4.5 shrink-0 ${failed ? 'text-red' : 'text-soft'}`}
            aria-hidden
          />
          <Toast.Title
            render={<p />}
            className="min-w-0 flex-1 font-medium break-words"
          />
          <Toast.Close
            aria-label="Close"
            className="-m-1.5 grid size-9 shrink-0 place-items-center rounded-code hover:bg-tint pointer-coarse:size-11"
          >
            <X className="size-4.5" aria-hidden />
          </Toast.Close>
        </Toast.Content>
      </Toast.Root>
    );
  });
}
