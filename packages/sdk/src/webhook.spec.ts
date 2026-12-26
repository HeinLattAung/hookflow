import { signWebhook } from '@hookflow/shared';
import { describe, expect, it } from 'vitest';
import { verifyWebhook, WebhookVerificationError } from './webhook.js';

// Signed by the worker's own code, so the two can never drift apart.
const secret = 'whsec_current';
const body = '{"id":"1","eventType":"order.created","data":{"name":"Zoë"}}';
const now = () => Math.floor(Date.now() / 1000);
const headersFor = (secrets = [secret], timestamp = now()) => ({
  'X-HookFlow-Timestamp': String(timestamp),
  'X-HookFlow-Signature': signWebhook(secrets, timestamp, body),
});

describe('verifyWebhook', () => {
  it('returns the event, for every kind of body and headers', () => {
    const headers = headersFor();
    const lowercase = Object.fromEntries(
      Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]),
    );
    for (const input of [
      { body, headers },
      { body: Buffer.from(body), headers: lowercase },
      { body: new TextEncoder().encode(body), headers: new Headers(headers) },
    ]) {
      expect(verifyWebhook({ ...input, secret })).toEqual(JSON.parse(body));
    }
  });

  it('accepts the old and the new secret during a rotation', () => {
    const headers = headersFor(['whsec_new', secret]);
    expect(verifyWebhook({ body, headers, secret })).toBeTruthy();
    expect(verifyWebhook({ body, headers, secret: 'whsec_new' })).toBeTruthy();
  });

  it.each([
    ['a changed body', { body: body.replace('Zoë', 'Eve') }],
    ['another secret', { secret: 'whsec_other' }],
    // Anyone can sign with an empty secret, for example from a missing variable.
    ['an empty secret', { secret: '', headers: headersFor(['']) }],
    ['an old webhook', { headers: headersFor([secret], now() - 301) }],
    ['a future webhook', { headers: headersFor([secret], now() + 301) }],
    [
      'a new timestamp on an old signature',
      {
        headers: {
          ...headersFor([secret], now() - 1000),
          'X-HookFlow-Timestamp': String(now()),
        },
      },
    ],
    ['no headers', { headers: {} }],
    [
      'a broken signature',
      { headers: { ...headersFor(), 'X-HookFlow-Signature': 'v1=zz,,v1' } },
    ],
    [
      'an unknown version',
      {
        headers: {
          ...headersFor(),
          'X-HookFlow-Signature': headersFor()['X-HookFlow-Signature'].replace(
            'v1=',
            'v0=',
          ),
        },
      },
    ],
    [
      'a broken timestamp',
      { headers: { ...headersFor(), 'X-HookFlow-Timestamp': 'NaN' } },
    ],
  ])('rejects %s', (_, change) => {
    const input = { body, headers: headersFor(), secret, ...change };
    expect(() => verifyWebhook(input)).toThrow(WebhookVerificationError);
  });
});
