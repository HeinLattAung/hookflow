import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import type { Analytics } from './types';
import { useProject } from './use-project';

/** How many failures wait for someone. Not the whole analytics: every page asks. */
export function useFailureCount(): number {
  const { projectId, path } = useProject();
  const { data } = useQuery({
    // Under "analytics", so that sending them again loads this again.
    queryKey: [projectId, 'analytics', 'open-failures'],
    queryFn: () =>
      api<Analytics['openFailures']>(`${path}/analytics/open-failures`),
    refetchInterval: 5000,
  });
  return data?.reduce((sum, { count }) => sum + count, 0) ?? 0;
}
