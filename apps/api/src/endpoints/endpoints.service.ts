import type { ApiEnv } from '@hookflow/config';
import type { Prisma } from '@hookflow/database';
import { looksPublic, SecretKeyring } from '@hookflow/shared';
import {
  BadRequestException,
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
/** Every valid secret adds a signature to each webhook. */
const MAX_VALID_SECRETS = 5;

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
  private readonly keyring: SecretKeyring;
  private readonly allowPrivate: boolean;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<ApiEnv, true>,
  ) {
    this.keyring = SecretKeyring.fromConfig(config);
    this.allowPrivate = config.get('ALLOW_PRIVATE_ENDPOINTS', { infer: true });
  }

  /** The only time the signing secret is returned. It is stored encrypted. */
  create(
    actor: Actor,
    organizationId: string,
    projectId: string,
    input: CreateEndpointInput,
  ) {
    this.assertPublicUrl(input.url);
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
      const secret = await this.createSecret(tx, projectId, endpoint.id);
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

  /** With the dates of the signing secrets that are valid now, newest first. */
  async get(projectId: string, id: string) {
    const endpoint = await this.prisma.endpoint.findUnique({
      where: { projectId_id: { projectId, id }, deletedAt: null },
      select: {
        ...publicFields,
        // Only dates, so that someone who rotates sees until when both work.
        secrets: {
          where: {
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
          },
          select: { createdAt: true, expiresAt: true },
          orderBy: { id: 'desc' },
        },
      },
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
    if (input.url !== undefined) this.assertPublicUrl(input.url);
    return this.change(actor, organizationId, projectId, id, input, {
      action: 'endpoint.updated',
      metadata: input,
    });
  }

  /**
   * Both secrets sign every webhook until the old one expires, so the receiver
   * can switch at any moment in between.
   */
  rotateSecret(
    actor: Actor,
    organizationId: string,
    projectId: string,
    id: string,
    overlapHours: number,
  ) {
    return this.prisma.$transaction(async (tx) => {
      // One rotation at a time per endpoint.
      const found = await tx.$executeRaw`
        SELECT 1 FROM endpoints
        WHERE project_id = ${projectId}::uuid AND id = ${id}::uuid AND deleted_at IS NULL
        FOR NO KEY UPDATE`;
      if (found === 0) throw new NotFoundException();

      const now = Date.now();
      const expiresAt = new Date(now + overlapHours * 60 * 60 * 1000);
      // Secrets from earlier rotations may end sooner, but never later.
      await tx.endpointSecret.updateMany({
        where: {
          projectId,
          endpointId: id,
          OR: [{ expiresAt: null }, { expiresAt: { gt: expiresAt } }],
        },
        data: { expiresAt },
      });
      const valid = await tx.endpointSecret.count({
        where: { projectId, endpointId: id, expiresAt: { gt: new Date(now) } },
      });
      if (valid >= MAX_VALID_SECRETS) {
        throw new ConflictException(
          'Too many old secrets are still valid. Rotate with overlapHours 0 to end them',
        );
      }

      const secret = await this.createSecret(tx, projectId, id);
      await recordAudit(tx, actor, {
        organizationId,
        projectId,
        action: 'endpoint.secret_rotated',
        targetType: 'endpoint',
        targetId: id,
        metadata: { overlapHours },
      });
      return { secret, previousSecretExpiresAt: expiresAt };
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

  private assertPublicUrl(url: string): void {
    if (this.allowPrivate || looksPublic(new URL(url))) return;
    throw new BadRequestException('url must be a public address');
  }

  private async createSecret(
    tx: Prisma.TransactionClient,
    projectId: string,
    endpointId: string,
  ): Promise<string> {
    const secret = `whsec_${randomToken()}`;
    await tx.endpointSecret.create({
      data: { projectId, endpointId, ...this.keyring.seal(secret, endpointId) },
    });
    return secret;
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
