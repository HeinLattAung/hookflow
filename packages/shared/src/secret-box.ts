import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export interface SealedSecret {
  ciphertext: Uint8Array<ArrayBuffer>;
  nonce: Uint8Array<ArrayBuffer>;
  authTag: Uint8Array<ArrayBuffer>;
}

/**
 * Encrypts with AES-256-GCM. The context (an endpoint id) is authenticated too,
 * so a secret copied to another endpoint's row does not decrypt.
 */
export function sealSecret(
  secret: string,
  key: Buffer,
  context: string,
): SealedSecret {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(Buffer.from(context));
  const ciphertext = Buffer.concat([
    cipher.update(secret, 'utf8'),
    cipher.final(),
  ]);
  return {
    ciphertext: new Uint8Array(ciphertext),
    nonce: new Uint8Array(nonce),
    authTag: new Uint8Array(cipher.getAuthTag()),
  };
}

/** Throws if the key or context is wrong, or the data was changed. */
export function openSecret(
  { ciphertext, nonce, authTag }: SealedSecret,
  key: Buffer,
  context: string,
): string {
  const decipher = createDecipheriv('aes-256-gcm', key, nonce, {
    authTagLength: 16,
  });
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(authTag);
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString('utf8');
}
