import { createHash, randomBytes } from 'node:crypto';

export const API_KEY_PREFIX = 'hf_live_';

/** 256 random bits: impossible to guess, so a fast hash is enough to store it. */
export const randomToken = (): string => randomBytes(32).toString('base64url');

export const sha256 = (value: string): Uint8Array<ArrayBuffer> =>
  new Uint8Array(createHash('sha256').update(value).digest());
