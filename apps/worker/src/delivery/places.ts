/** Attempts in progress at once, per worker process. They mostly wait. */
export const PLACES = 50;
/**
 * new: not seen yet, or not for an hour. It gets one attempt to show how it is.
 * quick: its last answer came quickly.
 * slow: its last answer took long, or one takes long right now.
 */
type Kind = 'new' | 'quick' | 'slow';

const PER_ENDPOINT: Record<Kind, number> = { new: 1, quick: 20, slow: 5 };
/** For all endpoints of a kind together. */
const PER_KIND: Record<Kind, number> = { new: 15, quick: PLACES, slow: 25 };
/** The other ten are always free for endpoints that are known to be quick. */
const NEW_AND_SLOW = 40;

const SLOW_MS = 2000;
const REMEMBER_MS = 60 * 60_000;
const MAX_WAIT_MS = 60_000;
/** For a new endpoint: by then it has probably answered. */
const NEW_WAIT_MS = 500;
const MIN_ANSWER_MS = 50;

interface Endpoint {
  /** When its attempts in progress started, oldest first. */
  started: Set<{ at: number }>;
  /** Undefined until its first answer. */
  lastMs?: number;
  /** When the deliveries that were sent away so far should all have run. */
  busyUntil: number;
  seenAt: number;
}

type Entry =
  /** Call it once, with how long the receiver took, if it was asked at all. */
  | { leave: (answerMs?: number) => void }
  /** No place now. Come back after this time, long if the endpoint is slow. */
  | { waitMs: number; slow: boolean };

/**
 * Decides which endpoints may use the places of this worker, so that endpoints
 * which answer slowly or never cannot take all of them. Every worker decides for
 * itself, from what it saw.
 */
export class Places {
  private readonly endpoints = new Map<string, Endpoint>();
  private cleanedAt = 0;

  enter(endpointId: string, now = Date.now()): Entry {
    this.forgetIdle(now);
    const endpoint = this.endpoints.get(endpointId) ?? {
      started: new Set(),
      busyUntil: 0,
      seenAt: now,
    };
    this.endpoints.set(endpointId, endpoint);
    endpoint.seenAt = now;

    const kind = kindOf(endpoint, now);
    const used = this.used(now);
    if (
      endpoint.started.size >= PER_ENDPOINT[kind] ||
      used[kind] >= PER_KIND[kind] ||
      (kind !== 'quick' && used.new + used.slow >= NEW_AND_SLOW)
    ) {
      return {
        waitMs: waitFor(endpoint, kind, now),
        slow: kind === 'slow',
      };
    }

    const attempt = { at: now };
    endpoint.started.add(attempt);
    return {
      leave: (answerMs) => {
        endpoint.started.delete(attempt);
        if (answerMs === undefined) return;
        // It is quick again, so what comes next need not queue behind the past.
        if (answerMs <= SLOW_MS && (endpoint.lastMs ?? 0) > SLOW_MS) {
          endpoint.busyUntil = 0;
        }
        endpoint.lastMs = answerMs;
      },
    };
  }

  private used(now: number): Record<Kind, number> {
    const used = { new: 0, quick: 0, slow: 0 };
    for (const endpoint of this.endpoints.values()) {
      const { size } = endpoint.started;
      if (size > 0) used[kindOf(endpoint, now)] += size;
    }
    return used;
  }

  private forgetIdle(now: number): void {
    if (now - this.cleanedAt < 60_000) return;
    this.cleanedAt = now;
    for (const [id, { started, seenAt }] of this.endpoints) {
      if (started.size === 0 && now - seenAt > REMEMBER_MS) {
        this.endpoints.delete(id);
      }
    }
  }
}

function kindOf(endpoint: Endpoint, now: number): Kind {
  const { lastMs } = endpoint;
  if ((lastMs ?? 0) > SLOW_MS || runningMs(endpoint, now) > SLOW_MS) {
    return 'slow';
  }
  return lastMs === undefined ? 'new' : 'quick';
}

function runningMs({ started }: Endpoint, now: number): number {
  const [oldest] = started;
  return oldest ? now - oldest.at : 0;
}

/**
 * Spreads waiting deliveries over the time the endpoint needs for them. If all
 * came back at once, most would only be sent away again.
 */
function waitFor(endpoint: Endpoint, kind: Kind, now: number): number {
  const answerMs = Math.max(
    endpoint.lastMs ?? 0,
    runningMs(endpoint, now),
    MIN_ANSWER_MS,
  );
  // A new endpoint will most likely turn out to be quick.
  const places = PER_ENDPOINT[kind === 'new' ? 'quick' : kind];
  const from = now + (kind === 'new' ? NEW_WAIT_MS : 0);
  const next = Math.max(endpoint.busyUntil, from) + answerMs / places;
  if (next - now > MAX_WAIT_MS) {
    return Math.round(MAX_WAIT_MS * (0.5 + Math.random() / 2));
  }
  endpoint.busyUntil = next;
  return Math.ceil(next - now);
}
