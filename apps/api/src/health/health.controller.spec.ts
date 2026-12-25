import { Logger, ServiceUnavailableException } from '@nestjs/common';
import type { PrismaService } from '../database/prisma.service.js';
import { HealthController } from './health.controller.js';

const controllerWith = ($queryRaw: () => Promise<unknown>) =>
  new HealthController({ $queryRaw } as unknown as PrismaService);

describe('HealthController', () => {
  it('is ready when PostgreSQL answers', async () => {
    const controller = controllerWith(() => Promise.resolve([]));
    await expect(controller.ready()).resolves.toEqual({ status: 'ok' });
  });

  it('is alive but not ready when PostgreSQL is down', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const controller = controllerWith(() => Promise.reject(new Error('down')));
    expect(controller.live()).toEqual({ status: 'ok' });
    await expect(controller.ready()).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
});
