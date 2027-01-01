'use client';

// On their own, because the error pages need nothing else of ui.tsx.
import { LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';

// In high contrast mode, the transparent edge is all that shows a button.
const BUTTONS = {
  /** One for each screen. */
  primary:
    'min-h-12 border-transparent bg-action text-on-action hover:opacity-90',
  secondary: 'min-h-11 border-edge bg-ground text-ink hover:bg-tint',
  /** Only to confirm something that cannot be undone. */
  danger: 'min-h-12 border-transparent bg-red text-on-mark hover:opacity-90',
};

const SPINNERS = {
  primary: 'text-on-action',
  secondary: 'text-ink',
  danger: 'text-on-mark',
};

const BUTTON =
  'presses relative inline-flex items-center justify-center gap-2 rounded-control border-[2.5px] px-4 py-1.5 text-body font-semibold whitespace-nowrap disabled:cursor-not-allowed [&_svg]:size-4.5 [&_svg]:shrink-0';

/** Looks like a button, but leads to a page. */
export const ButtonLink = ({
  kind = 'secondary',
  href,
  children,
}: {
  kind?: keyof typeof BUTTONS;
  href: string;
  children: ReactNode;
}) => (
  <Link href={href} className={`${BUTTON} ${BUTTONS[kind]}`}>
    {children}
  </Link>
);

export function Button({
  kind = 'secondary',
  busy = false,
  className = '',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: keyof typeof BUTTONS;
  busy?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={busy || props.disabled}
      aria-busy={busy || undefined}
      className={`${BUTTON} ${busy ? '' : 'disabled:opacity-50'} ${BUTTONS[kind]} ${className}`}
    >
      {/* The hidden text keeps the width and the name of the button. */}
      <span className={`contents ${busy ? 'text-transparent' : ''}`}>
        {children}
      </span>
      {busy && (
        <span
          className={`appears absolute inset-0 grid place-items-center ${SPINNERS[kind]}`}
        >
          <LoaderCircle className="animate-spin" aria-hidden />
        </span>
      )}
    </button>
  );
}
