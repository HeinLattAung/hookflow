const MAX_KEYS = 10_000;

/**
 * Hashes of API keys that worked in this process. It only decides which keys
 * skip the limit for unknown ones: every request still checks its key in
 * PostgreSQL, so revoking a key works immediately.
 */
export class KnownKeys {
  private readonly hashes = new Set<string>();

  has(hash: string): boolean {
    return this.hashes.has(hash);
  }

  add(hash: string): void {
    // A Set keeps its order, so the first one is the oldest.
    this.hashes.delete(hash);
    this.hashes.add(hash);
    const [oldest] = this.hashes;
    if (this.hashes.size > MAX_KEYS && oldest) this.hashes.delete(oldest);
  }

  delete(hash: string): void {
    this.hashes.delete(hash);
  }
}
