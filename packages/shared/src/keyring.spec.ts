import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { SecretKeyring } from './keyring.js';

const newKey = () => randomBytes(32).toString('base64');

describe('SecretKeyring', () => {
  it('opens old secrets during a key rotation, and seals with the new key', () => {
    const first = newKey();
    const old = new SecretKeyring({
      ENCRYPTION_KEY: first,
      ENCRYPTION_KEY_VERSION: 1,
    });
    const second = {
      ENCRYPTION_KEY: newKey(),
      ENCRYPTION_KEY_VERSION: 2,
    };
    const rotating = new SecretKeyring({
      ...second,
      PREVIOUS_ENCRYPTION_KEY: first,
    });
    const finished = new SecretKeyring(second);

    const sealed = old.seal('whsec_test', 'e1');
    expect(rotating.open(sealed, 'e1')).toBe('whsec_test');
    const resealed = rotating.seal('whsec_test', 'e1');
    expect(resealed.keyVersion).toBe(2);
    expect(finished.open(resealed, 'e1')).toBe('whsec_test');
    expect(() => finished.open(sealed, 'e1')).toThrow(/version 1/);
  });
});
