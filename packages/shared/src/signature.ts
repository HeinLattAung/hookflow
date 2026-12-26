import { createHmac } from 'node:crypto';

/**
 * The signature header of a webhook: HMAC-SHA256 of "timestamp.body". Signing the
 * timestamp lets receivers refuse old requests that someone sends again. While a
 * secret is being rotated there is one signature per valid secret.
 */
export function signWebhook(
  secrets: string[],
  timestamp: number,
  body: string,
): string {
  if (secrets.length === 0) throw new Error('No signing secret');
  return secrets
    .map((secret) => {
      const hmac = createHmac('sha256', secret);
      return `v1=${hmac.update(`${timestamp}.${body}`).digest('hex')}`;
    })
    .join(',');
}
