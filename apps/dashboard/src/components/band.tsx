'use client';

import { type ReactNode, useEffect, useId, useRef } from 'react';
import { Button } from './ui';

/**
 * A form that adds something, directly below the heading of its page. What is
 * already there stays readable. Escape closes it, like a dialog.
 */
export function Band({
  title,
  drawing,
  onClose,
  children,
}: {
  title: string;
  drawing?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const band = ref.current!;
    band
      .querySelector<HTMLElement>('input:not([aria-hidden]), [role=combobox]')
      ?.focus({ preventScroll: true });
    band.scrollIntoView({ block: 'nearest' });
  }, []);
  return (
    <section
      ref={ref}
      data-band
      aria-labelledby={id}
      onKeyDown={({ key, target, currentTarget }) => {
        // An open list of choices is not inside, and closes by itself.
        if (key === 'Escape' && currentTarget.contains(target as Node)) {
          onClose();
        }
      }}
      className="appears framed bleeds -mt-8 mb-8 flex flex-wrap items-end justify-between gap-x-14 in-[.staged]:mt-0 lg:-mt-10 lg:mb-10 lg:in-[.staged]:mt-0"
    >
      <div className="max-w-lg min-w-0 flex-[1_1_20rem] py-8">
        <h2 id={id} className="mb-5 headline text-detail">
          {title}
        </h2>
        {children}
      </div>
      {drawing}
    </section>
  );
}

/** Opens a band. It is not there meanwhile, and gets the focus back. */
export function BandButton({
  isOpen,
  onOpen,
  kind = 'primary',
  children,
}: {
  isOpen: boolean;
  onOpen: () => void;
  kind?: 'primary' | 'secondary';
  children: string;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    const isLost = document.activeElement === document.body;
    if (wasOpen.current && !isOpen && isLost) ref.current?.focus();
    wasOpen.current = isOpen;
  }, [isOpen]);
  return (
    <Button ref={ref} kind={kind} hidden={isOpen} onClick={onOpen}>
      {children}
    </Button>
  );
}
