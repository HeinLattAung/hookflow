import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Segments } from '@/components/segments';
import { api } from './api';
import type { Analytics } from './types';
import { useFilters } from './use-filters';
import { useProject } from './use-project';

/** A longer period costs more to count, and a few seconds change less in it. */
const PERIODS: Record<string, { name: string; refreshMs: number }> = {
  '1h': { name: 'hour', refreshMs: 5000 },
  '24h': { name: '24 hours', refreshMs: 5000 },
  '7d': { name: '7 days', refreshMs: 15_000 },
  '30d': { name: '30 days', refreshMs: 30_000 },
};

/** The numbers of the period in the URL, and the control that changes it. */
export function useAnalytics() {
  const { projectId, path } = useProject();
  const { filters, set } = useFilters('range');
  const range = filters.range in PERIODS ? filters.range : '24h';
  const { name, refreshMs } = PERIODS[range]!;
  const analytics = useQuery({
    queryKey: [projectId, 'analytics', range],
    queryFn: () => {
      const utcOffset = -new Date().getTimezoneOffset();
      return api<Analytics>(
        `${path}/analytics?range=${range}&utcOffset=${utcOffset}`,
      );
    },
    refetchInterval: refreshMs,
    placeholderData: keepPreviousData,
  });
  return {
    analytics,
    /** For a sentence: "In the last 24 hours". */
    period: name,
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
