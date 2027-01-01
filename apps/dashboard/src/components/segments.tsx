'use client';

import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { useLayoutEffect, useRef } from 'react';
import { moveFrom } from '@/lib/motion';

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
  const edge = useRef<HTMLSpanElement>(null);
  const last = useRef<number>(undefined);
  useLayoutEffect(() => {
    const place = edge.current?.parentElement?.offsetLeft;
    if (edge.current && place !== undefined && last.current !== undefined) {
      moveFrom(edge.current, { x: last.current - place });
    }
    last.current = place;
  }, [value]);
  return (
    <ToggleGroup
      aria-label={label}
      // Base UI takes an empty value for none, so each gets a first character.
      value={[`=${value}`]}
      // Pressing the chosen one again would leave nothing chosen.
      onValueChange={([next]) => next !== undefined && onChange(next.slice(1))}
      className="flex gap-0.5"
    >
      {options.map(([option, text]) => (
        <Toggle
          key={option}
          value={`=${option}`}
          className="presses relative min-h-9 rounded-control border border-transparent px-3 text-small whitespace-nowrap hover:bg-tint data-pressed:font-medium pointer-coarse:min-h-11"
        >
          {text}
          {option === value && (
            <span
              ref={edge}
              aria-hidden
              className="absolute -inset-px rounded-control border border-control"
            />
          )}
        </Toggle>
      ))}
    </ToggleGroup>
  );
}
