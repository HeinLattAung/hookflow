import type { Prisma } from '@hookflow/database';
import type { Actor } from '../auth/request-context.js';

interface AuditEntry {
  organizationId: string;
  projectId?: string;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Prisma.InputJsonObject;
}

/** Takes a transaction: a change and its audit entry are saved together or not at all. */
export async function recordAudit(
  tx: Prisma.TransactionClient,
  { userId, ip }: Actor,
  entry: AuditEntry,
): Promise<void> {
  await tx.auditLog.create({ data: { ...entry, actorUserId: userId, ip } });
}
