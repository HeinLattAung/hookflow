import { randomUUID } from 'node:crypto';
import { Prisma } from '@hookflow/database';
import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { conflictOnDuplicate } from '../common/conflict.js';
import { PrismaService } from '../database/prisma.service.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import { hashPassword, verifyPassword } from './passwords.js';
import { randomToken, sha256 } from './tokens.js';

const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
/** Two tabs may refresh at once. That is a lost race, not a stolen token. */
const REUSE_GRACE_MS = 10_000;

export interface Session {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register({ email, name, password }: RegisterInput): Promise<Session> {
    const passwordHash = await hashPassword(password);
    const user = await conflictOnDuplicate(
      this.prisma.user.create({ data: { email, name, passwordHash } }),
      'This email is already registered',
    );
    return this.startSession(user.id);
  }

  async login({ email, password }: LoginInput): Promise<Session> {
    // Raw SQL to use the index on lower(email).
    const [user] = await this.prisma.$queryRaw<
      { id: string; password_hash: string }[]
    >`SELECT id, password_hash FROM users WHERE lower(email) = ${email}`;
    if (!(await verifyPassword(user?.password_hash, password)) || !user) {
      throw new UnauthorizedException('Wrong email or password');
    }
    return this.startSession(user.id);
  }

  /**
   * Swaps a refresh token for a new one. Each token works once: seeing a spent
   * one again means it was copied, so the whole session ends.
   */
  async refresh(refreshToken: string): Promise<Session> {
    const next = await this.withSession(refreshToken, async (tx, token) => {
      const now = new Date();
      if (token.revokedAt || token.expiresAt <= now) return null;
      if (token.usedAt) {
        if (now.getTime() - token.usedAt.getTime() > REUSE_GRACE_MS) {
          await this.revokeFamily(tx, token.familyId);
          this.logger.warn(`Refresh token reused by user ${token.userId}`);
        }
        return null;
      }
      await tx.refreshToken.update({
        where: { id: token.id },
        data: { usedAt: now },
      });
      // Same expiry: a session ends 30 days after login, however active it is.
      return this.createRefreshToken(tx, token);
    });
    if (!next) throw new UnauthorizedException();
    return this.toSession(next);
  }

  async logout(refreshToken: string): Promise<void> {
    await this.withSession(refreshToken, (tx, token) =>
      this.revokeFamily(tx, token.familyId),
    );
  }

  private async startSession(userId: string): Promise<Session> {
    return this.toSession(
      await this.createRefreshToken(this.prisma, {
        userId,
        familyId: randomUUID(),
        expiresAt: new Date(Date.now() + SESSION_MS),
      }),
    );
  }

  /** Runs one change at a time per session, so logout cannot miss a new token. */
  private async withSession<T>(
    refreshToken: string,
    work: (
      tx: Prisma.TransactionClient,
      token: Prisma.RefreshTokenGetPayload<object>,
    ) => Promise<T>,
  ): Promise<T | null> {
    const where = { tokenHash: sha256(refreshToken) };
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.refreshToken.findUnique({ where });
      if (!found) return null;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${found.familyId}, 0))`;
      // Read again: it may have changed while waiting for the lock.
      return work(tx, await tx.refreshToken.findUniqueOrThrow({ where }));
    });
  }

  private async revokeFamily(
    tx: Prisma.TransactionClient,
    familyId: string,
  ): Promise<void> {
    await tx.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async createRefreshToken(
    tx: Prisma.TransactionClient,
    session: { userId: string; familyId: string; expiresAt: Date },
  ) {
    const { userId, familyId, expiresAt } = session;
    const refreshToken = randomToken();
    await tx.refreshToken.create({
      data: { userId, familyId, expiresAt, tokenHash: sha256(refreshToken) },
    });
    return { userId, refreshToken, expiresAt };
  }

  private async toSession(token: {
    userId: string;
    refreshToken: string;
    expiresAt: Date;
  }): Promise<Session> {
    const { userId, refreshToken, expiresAt } = token;
    const accessToken = await this.jwt.signAsync({ sub: userId });
    return { accessToken, refreshToken, expiresAt };
  }
}
