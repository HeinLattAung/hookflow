import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

export interface HookFlowOptions {
  /** A project API key: hf_live_... Keep it on your server. */
  apiKey: string;
  baseUrl?: string;
  /** For each try. */
  timeoutMs?: number;
  /** Tries after the first one. */
  maxRetries?: number;
}

export interface SendEventInput {
  /** For example order.created */
  eventType: string;
  data: Record<string, unknown>;
  /**
   * Identifies this event for 24 hours, so sending it twice saves it once. Pass
   * something of your own, such as an order ID, to be safe across restarts too.
   */
  idempotencyKey?: string;
}

export interface SentEvent {
  eventId: string;
  /** True if this idempotency key was used before and nothing new was saved. */
  duplicate: boolean;
}

export class HookFlowError extends Error {
  override readonly name = 'HookFlowError';

  constructor(
    message: string,
    /** The HTTP status, or undefined if there was no answer. */
    readonly status?: number,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

const MAX_WAIT_MS = 30_000;

export class HookFlow {
  private readonly options: Required<HookFlowOptions>;

  constructor(options: HookFlowOptions) {
    if (!options.apiKey) throw new HookFlowError('apiKey is required');
    this.options = {
      baseUrl: 'http://localhost:4000',
      timeoutMs: 10_000,
      maxRetries: 3,
      ...options,
    };
  }

  /**
   * Sends an event. It resolves once HookFlow has saved the event, before the
   * webhooks are delivered. Network errors, 429 and 5xx answers are tried again;
   * the idempotency key makes that safe.
   */
  async sendEvent({
    eventType,
    data,
    idempotencyKey = randomUUID(),
  }: SendEventInput): Promise<SentEvent> {
    const body = JSON.stringify({ eventType, data });
    for (let attempt = 0; ; attempt++) {
      const last = attempt >= this.options.maxRetries;
      let response: Response;
      let text: string;
      try {
        response = await this.post('/v1/events', body, idempotencyKey);
        text = await response.text();
      } catch (cause) {
        if (last) {
          throw new HookFlowError('HookFlow did not answer', undefined, {
            cause,
          });
        }
        await sleep(backoffMs(attempt));
        continue;
      }

      if (response.ok) {
        const { eventId } = JSON.parse(text) as { eventId: string };
        const replayed = response.headers.get('idempotency-replayed');
        return { eventId, duplicate: replayed === 'true' };
      }
      if (last || (response.status !== 429 && response.status < 500)) {
        throw new HookFlowError(messageOf(text, response), response.status);
      }
      const askedMs = Number(response.headers.get('retry-after')) * 1000 || 0;
      await sleep(Math.min(Math.max(askedMs, backoffMs(attempt)), MAX_WAIT_MS));
    }
  }

  private post(path: string, body: string, idempotencyKey: string) {
    const { baseUrl, apiKey, timeoutMs } = this.options;
    return fetch(new URL(path, baseUrl), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body,
      signal: AbortSignal.timeout(timeoutMs),
    });
  }
}

/** 0.25, 0.5, 1 seconds and so on, plus up to half. */
const backoffMs = (attempt: number) =>
  250 * 2 ** attempt * (1 + Math.random() / 2);

function messageOf(text: string, { status }: Response): string {
  try {
    const { message } = JSON.parse(text) as { message?: unknown };
    if (message) return [message].flat().map(String).join('; ');
  } catch {
    // not JSON, for example from a proxy
  }
  return `HookFlow answered ${status}`;
}
