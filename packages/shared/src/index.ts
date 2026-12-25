/** Headers sent with every webhook delivery. */
export const WEBHOOK_HEADERS = {
  eventId: 'X-HookFlow-Event-Id',
  eventType: 'X-HookFlow-Event-Type',
  timestamp: 'X-HookFlow-Timestamp',
  signature: 'X-HookFlow-Signature',
} as const;
