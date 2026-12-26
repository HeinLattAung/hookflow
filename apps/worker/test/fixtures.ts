import { randomBytes, randomUUID } from 'node:crypto';
import { SecretKeyring } from '@hookflow/shared';
import { ConfigService } from '@nestjs/config';
import { inject } from 'vitest';
import type { PrismaService } from '../src/database/prisma.service.js';

// Database 15, so tests never touch the jobs of a running worker.
export const redisUrl = new URL(inject('redisUrl'));
redisUrl.pathname = '/15';
export const env = {
  DATABASE_URL: inject('databaseUrl'),
  REDIS_URL: redisUrl.href,
  ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  ENCRYPTION_KEY_VERSION: 1,
  ALLOW_PRIVATE_ENDPOINTS: true, // the receiver runs on this computer
};
export const config = new ConfigService<never, true>(env);
export const keyring = new SecretKeyring(env);

// PostgreSQL decides what is due, and its clock may run slightly behind ours.
export const aMomentAgo = () => new Date(Date.now() - 1000);

export async function createEndpoint(prisma: PrismaService, url: string) {
  const organization = await prisma.organization.create({
    data: { name: 'Test', slug: randomUUID() },
  });
  const { id: projectId } = await prisma.project.create({
    data: { organizationId: organization.id, name: 'Test', slug: 'test' },
  });
  const { id: endpointId } = await prisma.endpoint.create({
    data: { projectId, url, subscribedEvents: ['*'] },
  });
  const secret = await addSecret(prisma, projectId, endpointId);
  return { projectId, endpointId, secret };
}

export async function addSecret(
  prisma: PrismaService,
  projectId: string,
  endpointId: string,
  expiresAt?: Date,
) {
  const secret = `whsec_${randomUUID()}`;
  await prisma.endpointSecret.create({
    data: {
      projectId,
      endpointId,
      expiresAt,
      ...keyring.seal(secret, endpointId),
    },
  });
  return secret;
}
