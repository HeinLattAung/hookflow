import { ConfigService } from '@nestjs/config';
import { RedisService } from './redis.service.js';

describe('RedisService', () => {
  it('starts and stops cleanly while Redis is unreachable', () => {
    // Port 1 is never a Redis server, so this simulates an outage.
    const service = new RedisService(
      new ConfigService({ REDIS_URL: 'redis://127.0.0.1:1' }),
    );
    expect(() => service.onModuleInit()).not.toThrow();
    expect(() => service.onApplicationShutdown()).not.toThrow();
  });
});
