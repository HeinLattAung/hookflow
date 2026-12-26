import { describe, expect, it } from 'vitest';
import { signWebhook } from './signature.js';

describe('signWebhook', () => {
  it('matches a signature made with OpenSSL', () => {
    // printf '1700000000.{"a":"é"}' | openssl dgst -sha256 -hmac whsec_test
    expect(signWebhook(['whsec_test'], 1700000000, '{"a":"é"}')).toBe(
      'v1=98776ba59de474ed481c4d8857d74fd74bcaf502e2b5a6ec3d4493c82603940e',
    );
  });

  it('signs with every secret, and never without one', () => {
    const one = signWebhook(['a'], 1, '{}');
    const two = signWebhook(['b'], 1, '{}');
    expect(signWebhook(['a', 'b'], 1, '{}')).toBe(`${one},${two}`);
    expect(() => signWebhook([], 1, '{}')).toThrow();
  });
});
