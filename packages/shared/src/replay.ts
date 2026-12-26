/** Which dead deliveries a bulk replay sends again. Empty means all of them. */
export interface ReplayFilter {
  endpointId?: string;
  eventType?: string;
  /** ISO times of the events, from (inclusive) and to (exclusive). */
  createdAfter?: string;
  createdBefore?: string;
}
