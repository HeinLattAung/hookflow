import { Logger } from '@nestjs/common';
import type { PrismaService } from '../database/prisma.service.js';
import type { DeliveryQueue } from './delivery-queue.js';
import { OutboxPublisher } from './outbox-publisher.js';

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('OutboxPublisher', () => {
  it('leaves PostgreSQL alone while Redis is down, and still stops', async () => {
    const $transaction = vi.fn();
    const publisher = new OutboxPublisher(
      { $transaction } as unknown as PrismaService,
      { isReady: false } as DeliveryQueue,
    );
    publisher.onApplicationBootstrap();
    await settle();
    await publisher.beforeApplicationShutdown();
    expect($transaction).not.toHaveBeenCalled();
  });

  it('survives a failed batch', async () => {
    const log = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const $transaction = vi.fn().mockRejectedValue(new Error('down'));
    const publisher = new OutboxPublisher(
      { $transaction } as unknown as PrismaService,
      { isReady: true } as DeliveryQueue,
    );
    publisher.onApplicationBootstrap();
    await settle();
    await expect(
      publisher.beforeApplicationShutdown(),
    ).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledOnce();
  });
});
