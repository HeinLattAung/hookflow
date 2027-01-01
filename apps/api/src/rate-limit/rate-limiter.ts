import type { ApiEnv } from '@hookflow/config';
import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { Redis } from 'ioredis';

/** At most this many at once. The allowance refills evenly over the period. */
export interface Limit {
  count: number;
  seconds: number;
}

export const LIMITS = {
  /** Per project: 100 events a second, with bursts of 1000. */
  events: { count: 1000, seconds: 10 },
  /** Per signed-in user. */
  user: { count: 200, seconds: 20 },
  /** One address guessing the password of one account. */
  loginPair: { count: 10, seconds: 15 * 60 },
  /** One address trying many accounts. Each try also costs us a slow hash. */
  loginAddress: { count: 50, seconds: 15 * 60 },
  /** Many addresses trying one account. High, or strangers could lock it. */
  loginAccount: { count: 100, seconds: 60 * 60 },
  register: { count: 20, seconds: 60 * 60 },
  refresh: { count: 60, seconds: 60 },
  /** One address using API keys that have not worked before. */
  unknownKey: { count: 100, seconds: 60 },
} satisfies Record<string, Limit>;

// GCRA: one number per key, the time at which the allowance is full again.
// Returns the milliseconds to wait, or 0 if the request may pass.
const SCRIPT = `
local time = redis.call('TIME')
local now = time[1] * 1000 + time[2] / 1000
local full = math.max(tonumber(redis.call('GET', KEYS[1]) or 0), now) + ARGV[1]
local wait = full - now - ARGV[2]
if wait > 0 then return math.ceil(wait) end
redis.call('SET', KEYS[1], string.format('%.3f', full), 'PX', math.ceil(full - now))
return 0`;

const MAX_LOCAL_KEYS = 10_000;

@Injectable()
export class RateLimiter implements OnApplicationShutdown {
  private readonly logger = new Logger(RateLimiter.name);
  private readonly redis: Redis;
  private readonly local = new Map<string, number>();
  private reachable = true;

  constructor(config: ConfigService<ApiEnv, true>) {
    this.redis = new Redis(config.get('REDIS_URL', { infer: true }), {
      enableOfflineQueue: false,
      maxRetriesPerRequest: 0,
      commandTimeout: 250,
      retryStrategy: (attempt) => Math.min(attempt * 200, 2000),
    });
    this.redis.on('ready', () => (this.reachable = true));
    this.redis.on('error', (error: Error & { code?: string }) => {
      if (!this.reachable) return; // once per outage
      this.reachable = false;
      this.logger.error(
        `Redis unreachable, limits are now per process: ${error.message || error.code}`,
      );
    });
  }

  /** Counts one request, or throws a 429 that says when to try again. */
  async take(
    response: Response,
    name: keyof typeof LIMITS,
    id: string,
  ): Promise<void> {
    const waitMs = await this.wait(`ratelimit:${name}:${id}`, LIMITS[name]);
    if (waitMs === 0) return;
    const retryAfter = Math.ceil(waitMs / 1000);
    response.setHeader('Retry-After', retryAfter);
    throw new HttpException(
      `Too many requests, try again in ${retryAfter} seconds`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  onApplicationShutdown(): void {
    this.redis.disconnect();
  }

  /**
   * Without Redis each API process counts for itself. Refusing everything would
   * stop event ingestion, and allowing everything would open login to guessing.
   */
  private async wait(key: string, limit: Limit): Promise<number> {
    const windowMs = limit.seconds * 1000;
    const intervalMs = windowMs / limit.count;
    if (this.redis.status === 'ready') {
      try {
        return Number(
          await this.redis.eval(SCRIPT, 1, key, intervalMs, windowMs),
        );
      } catch {
        // use the local count
      }
    }
    return this.waitLocally(key, intervalMs, windowMs);
  }

  private waitLocally(key: string, intervalMs: number, windowMs: number) {
    const now = Date.now();
    const full = Math.max(this.local.get(key) ?? 0, now) + intervalMs;
    const wait = full - now - windowMs;
    if (wait > 0) return Math.ceil(wait);

    if (this.local.size >= MAX_LOCAL_KEYS && !this.local.has(key)) {
      this.makeRoom(now);
    }
    this.local.set(key, full);
    return 0;
  }

  private makeRoom(now: number): void {
    for (const [key, full] of this.local) {
      if (full <= now) this.local.delete(key);
    }
    const [oldest] = this.local.keys();
    if (this.local.size >= MAX_LOCAL_KEYS && oldest) this.local.delete(oldest);
  }
}
