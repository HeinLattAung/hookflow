import {
  ALL_EVENTS,
  EVENT_TYPE_MAX_LENGTH,
  EVENT_TYPE_PATTERN,
} from '@hookflow/shared';
import { z } from 'zod';
import { tooLong } from '../common/schemas.js';

export const eventTypeSchema = z
  .string()
  .max(EVENT_TYPE_MAX_LENGTH, tooLong(EVENT_TYPE_MAX_LENGTH))
  .regex(EVENT_TYPE_PATTERN, 'must look like order.created');

const urlSchema = z
  .url({
    protocol: /^https?$/,
    error: 'must be a full address that starts with https:// or http://',
  })
  .max(2048, tooLong(2048))
  .refine((value) => {
    // Runs even if the format check failed, so the URL may not parse.
    const url = URL.parse(value);
    return !url?.username && !url?.password;
  }, 'must not contain a username or password');

const fields = {
  url: urlSchema,
  description: z.string().trim().max(500, tooLong(500)),
  enabled: z.boolean(),
  subscribedEvents: z
    .array(z.union([z.literal(ALL_EVENTS), eventTypeSchema]))
    .min(1, 'must have at least one event type')
    .max(100, 'must not have more than 100 event types')
    .refine((types) => new Set(types).size === types.length, 'has duplicates'),
};

export const createEndpointSchema = z.strictObject({
  ...fields,
  description: fields.description.default(''),
  enabled: fields.enabled.default(true),
});
export type CreateEndpointInput = z.infer<typeof createEndpointSchema>;

export const updateEndpointSchema = z
  .strictObject(fields)
  .partial()
  .refine((input) => Object.keys(input).length > 0, 'nothing to change');
/** How long the old secret keeps working. 0 ends it now, for a leaked secret. */
export const rotateSecretSchema = z.strictObject({
  overlapHours: z.number().int().min(0).max(168).default(24),
});
export type RotateSecretInput = z.infer<typeof rotateSecretSchema>;

export type UpdateEndpointInput = z.infer<typeof updateEndpointSchema>;
