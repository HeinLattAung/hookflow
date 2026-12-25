export type EventStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface HookFlowEvent<T = unknown> {
  id: string;
  eventType: string;
  data: T;
  createdAt: string;
}
