import { z } from 'zod';
import { pageSchema } from '../common/pagination.js';

export const listDeliveriesSchema = pageSchema.extend({
  status: z
    .enum(['pending', 'processing', 'succeeded', 'dead', 'canceled'])
    .optional(),
  endpointId: z.uuid().optional(),
  eventId: z.uuid().optional(),
  /**
   * Only the newest delivery of each event to each endpoint. With status=dead
   * this lists the failures that nobody has replayed yet.
   */
  latest: z.stringbool().default(false),
});
export type ListDeliveriesInput = z.infer<typeof listDeliveriesSchema>;
