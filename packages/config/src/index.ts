import { z } from 'zod';

const secret = z.string().min(32, 'must be at least 32 characters');

const encryptionKey = z
  .base64()
  .refine(
    (value) => Buffer.from(value, 'base64').length === 32,
    'must be 32 bytes, base64 encoded',
  );

const baseSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  ENCRYPTION_KEY: encryptionKey,
  /** Raise it by one with every new key. Stored next to each secret. */
  ENCRYPTION_KEY_VERSION: z.coerce.number().int().min(1).max(32767).default(1),
  /** Only while changing keys: the key of the version before. */
  PREVIOUS_ENCRYPTION_KEY: encryptionKey.optional(),
  /** Lets webhooks reach localhost and private networks. Development only. */
  ALLOW_PRIVATE_ENDPOINTS: z.stringbool().default(false),
  /** Where Prometheus reads the metrics. Keep it off the internet. */
  METRICS_HOST: z.string().min(1).default('127.0.0.1'),
});

const port = z.coerce.number().int().min(1).max(65535);

const workerSchema = baseSchema.extend({
  WORKER_METRICS_PORT: port.default(9465),
});

const apiSchema = baseSchema.extend({
  API_HOST: z.string().min(1).default('127.0.0.1'),
  API_PORT: port.default(4000),
  API_METRICS_PORT: port.default(9464),
  CORS_ORIGIN: z.url({ protocol: /^https?$/ }),
  JWT_ACCESS_SECRET: secret,
  /**
   * How many reverse proxies stand in front of the API. Too low and all clients
   * share one rate limit; too high and clients can fake their address.
   */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
});

export type ApiEnv = z.infer<typeof apiSchema>;
export type WorkerEnv = z.infer<typeof workerSchema>;

type BaseEnv = z.infer<typeof baseSchema>;

/** Rules that involve more than one variable. */
function checkCombinations(env: BaseEnv, context: z.RefinementCtx): void {
  if (env.ALLOW_PRIVATE_ENDPOINTS && env.NODE_ENV === 'production') {
    context.addIssue({
      code: 'custom',
      path: ['ALLOW_PRIVATE_ENDPOINTS'],
      message: 'must not be on in production',
    });
  }
  if (env.PREVIOUS_ENCRYPTION_KEY !== undefined) {
    if (env.ENCRYPTION_KEY_VERSION < 2) {
      context.addIssue({
        code: 'custom',
        path: ['ENCRYPTION_KEY_VERSION'],
        message: 'must go up by one when the key changes',
      });
    }
    if (env.PREVIOUS_ENCRYPTION_KEY === env.ENCRYPTION_KEY) {
      context.addIssue({
        code: 'custom',
        path: ['PREVIOUS_ENCRYPTION_KEY'],
        message: 'must differ from ENCRYPTION_KEY',
      });
    }
  }
}

function parse<T>(schema: z.ZodType<T>, env: Record<string, unknown>): T {
  const result = schema.safeParse(env);
  if (result.success) return result.data;

  // Name the variable and the problem, never the value: these are secrets.
  const problems = result.error.issues.map(
    (issue) => `  ${issue.path.join('.')}: ${issue.message}`,
  );
  throw new Error(`Invalid environment variables:\n${problems.join('\n')}`);
}

export const parseApiEnv = (env: Record<string, unknown>): ApiEnv =>
  parse(apiSchema.superRefine(checkCombinations), env);

/** The worker never receives the JWT secrets: it has no use for them. */
export const parseWorkerEnv = (env: Record<string, unknown>): WorkerEnv =>
  parse(workerSchema.superRefine(checkCombinations), env);
