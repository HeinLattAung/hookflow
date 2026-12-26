import type { AttemptResult } from './send-webhook.js';

/** The wait after attempts 1 to 4. The fifth failure is final. */
const DELAYS_MS = [5_000, 30_000, 120_000, 600_000];
/** Up to half the wait again, so receivers are not hit by everyone at once. */
const JITTER = 0.5;
const MAX_RETRY_AFTER_MS = 60 * 60 * 1000;

export const isSuccess = (result: AttemptResult): boolean =>
  'responseStatus' in result &&
  result.responseStatus >= 200 &&
  result.responseStatus < 300;

/** How long to wait before the next attempt, or null if there should be none. */
export function retryDelayMs(
  attemptNumber: number,
  result: AttemptResult,
): number | null {
  const base = DELAYS_MS[attemptNumber - 1];
  if (base === undefined || !isTemporary(result)) return null;
  const delay = base * (1 + Math.random() * JITTER);
  const asked = 'retryAfter' in result ? parseRetryAfter(result.retryAfter) : 0;
  return Math.round(Math.max(delay, Math.min(asked, MAX_RETRY_AFTER_MS)));
}

/** Other statuses mean that sending the same request again will not help. */
function isTemporary(result: AttemptResult): boolean {
  // An address that is private now needs someone to fix the endpoint.
  if ('errorCode' in result) return result.errorCode !== 'blocked_ip';
  const { responseStatus: status } = result;
  return status === 408 || status === 429 || status >= 500;
}

/** The header holds seconds or a date. Anything else counts as no wait. */
function parseRetryAfter(value = ''): number {
  const ms = /^\d+$/.test(value)
    ? Number(value) * 1000
    : Date.parse(value) - Date.now();
  return Number.isNaN(ms) ? 0 : ms;
}
