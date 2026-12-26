import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Segments } from '@/components/forms';
import { api } from './api';
import type { Analytics } from './types';
import { useFilters } from './use-filters';
import { useProject } from './use-project';

const PERIODS: Record<string, string> = {
  '1h': 'hour',
  '24h': '24 hours',
  '7d': '7 days',
  '30d': '30 days',
};

/** The numbers of the period in the URL, and the control that changes it. */
export function useAnalytics() {
  const { projectId, path } = useProject();
  const { filters, set } = useFilters('range');
  const range = filters.range in PERIODS ? filters.range : '24h';
  const analytics = useQuery({
    queryKey: [projectId, 'analytics', range],
    queryFn: () => {
      const utcOffset = -new Date().getTimezoneOffset();
      return api<Analytics>(
        `${path}/analytics?range=${range}&utcOffset=${utcOffset}`,
      );
    },
    refetchInterval: 5000,
    placeholderData: keepPreviousData,
  });
  return {
    analytics,
    /** For a sentence: "In the last 24 hours". */
    period: PERIODS[range]!,
    picker: (
      <Segments
        label="Period"
        value={range}
        onChange={(value) => set('range', value === '24h' ? '' : value)}
        options={[
          ['1h', 'Hour'],
          ['24h', 'Day'],
          ['7d', 'Week'],
          ['30d', 'Month'],
        ]}
      />
    ),
  };
}
