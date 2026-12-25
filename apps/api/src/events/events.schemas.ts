import { z } from 'zod';
import { pageSchema } from '../common/pagination.js';
import { eventTypeSchema } from '../endpoints/endpoints.schemas.js';

export const sendEventSchema = z.strictObject({
  eventType: eventTypeSchema,
  data: z.record(z.string(), z.unknown()),
});
export type SendEventInput = z.infer<typeof sendEventSchema>;

export const listEventsSchema = pageSchema.extend({
  eventType: eventTypeSchema.optional(),
});
export type ListEventsInput = z.infer<typeof listEventsSchema>;
