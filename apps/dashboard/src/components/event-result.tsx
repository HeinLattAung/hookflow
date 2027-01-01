import type { DeliveryStatus, EventSummary } from '@/lib/types';
import { statusText } from './delivery-status';

/** For example "1 failed, 2 delivered". Only what needs attention has a colour. */
export function EventResult({ deliveries }: Pick<EventSummary, 'deliveries'>) {
  if (deliveries.length === 0) return 'No endpoint wanted it';
  const order: DeliveryStatus[] = [
    'dead',
    'processing',
    'pending',
    'canceled',
    'succeeded',
  ];
  const parts = order
    .map((status) => ({
      status,
      count: deliveries.filter((delivery) => delivery.status === status).length,
    }))
    .filter(({ count }) => count > 0);
  return parts.map(({ status, count }, index) => (
    <span key={status}>
      {index > 0 && ', '}
      <span className={status === 'dead' ? 'font-semibold text-bad' : ''}>
        {count} {statusText(status).toLowerCase()}
      </span>
    </span>
  ));
}
