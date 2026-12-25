import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { openSecret, sealSecret } from './secret-box.js';

const key = randomBytes(32);

describe('secret box', () => {
  it('opens what it sealed, and never seals the same way twice', () => {
    const first = sealSecret('whsec_test', key, 'endpoint-1');
    const second = sealSecret('whsec_test', key, 'endpoint-1');
    expect(openSecret(first, key, 'endpoint-1')).toBe('whsec_test');
    expect(second.ciphertext).not.toEqual(first.ciphertext);
  });

  it('rejects another endpoint, another key and changed data', () => {
    const sealed = sealSecret('whsec_test', key, 'endpoint-1');
    const changed = sealed.ciphertext.map((byte, i) => (i ? byte : byte ^ 1));
    expect(() => openSecret(sealed, key, 'endpoint-2')).toThrow();
    expect(() => openSecret(sealed, randomBytes(32), 'endpoint-1')).toThrow();
    expect(() =>
      openSecret({ ...sealed, ciphertext: changed }, key, 'endpoint-1'),
    ).toThrow();
  });
});
