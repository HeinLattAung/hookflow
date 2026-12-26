import { createHmac, timingSafeEqual } from 'node:crypto';
import type { HookFlowEvent } from '@hookflow/types';

export interface VerifyWebhookInput {
  /** The body exactly as it arrived. Parsing and serializing it changes it. */
  body: string | Uint8Array;
  /** The headers of the request, from Node.js, Express or fetch. */
  headers: Headers | Record<string, string | string[] | undefined>;
  /** The endpoint's signing secret: whsec_... */
  secret: string;
  /** How old, or how far in the future, a webhook may be. */
  toleranceSeconds?: number;
}

export class WebhookVerificationError extends Error {
  override readonly name = 'WebhookVerificationError';
}

/**
 * Proves that HookFlow sent this webhook and returns its event. Throws a
 * WebhookVerificationError otherwise: answer 400 then, and do nothing else.
 *
 * Delivery is at least once, so also remember event.id and ignore repeats.
 */
export function verifyWebhook<T = unknown>({
  body,
  headers,
  secret,
  toleranceSeconds = 300,
}: VerifyWebhookInput): HookFlowEvent<T> {
  if (!secret) throw new WebhookVerificationError('The secret is empty');
  const timestamp = header(headers, 'x-hookflow-timestamp');
  const signatures = header(headers, 'x-hookflow-signature');
  if (!/^\d+$/.test(timestamp)) {
    throw new WebhookVerificationError('The timestamp is not valid');
  }
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > toleranceSeconds) {
    throw new WebhookVerificationError('The webhook is too old');
  }

  const expected = createHmac('sha256', secret)
    .update(`${timestamp}.`)
    .update(body)
    .digest();
  // Several signatures arrive while the secret is being rotated.
  const valid = signatures.split(',').some((signature) => {
    const [version, hex = ''] = signature.trim().split('=');
    const actual = Buffer.from(hex, 'hex');
    return (
      version === 'v1' &&
      actual.length === expected.length &&
      timingSafeEqual(actual, expected)
    );
  });
  if (!valid) throw new WebhookVerificationError('The signature is wrong');

  const text = typeof body === 'string' ? body : new TextDecoder().decode(body);
  return JSON.parse(text) as HookFlowEvent<T>;
}

function header(headers: VerifyWebhookInput['headers'], name: string): string {
  const value =
    headers instanceof Headers
      ? headers.get(name)
      : Object.entries(headers).find(
          ([key]) => key.toLowerCase() === name,
        )?.[1];
  if (typeof value !== 'string') {
    throw new WebhookVerificationError(`The ${name} header is missing`);
  }
  return value;
}
