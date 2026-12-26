import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from './api';
import type { Page } from './types';

/** A list, newest first. It stays live until the user loads older rows. */
export function usePages<T>(
  key: unknown[],
  path: string,
  filters: Record<string, string> = {},
) {
  const query = useInfiniteQuery({
    queryKey: [...key, filters],
    queryFn: ({ pageParam }) => {
      const search = new URLSearchParams(
        Object.entries({ ...filters, cursor: pageParam }).filter(
          ([, value]) => value,
        ),
      );
      return api<Page<T>>(`${path}?${search}`);
    },
    initialPageParam: '',
    getNextPageParam: (page) => page.nextCursor,
    refetchInterval: ({ state }) =>
      state.data?.pages.length === 1 ? 5000 : false,
  });
  return { ...query, rows: query.data?.pages.flatMap(({ data }) => data) };
}
