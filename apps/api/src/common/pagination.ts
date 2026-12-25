import { z } from 'zod';

export const pageSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  /** The nextCursor of the previous page. */
  cursor: z.uuid().optional(),
});
export type PageInput = z.infer<typeof pageSchema>;

/** Newest first: ids are UUIDv7, so they sort by creation time. */
export const pageQuery = ({ limit, cursor }: PageInput) => ({
  where: { id: cursor ? { lt: cursor } : undefined },
  orderBy: { id: 'desc' as const },
  take: limit + 1, // one extra row tells whether another page exists
});

export function toPage<T extends { id: string }>(rows: T[], limit: number) {
  const data = rows.slice(0, limit);
  return {
    data,
    nextCursor: rows.length > limit ? (data.at(-1)?.id ?? null) : null,
  };
}
