export type DeliveryStatus =
  'pending' | 'processing' | 'succeeded' | 'dead' | 'canceled';

export type Role = 'owner' | 'admin' | 'developer' | 'viewer';

export interface Page<T> {
  data: T[];
  nextCursor: string | null;
}

export interface User {
  id: string;
  email: string;
  name: string;
}

export interface Organization {
  id: string;
  name: string;
  role: Role;
}

export interface Project {
  id: string;
  organizationId: string;
  name: string;
}

export interface Endpoint {
  id: string;
  url: string;
  description: string;
  enabled: boolean;
  subscribedEvents: string[];
  createdAt: string;
}

export interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
}

export interface EventSummary {
  id: string;
  eventType: string;
  createdAt: string;
  deliveries: { status: DeliveryStatus }[];
}

export interface Delivery {
  id: string;
  eventId: string;
  eventType: string;
  endpointId: string;
  replayRequestId: string | null;
  status: DeliveryStatus;
  attemptCount: number;
  nextAttemptAt: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface Attempt {
  attemptNumber: number;
  startedAt: string;
  durationMs: number | null;
  responseStatus: number | null;
  responseBody: string | null;
  errorCode: string | null;
}

export type DeliveryDetail = Omit<Delivery, 'eventType'> & {
  attempts: Attempt[];
};

export type EventDetail = Omit<EventSummary, 'deliveries'> & {
  deliveries: Pick<
    Delivery,
    | 'id'
    | 'endpointId'
    | 'status'
    | 'attemptCount'
    | 'nextAttemptAt'
    | 'finishedAt'
  >[];
};

export interface Replay {
  id: string;
  filter: {
    deliveryId?: string;
    endpointId?: string;
    eventType?: string;
  };
  status: 'pending' | 'running' | 'completed' | 'failed';
  createdAt: string;
  deliveries?: Partial<Record<DeliveryStatus, number>>;
}

export interface Counts {
  succeeded: number;
  unfinished: number;
  dead: number;
  canceled: number;
}

export interface Analytics {
  since: string;
  until: string;
  bucketSeconds: number;
  events: number;
  deliveries: Counts;
  successRate: number | null;
  responseMs: { p50: number; p95: number } | null;
  buckets: (Counts & { start: string })[];
  endpoints: {
    endpointId: string;
    deliveries: Counts;
    successRate: number | null;
    responseMs: { p50: number; p95: number } | null;
  }[];
}
