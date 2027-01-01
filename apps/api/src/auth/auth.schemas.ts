import { z } from 'zod';
import { emailSchema, nameSchema, tooLong } from '../common/schemas.js';

export const registerSchema = z.strictObject({
  email: emailSchema,
  name: nameSchema,
  // Length beats character rules. The maximum bounds the hashing work.
  password: z
    .string()
    .min(12, 'must have at least 12 characters')
    .max(128, tooLong(128)),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;
