import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/** Filters live in the URL, so a filtered page can be reloaded and shared. */
export function useFilters<K extends string>(...names: K[]) {
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const filters = Object.fromEntries(
    names.map((name) => [name, search.get(name) ?? '']),
  ) as Record<K, string>;
  const set = (name: K, value: string) => {
    const next = new URLSearchParams(search);
    if (value) next.set(name, value);
    else next.delete(name);
    router.replace(next.size ? `${pathname}?${next}` : pathname);
  };
  return { filters, set, isFiltered: names.some((name) => filters[name]) };
}
