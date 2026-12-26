import type { ReplayFilter } from '@hookflow/shared';
import { z } from 'zod';
import { eventTypeSchema } from '../endpoints/endpoints.schemas.js';

export const replayFilterSchema = z.strictObject({
  endpointId: z.uuid().optional(),
  eventType: eventTypeSchema.optional(),
  createdAfter: z.iso.datetime({ offset: true }).optional(),
  createdBefore: z.iso.datetime({ offset: true }).optional(),
}) satisfies z.ZodType<ReplayFilter>;
export type ReplayFilterInput = z.infer<typeof replayFilterSchema>;
