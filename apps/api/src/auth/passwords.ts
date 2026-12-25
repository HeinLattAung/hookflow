import { hash, verify } from '@node-rs/argon2';

// OWASP's minimum for argon2id, which is this library's default algorithm.
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };

export const hashPassword = (password: string): Promise<string> =>
  hash(password, OPTIONS);

const unknownUserHash = hashPassword('no user has this password');

/** Takes equally long for unknown users, so timing does not reveal who exists. */
export async function verifyPassword(
  storedHash: string | undefined,
  password: string,
): Promise<boolean> {
  const matches = await verify(storedHash ?? (await unknownUserHash), password);
  return matches && storedHash !== undefined;
}
