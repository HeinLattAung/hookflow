import { describe, expect, it } from 'vitest';
import { parseApiEnv, parseWorkerEnv } from './index.js';

const valid = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  CORS_ORIGIN: 'http://localhost:3000',
  JWT_ACCESS_SECRET: 'a'.repeat(64),
};

describe('environment validation', () => {
  it('coerces the port and applies safe defaults', () => {
    expect(parseApiEnv({ ...valid, API_PORT: '4100' }).API_PORT).toBe(4100);
    expect(parseApiEnv(valid).API_HOST).toBe('127.0.0.1');
  });

  it('rejects an encryption key that is not 32 bytes', () => {
    const ENCRYPTION_KEY = Buffer.alloc(16).toString('base64');
    expect(() => parseWorkerEnv({ ...valid, ENCRYPTION_KEY })).toThrow(
      /ENCRYPTION_KEY/,
    );
  });

  it('never allows private endpoints in production', () => {
    const env = { ...valid, ALLOW_PRIVATE_ENDPOINTS: 'true' };
    expect(parseWorkerEnv(env).ALLOW_PRIVATE_ENDPOINTS).toBe(true);
    expect(parseWorkerEnv(valid).ALLOW_PRIVATE_ENDPOINTS).toBe(false);
    for (const parseEnv of [parseApiEnv, parseWorkerEnv]) {
      expect(() => parseEnv({ ...env, NODE_ENV: 'production' })).toThrow(
        /ALLOW_PRIVATE_ENDPOINTS/,
      );
    }
  });

  it('refuses a half-finished encryption key change', () => {
    const PREVIOUS_ENCRYPTION_KEY = Buffer.alloc(32, 2).toString('base64');
    const env = { ...valid, PREVIOUS_ENCRYPTION_KEY };
    expect(() => parseWorkerEnv(env)).toThrow(/ENCRYPTION_KEY_VERSION/);
    const next = { ...env, ENCRYPTION_KEY_VERSION: '2' };
    expect(parseWorkerEnv(next).ENCRYPTION_KEY_VERSION).toBe(2);
    expect(() =>
      parseWorkerEnv({
        ...next,
        PREVIOUS_ENCRYPTION_KEY: valid.ENCRYPTION_KEY,
      }),
    ).toThrow(/PREVIOUS_ENCRYPTION_KEY/);
  });

  it('reports a bad secret by name without leaking its value', () => {
    const run = () => parseApiEnv({ ...valid, JWT_ACCESS_SECRET: 'hunter2' });
    expect(run).toThrow(/JWT_ACCESS_SECRET/);
    expect(run).not.toThrow(/hunter2/);
  });

  it('gives each process its own metrics port, closed to other computers', () => {
    expect(parseApiEnv(valid)).toMatchObject({
      METRICS_HOST: '127.0.0.1',
      API_METRICS_PORT: 9464,
    });
    expect(parseWorkerEnv(valid)).toMatchObject({
      METRICS_HOST: '127.0.0.1',
      WORKER_METRICS_PORT: 9465,
    });
  });

  it('does not pass API-only secrets to the worker', () => {
    expect(parseWorkerEnv(valid)).not.toHaveProperty('JWT_ACCESS_SECRET');
  });
});
