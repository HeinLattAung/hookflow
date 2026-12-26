import type { WorkerEnv } from '@hookflow/config';
import { SecretKeyring } from '@hookflow/shared';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BackgroundLoop } from '../common/background-loop.js';
import { PrismaService } from '../database/prisma.service.js';

const BATCH_SIZE = 100;
/** Keeps looking: an API that has not restarted yet still uses the old key. */
const IDLE_MS = 60_000;

/** Re-encrypts signing secrets while PREVIOUS_ENCRYPTION_KEY is set. */
@Injectable()
export class KeyRotationService extends BackgroundLoop {
  private readonly keyring: SecretKeyring;
  private moved = 0;
  private reported = false;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<WorkerEnv, true>,
  ) {
    super();
    this.keyring = SecretKeyring.fromConfig(config);
  }

  protected async runOnce(): Promise<number> {
    if (this.keyring.previousVersion === null) return IDLE_MS;
    const count = await this.reencryptBatch();
    this.moved += count;
    if (count === BATCH_SIZE) return 0;
    if (count > 0 || !this.reported) {
      this.reported = true;
      this.logger.log(
        `Encryption key rotation: ${this.moved} secrets re-encrypted, all now use version ${this.keyring.version}`,
      );
    }
    return IDLE_MS;
  }

  /** Returns how many secrets it moved to the current key. */
  reencryptBatch(): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const secrets = await tx.$queryRaw<
        {
          projectId: string;
          id: string;
          endpointId: string;
          ciphertext: Uint8Array<ArrayBuffer>;
          nonce: Uint8Array<ArrayBuffer>;
          authTag: Uint8Array<ArrayBuffer>;
          keyVersion: number;
        }[]
      >`
        SELECT project_id AS "projectId", id, endpoint_id AS "endpointId",
          ciphertext, nonce, auth_tag AS "authTag", key_version AS "keyVersion"
        FROM endpoint_secrets
        WHERE key_version = ${this.keyring.previousVersion}
        LIMIT ${BATCH_SIZE}
        FOR UPDATE SKIP LOCKED`;
      for (const { projectId, id, endpointId, ...sealed } of secrets) {
        const secret = this.keyring.open(sealed, endpointId);
        await tx.endpointSecret.update({
          where: { projectId_id: { projectId, id } },
          data: this.keyring.seal(secret, endpointId),
        });
      }
      return secrets.length;
    });
  }
}
