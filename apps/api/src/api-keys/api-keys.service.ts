import type { Prisma } from '@hookflow/database';
import { Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { recordAudit } from '../audit/audit.js';
import type { Actor } from '../auth/request-context.js';
import { API_KEY_PREFIX, randomToken, sha256 } from '../auth/tokens.js';
import { nameSchema } from '../common/schemas.js';
import { PrismaService } from '../database/prisma.service.js';

export const createApiKeySchema = z.strictObject({
  name: nameSchema,
  expiresAt: z.iso
    .datetime({ offset: true })
    .refine((value) => new Date(value) > new Date(), 'must be in the future')
    .optional(),
});
export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;

const publicFields = {
  id: true,
  name: true,
  prefix: true,
  createdBy: true,
  createdAt: true,
  lastUsedAt: true,
  expiresAt: true,
  revokedAt: true,
} satisfies Prisma.ApiKeySelect;

/** Enough characters to tell keys apart in a list, too few to help guess one. */
const VISIBLE_LENGTH = API_KEY_PREFIX.length + 6;

@Injectable()
export class ApiKeysService {
  constructor(private readonly prisma: PrismaService) {}

  /** The only time the full key is ever returned. The database keeps its hash. */
  create(
    actor: Actor,
    organizationId: string,
    projectId: string,
    { name, expiresAt }: CreateApiKeyInput,
  ) {
    const key = API_KEY_PREFIX + randomToken();
    return this.prisma.$transaction(async (tx) => {
      const apiKey = await tx.apiKey.create({
        data: {
          projectId,
          name,
          prefix: key.slice(0, VISIBLE_LENGTH),
          keyHash: sha256(key),
          createdBy: actor.userId,
          expiresAt: expiresAt ? new Date(expiresAt) : null,
        },
        select: publicFields,
      });
      await recordAudit(tx, actor, {
        organizationId,
        projectId,
        action: 'api_key.created',
        targetType: 'api_key',
        targetId: apiKey.id,
        metadata: { name },
      });
      return { ...apiKey, key };
    });
  }

  list(projectId: string) {
    return this.prisma.apiKey.findMany({
      where: { projectId },
      select: publicFields,
      orderBy: { id: 'desc' },
    });
  }

  revoke(
    actor: Actor,
    organizationId: string,
    projectId: string,
    id: string,
  ): Promise<void> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.apiKey.updateMany({
        where: { projectId, id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (count === 0) throw new NotFoundException();
      await recordAudit(tx, actor, {
        organizationId,
        projectId,
        action: 'api_key.revoked',
        targetType: 'api_key',
        targetId: id,
      });
    });
  }
}
