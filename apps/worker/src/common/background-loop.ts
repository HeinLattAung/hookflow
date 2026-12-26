import { setTimeout as sleep } from 'node:timers/promises';
import {
  type BeforeApplicationShutdown,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';

const ERROR_MS = 2000;

/** Repeats a task while the worker runs. Safe to run in any number of workers. */
export abstract class BackgroundLoop
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  protected readonly logger = new Logger(this.constructor.name);
  private readonly stop = new AbortController();
  private loop = Promise.resolve();

  /** Does one round and returns how many milliseconds to wait before the next. */
  protected abstract runOnce(): Promise<number>;

  onApplicationBootstrap(): void {
    this.loop = this.run();
  }

  /** Finishes the current round before the connections close. */
  async beforeApplicationShutdown(): Promise<void> {
    this.stop.abort();
    await this.loop;
  }

  private async run(): Promise<void> {
    const { signal } = this.stop;
    while (!signal.aborted) {
      let delay = ERROR_MS;
      try {
        delay = await this.runOnce();
      } catch (error) {
        this.logger.error('Failed, will try again', error);
      }
      await sleep(delay, undefined, { signal }).catch(() => undefined);
    }
  }
}
