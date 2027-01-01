'use client';

import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { type ReactNode, useEffect } from 'react';
import { BACKDROP } from './overlays';

/** The pages that have no tab, where the window is too narrow for all. */
export function PhoneMenu({
  open,
  setOpen,
  closeClass,
  children,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  closeClass: string;
  children: ReactNode;
}) {
  useEffect(() => {
    // On a wide window the navigation is on the page itself.
    const wide = window.matchMedia('(min-width: 68.75rem)');
    const close = () => setOpen(false);
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, [setOpen]);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Backdrop className={BACKDROP} />
        <Dialog.Popup
          data-modal
          className="framed fixed inset-y-0 right-0 flex w-72 max-w-[85vw] flex-col gap-4 overflow-y-auto overscroll-contain px-3 py-2 transition-[translate] duration-300 ease-out outline-none starting:translate-x-full data-ending-style:translate-x-full data-ending-style:duration-[120ms] data-starting-style:translate-x-full"
        >
          <div className="flex min-h-10 items-center justify-between pl-2.5">
            <Dialog.Title className="headline text-section">
              More pages
            </Dialog.Title>
            <Dialog.Close aria-label="Close" className={closeClass}>
              <X aria-hidden />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
