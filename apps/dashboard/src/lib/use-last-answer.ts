import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { isAccepted, longResult } from './attempts';
import { lastFailureOf } from './timetable';
import type { DeliveryDetail } from './types';
import { useLastHour } from './use-analytics';
import { useProject } from './use-project';

/** What an endpoint answered last when it did not accept a webhook. */
export function useLastAnswer(endpointId: string, enabled = true) {
  const { projectId, path } = useProject();
  const { data: hour } = useLastHour();
  const failure = enabled && hour && lastFailureOf(hour, endpointId);
  const { data } = useQuery({
    queryKey: [
      projectId,
      'reason',
      failure && failure.id,
      failure && failure.attemptCount,
    ],
    queryFn: () =>
      api<DeliveryDetail>(`${path}/deliveries/${failure ? failure.id : ''}`),
    enabled: !!failure,
    // Until the next one is known, the one before is still true.
    placeholderData: (before) => before,
  });
  const attempt = data?.attempts.findLast((one) => !isAccepted(one));
  return attempt
    ? {
        text: longResult(attempt),
        time: attempt.startedAt,
        href: `/projects/${projectId}/deliveries/${data!.id}`,
      }
    : undefined;
}
