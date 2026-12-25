import { z } from 'zod';

const secret = z.string().min(32, 'must be at least 32 characters');

const baseSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  ENCRYPTION_KEY: z
    .base64()
    .refine(
      (value) => Buffer.from(value, 'base64').length === 32,
      'must be 32 bytes, base64 encoded',
    ),
});

const apiSchema = baseSchema.extend({
  API_HOST: z.string().min(1).default('127.0.0.1'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.url({ protocol: /^https?$/ }),
  JWT_ACCESS_SECRET: secret,
  JWT_REFRESH_SECRET: secret,
});

export type ApiEnv = z.infer<typeof apiSchema>;
export type WorkerEnv = z.infer<typeof baseSchema>;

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
  parse(apiSchema, env);

/** The worker never receives the JWT secrets: it has no use for them. */
export const parseWorkerEnv = (env: Record<string, unknown>): WorkerEnv =>
  parse(baseSchema, env);
