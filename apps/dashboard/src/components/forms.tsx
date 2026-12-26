'use client';

import { Select as BaseSelect } from '@base-ui/react/select';
import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { Check, ChevronDown, CircleAlert } from 'lucide-react';
import { type InputHTMLAttributes, type ReactNode, useId } from 'react';

const CONTROL =
  'min-h-9 rounded-control border border-control bg-ground text-body disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11 pointer-coarse:text-field';
const INPUT = `${CONTROL} w-full px-3 py-1.5 placeholder:text-soft read-only:bg-tint aria-invalid:border-red`;
const LABEL = 'mb-1.5 block text-small font-medium';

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
  return (
    <div>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : LABEL}>
        {label}
      </label>
      <input
        id={id}
        aria-describedby={note ? `${id}-note` : undefined}
        aria-invalid={error ? true : undefined}
        {...props}
        className={INPUT}
      />
      {note && (
        <p
          id={`${id}-note`}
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
          className="pointer-events-none relative size-3.5 text-on-action opacity-0 peer-checked:opacity-100"
          strokeWidth={3}
          aria-hidden
        />
      </span>
      {children}
    </label>
  );
}

export function Select({
  label,
  hideLabel = false,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  hideLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  options: [value: string, text: string][];
  disabled?: boolean;
}) {
  return (
    <BaseSelect.Root
      value={value}
      onValueChange={(next) => next !== null && onChange(next)}
      items={options.map(([value, label]) => ({ value, label }))}
      disabled={disabled}
      modal={false}
    >
      <div className="min-w-0">
        <BaseSelect.Label className={hideLabel ? 'sr-only' : LABEL}>
          {label}
        </BaseSelect.Label>
        <BaseSelect.Trigger
          className={`${CONTROL} flex max-w-full items-center justify-between gap-2 py-1.5 pr-2.5 pl-3 text-start hover:bg-tint ${hideLabel ? 'sm:max-w-64' : 'w-full'}`}
        >
          <BaseSelect.Value className="truncate" />
          <BaseSelect.Icon>
            <ChevronDown className="size-4.5 text-soft" aria-hidden />
          </BaseSelect.Icon>
        </BaseSelect.Trigger>
      </div>
      <BaseSelect.Portal>
        <BaseSelect.Positioner
          className="z-10 outline-none"
          sideOffset={4}
          align="start"
          alignItemWithTrigger={false}
        >
          <BaseSelect.Popup className="floats max-h-(--available-height) max-w-[min(32rem,var(--available-width))] min-w-(--anchor-width) origin-(--transform-origin) overflow-y-auto rounded-control p-1 outline-none">
            <BaseSelect.List>
              {options.map(([value, text]) => (
                <BaseSelect.Item
                  key={value}
                  value={value}
                  className="grid min-h-9 cursor-default grid-cols-[1.125rem_1fr] items-center gap-2 rounded-code py-1.5 pr-4 pl-2 outline-none select-none data-highlighted:bg-picked pointer-coarse:min-h-11"
                >
                  <BaseSelect.ItemIndicator>
                    <Check className="size-4.5" aria-hidden />
                  </BaseSelect.ItemIndicator>
                  <BaseSelect.ItemText className="col-start-2 [overflow-wrap:anywhere]">
                    {text}
                  </BaseSelect.ItemText>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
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

/** Two to four short choices that are all worth seeing. */
export function Segments({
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
    <ToggleGroup
      aria-label={label}
      // Base UI takes an empty value for none, so each gets a first character.
      value={[`=${value}`]}
      // Pressing the chosen one again would leave nothing chosen.
      onValueChange={([next]) => next !== undefined && onChange(next.slice(1))}
      className="flex gap-0.5"
    >
      {options.map(([value, text]) => (
        <Toggle
          key={value}
          value={`=${value}`}
          className="min-h-9 rounded-control border border-transparent px-3 text-small whitespace-nowrap hover:bg-tint data-pressed:border-control data-pressed:font-medium pointer-coarse:min-h-11"
        >
          {text}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}
