/** An event has no status of its own: each of its deliveries does. */
export type DeliveryStatus =
  'pending' | 'processing' | 'succeeded' | 'dead' | 'canceled';

export interface HookFlowEvent<T = unknown> {
  id: string;
  eventType: string;
  data: T;
  createdAt: string;
}
