import { z } from 'zod';

/** People read these messages in the dashboard, after the name of the field. */
export const tooLong = (max: number) =>
  `must not be longer than ${max} characters`;

export const nameSchema = z
  .string()
  .trim()
  .min(1, 'must not be empty')
  .max(100, tooLong(100));

export const slugSchema = z
  .string()
  .min(2)
  .max(50)
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    'must be lowercase letters, digits and single hyphens',
  );

// Lowercase, so one address always has one spelling.
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, tooLong(254))
  .pipe(z.email());
