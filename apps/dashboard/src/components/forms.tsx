'use client';

import { Check, CircleAlert } from 'lucide-react';
import {
  type InputHTMLAttributes,
  type ReactNode,
  useEffect,
  useId,
  useRef,
} from 'react';

export const CONTROL =
  'min-h-9 rounded-control border border-control bg-ground text-body disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11 pointer-coarse:text-field';
const INPUT = `${CONTROL} w-full px-3 py-1.5 placeholder:text-soft read-only:bg-tint aria-invalid:border-red`;
export const LABEL = 'mb-1.5 block text-small font-medium';

export function Field({
  label,
  hideLabel = false,
  hint,
  error,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> & {
  label: string;
  /** Only where the place makes the meaning clear, for example in a filter. */
  hideLabel?: boolean;
  hint?: string;
  /** What is wrong and how to fix it. Takes the place of the hint. */
  error?: string;
}) {
  const id = useId();
  const note = error ?? hint;
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // The first wrong field of a form is where the reader goes on.
    const { current } = input;
    const first = current?.form?.querySelector('[aria-invalid=true]');
    if (error && first === current) current?.focus();
  }, [error]);
  return (
    <div>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : LABEL}>
        {label}
      </label>
      <input
        ref={input}
        id={id}
        aria-describedby={note ? `${id}-note` : undefined}
        aria-invalid={error ? true : undefined}
        {...props}
        className={INPUT}
      />
      {note && (
        <p
          id={`${id}-note`}
          role={error && 'alert'}
          className={`mt-1.5 flex gap-1.5 text-small ${error ? 'text-red' : 'text-soft'}`}
        >
          {error && (
            <CircleAlert className="mt-px size-4.5 shrink-0" aria-hidden />
          )}
          {note}
        </p>
      )}
    </div>
  );
}

export function Checkbox({
  children,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'type'> & {
  children: ReactNode;
}) {
  return (
    <label className="inline-flex min-h-9 items-center gap-2.5 has-disabled:opacity-50 pointer-coarse:min-h-11">
      <span className="relative grid size-4.5 shrink-0 place-items-center">
        <input
          type="checkbox"
          {...props}
          className="peer absolute inset-0 appearance-none rounded-code border border-control bg-ground checked:border-action checked:bg-action"
        />
        <Check
          className="pointer-events-none relative size-3.5 scale-50 text-on-action opacity-0 transition-[opacity,scale] duration-150 ease-out peer-checked:scale-100 peer-checked:opacity-100"
          strokeWidth={3}
          aria-hidden
        />
      </span>
      {children}
    </label>
  );
}

/** One of a few choices that need a sentence each. */
export function Choices<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; name: string; text: string }[];
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className={LABEL}>{label}</legend>
      <div className="space-y-1">
        {options.map((option) => (
          <label
            key={option.value}
            className="-mx-2 grid min-h-11 grid-cols-[1.125rem_1fr] items-start gap-x-2.5 rounded-control px-2 py-1.5 hover:bg-tint"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              aria-describedby={`${name}-${option.value}`}
              aria-label={option.name}
              className="mt-0.5 size-4.5 appearance-none rounded-full border border-control bg-ground checked:border-5 checked:border-action"
            />
            <span>
              <span className="font-medium">{option.name}</span>
              <span
                id={`${name}-${option.value}`}
                className="block text-small text-soft"
              >
                {option.text}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
