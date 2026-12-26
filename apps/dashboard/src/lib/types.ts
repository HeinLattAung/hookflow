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

export interface Member {
  userId: string;
  email: string;
  name: string;
  role: Role;
  joinedAt: string;
}

export interface AuditEntry {
  id: string;
  /** For example endpoint.secret_rotated */
  action: string;
  actorUserId: string | null;
  actor: { name: string; email: string } | null;
  projectName: string | null;
  targetId: string | null;
  /** The name it has today. */
  targetName: string | null;
  metadata: Record<string, unknown>;
  ip: string | null;
  createdAt: string;
}

export interface Project {
  id: string;
  organizationId: string;
  name: string;
  createdAt: string;
}

export interface Endpoint {
  id: string;
  url: string;
  description: string;
  enabled: boolean;
  subscribedEvents: string[];
  createdAt: string;
}

/** One endpoint, with the dates of its valid signing secrets, newest first. */
export interface EndpointDetail extends Endpoint {
  secrets: { createdAt: string; expiresAt: string | null }[];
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
  /** When each finished attempt started. */
  attemptTimes: string[];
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

export type DeliveryDetail = Omit<Delivery, 'attemptTimes'> & {
  attempts: Attempt[];
};

export type EventDetail = Omit<EventSummary, 'deliveries'> & {
  deliveries: Pick<
    Delivery,
    | 'id'
    | 'endpointId'
    | 'status'
    | 'attemptCount'
    | 'attemptTimes'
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
  /** Those of `succeeded` that needed more than one attempt. */
  late: number;
  unfinished: number;
  dead: number;
  canceled: number;
}

export type LateDelivery = Omit<
  Delivery,
  'eventId' | 'replayRequestId' | 'finishedAt'
>;

export interface Analytics {
  since: string;
  until: string;
  bucketSeconds: number;
  events: number;
  deliveries: Counts;
  successRate: number | null;
  responseMs: { p50: number; p95: number } | null;
  buckets: (Counts & { start: string })[];
  /** Failures of any age that nobody has sent again. Stops counting at 1,000. */
  openFailures: { endpointId: string; count: number }[];
  endpoints: {
    endpointId: string;
    deliveries: Counts;
    successRate: number | null;
    responseMs: { p50: number; p95: number } | null;
    /** Only those with deliveries. `index` is the place in all buckets. */
    buckets: (Counts & { index: number })[];
    /** Deliveries that did not arrive at once. Null if there are too many. */
    routes: LateDelivery[] | null;
  }[];
}
