import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { startTransition, useOptimistic } from 'react';

/** Filters live in the URL, so a filtered page can be reloaded and shared. */
export function useFilters<K extends string>(...names: K[]) {
  const router = useRouter();
  const pathname = usePathname();
  // Shows a change at once. Otherwise a checkbox jumps back until the URL follows.
  const [search, setSearch] = useOptimistic(useSearchParams().toString());
  const current = new URLSearchParams(search);
  const filters = Object.fromEntries(
    names.map((name) => [name, current.get(name) ?? '']),
  ) as Record<K, string>;
  const change = (changes: Partial<Record<K, string>>) => {
    const next = new URLSearchParams(search);
    for (const [name, value] of Object.entries<string | undefined>(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    startTransition(() => {
      setSearch(next.toString());
      router.replace(next.size ? `${pathname}?${next}` : pathname);
    });
  };
  return {
    filters,
    change,
    set: (name: K, value: string) =>
      change({ [name]: value } as Partial<Record<K, string>>),
    isFiltered: names.some((name) => filters[name]),
    /** For links that keep the filters. */
    query: search && `?${search}`,
  };
}
