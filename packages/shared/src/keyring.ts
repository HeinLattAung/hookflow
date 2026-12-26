import { openSecret, sealSecret, type SealedSecret } from './secret-box.js';

export interface KeyringEnv {
  ENCRYPTION_KEY: string;
  ENCRYPTION_KEY_VERSION: number;
  PREVIOUS_ENCRYPTION_KEY?: string;
}

export type StoredSecret = SealedSecret & { keyVersion: number };

/** Encrypts with the current key, and still decrypts with the one before it. */
export class SecretKeyring {
  readonly version: number;
  /** The version that is being replaced, or null outside a key rotation. */
  readonly previousVersion: number | null;
  private readonly keys = new Map<number, Buffer>();

  constructor(env: KeyringEnv) {
    this.version = env.ENCRYPTION_KEY_VERSION;
    this.keys.set(this.version, Buffer.from(env.ENCRYPTION_KEY, 'base64'));
    this.previousVersion = env.PREVIOUS_ENCRYPTION_KEY
      ? this.version - 1
      : null;
    if (this.previousVersion !== null) {
      this.keys.set(
        this.previousVersion,
        Buffer.from(env.PREVIOUS_ENCRYPTION_KEY ?? '', 'base64'),
      );
    }
  }

  static fromConfig(config: {
    get<K extends keyof KeyringEnv>(
      name: K,
      options: { infer: true },
    ): KeyringEnv[K];
  }): SecretKeyring {
    return new SecretKeyring({
      ENCRYPTION_KEY: config.get('ENCRYPTION_KEY', { infer: true }),
      ENCRYPTION_KEY_VERSION: config.get('ENCRYPTION_KEY_VERSION', {
        infer: true,
      }),
      PREVIOUS_ENCRYPTION_KEY: config.get('PREVIOUS_ENCRYPTION_KEY', {
        infer: true,
      }),
    });
  }

  seal(secret: string, context: string): StoredSecret {
    return {
      ...sealSecret(secret, this.key(this.version), context),
      keyVersion: this.version,
    };
  }

  open(secret: StoredSecret, context: string): string {
    return openSecret(secret, this.key(secret.keyVersion), context);
  }

  private key(version: number): Buffer {
    const key = this.keys.get(version);
    if (!key) throw new Error(`No encryption key with version ${version}`);
    return key;
  }
}
