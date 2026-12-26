import { useQuery } from '@tanstack/react-query';
import { apiText } from './api';
import { splitEvent } from './json';
import type { EventDetail } from './types';
import { useProject } from './use-project';

/** An event with its exact data. `eventId` may still be on its way. */
export function useEvent(eventId: string | undefined) {
  const { projectId, path } = useProject();
  return useQuery({
    queryKey: [projectId, 'event', eventId],
    queryFn: async () =>
      splitEvent<EventDetail>(await apiText(`${path}/events/${eventId}`)),
    enabled: eventId !== undefined,
    refetchInterval: ({ state }) =>
      state.data?.event.deliveries.some(({ finishedAt }) => !finishedAt)
        ? 2000
        : false,
  });
}
