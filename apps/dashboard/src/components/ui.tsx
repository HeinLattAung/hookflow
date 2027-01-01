'use client';

import { type UseInfiniteQueryResult } from '@tanstack/react-query';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import {
  type ButtonHTMLAttributes,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useState,
} from 'react';
import { fullTime, relativeTime } from '@/lib/format';

// In high contrast mode, the transparent edge is all that shows a button.
const BUTTONS = {
  /** One for each screen. */
  primary:
    'border border-transparent bg-action text-on-action hover:opacity-90',
  secondary: 'border border-control hover:bg-tint',
  /** Only to confirm something that cannot be undone. */
  danger: 'border border-transparent bg-red text-on-action hover:opacity-90',
};

const BUTTON =
  'presses relative inline-flex min-h-9 items-center justify-center gap-2 rounded-control px-3.5 py-1.5 text-small font-medium whitespace-nowrap disabled:cursor-not-allowed pointer-coarse:min-h-11 [&_svg]:size-4.5 [&_svg]:shrink-0';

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
          className={`appears absolute inset-0 grid place-items-center ${kind === 'secondary' ? 'text-ink' : 'text-on-action'}`}
        >
          <LoaderCircle className="animate-spin" aria-hidden />
        </span>
      )}
    </button>
  );
}

export function Heading({
  title,
  children,
}: {
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-title-phone font-semibold sm:text-title">{title}</h1>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

/**
 * Holds a table or a list. It reaches a little over the page's edge, so that
 * the text of its rows stands exactly under the headings.
 */
export const Panel = ({ children }: { children: ReactNode }) => (
  <section className="-mx-3 overflow-x-auto">{children}</section>
);

/** Data exactly as it was sent or received. */
export function Code({ children }: { children: ReactNode }) {
  const [scrolls, setScrolls] = useState(false);
  // Long data is a stop for the keyboard, or it could not be scrolled there.
  const measure = useCallback((element: HTMLPreElement) => {
    const update = () =>
      setScrolls(element.scrollHeight > element.clientHeight);
    const sizes = new ResizeObserver(update);
    sizes.observe(element);
    sizes.observe(element.firstElementChild!);
    return () => sizes.disconnect();
  }, []);
  return (
    <pre
      ref={measure}
      {...(scrolls && { tabIndex: 0, role: 'group', 'aria-label': 'Data' })}
      className="max-h-[36rem] overflow-auto rounded-code bg-tint p-4 [overflow-wrap:anywhere] whitespace-pre-wrap"
    >
      <code className="block">{children}</code>
    </pre>
  );
}

/** Names and values. The parent must be a container, for its width. */
export const Facts = ({ children }: { children: ReactNode }) => (
  <dl className="grid gap-x-6 gap-y-0.5 @min-[35rem]:grid-cols-[max-content_1fr] @min-[35rem]:gap-y-2 [&_dt]:text-soft">
    {children}
  </dl>
);

export const Fact = ({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) => (
  <div className="contents">
    <dt>{name}</dt>
    <dd className="min-w-0 [overflow-wrap:anywhere] @max-[35rem]:mb-3">
      {children}
    </dd>
  </div>
);

export function Notice({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className="enters flex gap-2.5 rounded-code bg-red-tint px-3 py-2.5 text-small text-red"
    >
      <CircleAlert className="size-4.5 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{error.message}</span>
    </p>
  );
}

/** Says what belongs here. `action` is the one next step, if there is one. */
export function Empty({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="border-y border-line px-3 py-10">
      <p className="font-medium">{title}</p>
      <div className="mt-1 max-w-prose text-soft">{children}</div>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** The shape of a list that is still on its way. */
export function Loading({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" className="appears-late -mx-3">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="flex h-11 items-center gap-8 border-t px-3 border-line"
        >
          <span className="h-3 w-1/4 rounded-code bg-line" />
          <span className="h-3 w-1/6 rounded-code bg-tint" />
          <span className="ml-auto h-3 w-20 rounded-code bg-tint" />
        </div>
      ))}
    </div>
  );
}

export function CopyButton({
  text,
  children = 'Copy',
  kind,
  onCopied,
  ref,
}: {
  text: string;
  /** What it copies, where that is not plain to see. */
  children?: string;
  kind?: keyof typeof BUTTONS;
  onCopied?: () => void;
  ref?: Ref<HTMLButtonElement>;
}) {
  const [label, setLabel] = useState(children);
  return (
    <Button
      ref={ref}
      kind={kind}
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => {
            setLabel('Copied');
            onCopied?.();
          },
          () => setLabel('Copying was blocked'),
        )
      }
    >
      <span aria-live="polite">
        {/* Its own element for each word, so that a new one fades in. */}
        <span key={label} className={label === children ? '' : 'appears'}>
          {label}
        </span>
      </span>
    </Button>
  );
}

export function Time({ value }: { value: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <time
      dateTime={value}
      title={fullTime(value)}
      className="whitespace-nowrap"
    >
      {relativeTime(value, now)}
    </time>
  );
}

export function LoadMore({
  query,
}: {
  query: Pick<
    UseInfiniteQueryResult,
    'hasNextPage' | 'isFetchingNextPage' | 'fetchNextPage'
  >;
}) {
  if (!query.hasNextPage) return null;
  return (
    <div className="border-t border-line p-3">
      <Button
        busy={query.isFetchingNextPage}
        onClick={() => void query.fetchNextPage()}
      >
        Show older
      </Button>
    </div>
  );
}
