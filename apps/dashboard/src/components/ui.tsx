'use client';

import { type UseInfiniteQueryResult } from '@tanstack/react-query';
import {
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { fullTime, relativeTime } from '@/lib/format';

const BUTTONS = {
  primary: 'bg-button text-white hover:brightness-110',
  secondary: 'border border-grey bg-surface hover:border-ink',
  danger: 'border border-grey bg-surface text-red-ink hover:border-red',
};

export function Button({
  kind = 'secondary',
  busy = false,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: keyof typeof BUTTONS;
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={busy || props.disabled}
      className={`rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap disabled:opacity-55 ${BUTTONS[kind]} ${className}`}
    />
  );
}

const INPUT =
  'w-full rounded-md border border-grey bg-surface px-3 py-1.5 placeholder:text-grey';

export function Field({
  label,
  hint,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...props}
        className={INPUT}
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: [value: string, text: string][];
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="max-w-64 rounded-md border border-grey bg-surface px-2 py-1.5 text-sm"
    >
      {options.map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </select>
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
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export const Panel = ({ children }: { children: ReactNode }) => (
  <section className="overflow-x-auto rounded-lg border border-line bg-surface">
    {children}
  </section>
);

export function Notice({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className="rounded-md bg-red-soft px-3 py-2 text-sm text-red-ink"
    >
      {error.message}
    </p>
  );
}

export function Empty({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      <div className="mx-auto mt-1 max-w-md text-muted">{children}</div>
    </div>
  );
}

/** Mount it to open it. Escape, Cancel and finishing all call onClose. */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="w-[min(30rem,calc(100vw-2rem))] rounded-xl bg-surface p-6"
    >
      <h2 id={titleId} className="mb-4 text-lg font-semibold">
        {title}
      </h2>
      {children}
    </dialog>
  );
}

/** Asks before something that cannot be undone or reaches many receivers. */
export function Confirm({
  title,
  action,
  kind = 'danger',
  busy,
  error,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  action: string;
  kind?: 'primary' | 'danger';
  busy: boolean;
  error: Error | null;
  onConfirm: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="space-y-4">
        <div className="text-muted">{children}</div>
        <Notice error={error} />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button kind={kind} busy={busy} onClick={onConfirm}>
            {action}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export function CopyButton({ text }: { text: string }) {
  const [label, setLabel] = useState('Copy');
  return (
    <Button
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => setLabel('Copied'),
          () => setLabel('Copying was blocked'),
        )
      }
    >
      {label}
    </Button>
  );
}

/** A key or secret that the API returns only once. */
export function OneTimeSecret({
  secret,
  onClose,
  children,
}: {
  secret: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="space-y-4">
      <p className="text-muted">{children}</p>
      <code className="block rounded-md bg-page p-3 text-sm break-all">
        {secret}
      </code>
      <p className="rounded-md bg-amber-soft px-3 py-2 text-sm text-amber-ink">
        Save it now. HookFlow will not show it again.
      </p>
      <div className="flex justify-end gap-2">
        <CopyButton text={secret} />
        <Button kind="primary" onClick={onClose}>
          Done
        </Button>
      </div>
    </div>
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
    <div className="border-t border-line p-3 text-center">
      <Button
        busy={query.isFetchingNextPage}
        onClick={() => void query.fetchNextPage()}
      >
        Show older
      </Button>
    </div>
  );
}
