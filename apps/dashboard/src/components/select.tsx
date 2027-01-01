'use client';

import { Select as BaseSelect } from '@base-ui/react/select';
import { Check, ChevronDown } from 'lucide-react';
import { CONTROL, LABEL } from './forms';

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
            <ChevronDown className="turns size-4.5 text-soft" aria-hidden />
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
          <BaseSelect.Popup className="floats pops max-h-(--available-height) max-w-[min(32rem,var(--available-width))] min-w-(--anchor-width) origin-(--transform-origin) overflow-y-auto rounded-control p-1 outline-none">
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
