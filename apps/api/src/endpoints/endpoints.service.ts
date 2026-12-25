import type { ApiEnv } from '@hookflow/config';
import type { Prisma } from '@hookflow/database';
import { sealSecret } from '@hookflow/shared';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { recordAudit } from '../audit/audit.js';
import type { Actor } from '../auth/request-context.js';
import { randomToken } from '../auth/tokens.js';
import { PrismaService } from '../database/prisma.service.js';
import type {
  CreateEndpointInput,
  UpdateEndpointInput,
} from './endpoints.schemas.js';

/** Bounds the work of accepting one event, which writes a row per endpoint. */
export const MAX_ENDPOINTS = 50;
const KEY_VERSION = 1;

const publicFields = {
  id: true,
  url: true,
  description: true,
  enabled: true,
  subscribedEvents: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.EndpointSelect;

@Injectable()
export class EndpointsService {
  private readonly encryptionKey: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<ApiEnv, true>,
  ) {
    this.encryptionKey = Buffer.from(
      config.get('ENCRYPTION_KEY', { infer: true }),
      'base64',
    );
  }

  /** The only time the signing secret is returned. It is stored encrypted. */
  create(
    actor: Actor,
    organizationId: string,
    projectId: string,
    input: CreateEndpointInput,
  ) {
    const secret = `whsec_${randomToken()}`;
    return this.prisma.$transaction(async (tx) => {
      // One creation at a time, so the limit holds. NO KEY lets events through.
      await tx.$executeRaw`SELECT 1 FROM projects WHERE id = ${projectId}::uuid FOR NO KEY UPDATE`;
      const count = await tx.endpoint.count({
        where: { projectId, deletedAt: null },
      });
      if (count >= MAX_ENDPOINTS) {
        throw new ConflictException(
          `A project can have at most ${MAX_ENDPOINTS} endpoints`,
        );
      }

      const endpoint = await tx.endpoint.create({
        data: { ...input, projectId },
        select: publicFields,
      });
      await tx.endpointSecret.create({
        data: {
          projectId,
          endpointId: endpoint.id,
          keyVersion: KEY_VERSION,
          ...sealSecret(secret, this.encryptionKey, endpoint.id),
        },
      });
      await recordAudit(tx, actor, {
        organizationId,
        projectId,
        action: 'endpoint.created',
        targetType: 'endpoint',
        targetId: endpoint.id,
        metadata: { url: endpoint.url },
      });
      return { ...endpoint, secret };
    });
  }

  list(projectId: string) {
    return this.prisma.endpoint.findMany({
      where: { projectId, deletedAt: null },
      select: publicFields,
      orderBy: { id: 'asc' },
    });
  }

  async get(projectId: string, id: string) {
    const endpoint = await this.prisma.endpoint.findUnique({
      where: { projectId_id: { projectId, id }, deletedAt: null },
      select: publicFields,
    });
    if (!endpoint) throw new NotFoundException();
    return endpoint;
  }

  update(
    actor: Actor,
    organizationId: string,
    projectId: string,
    id: string,
    input: UpdateEndpointInput,
  ) {
    return this.change(actor, organizationId, projectId, id, input, {
      action: 'endpoint.updated',
      metadata: input,
    });
  }

  /** A soft delete, because past deliveries refer to the endpoint. */
  async delete(
    actor: Actor,
    organizationId: string,
    projectId: string,
    id: string,
  ): Promise<void> {
    const data = { deletedAt: new Date() };
    await this.change(actor, organizationId, projectId, id, data, {
      action: 'endpoint.deleted',
    });
  }

  private change(
    actor: Actor,
    organizationId: string,
    projectId: string,
    id: string,
    data: Prisma.EndpointUpdateManyMutationInput,
    audit: { action: string; metadata?: Prisma.InputJsonObject },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const [endpoint] = await tx.endpoint.updateManyAndReturn({
        where: { projectId, id, deletedAt: null },
        data,
        select: publicFields,
      });
      if (!endpoint) throw new NotFoundException();
      await recordAudit(tx, actor, {
        organizationId,
        projectId,
        targetType: 'endpoint',
        targetId: id,
        ...audit,
      });
      return endpoint;
    });
  }
}
