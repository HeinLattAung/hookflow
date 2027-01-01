import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Response } from 'express';
import { PrismaService } from '../database/prisma.service.js';
import { clientAddress } from '../rate-limit/client-address.js';
import { RateLimiter } from '../rate-limit/rate-limiter.js';
import { KnownKeys } from './known-keys.js';
import {
  type ApiKeyIdentity,
  AUTH_MODE,
  type AuthenticatedRequest,
  type AuthMode,
} from './request-context.js';
import { API_KEY_PREFIX, sha256 } from './tokens.js';

const LAST_USED_PRECISION_MS = 60_000;

/** Runs on every route. A route is only open if it says so with @Public(). */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly knownKeys = new KnownKeys();

  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly limiter: RateLimiter,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const mode =
      this.reflector.getAllAndOverride<AuthMode | undefined>(AUTH_MODE, [
        context.getHandler(),
        context.getClass(),
      ]) ?? 'user';
    if (mode === 'public') return true;

    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    const token = /^Bearer (\S+)$/i.exec(
      request.headers.authorization ?? '',
    )?.[1];
    if (!token) throw new UnauthorizedException();

    if (mode === 'apiKey') {
      const address = clientAddress(request.ip);
      request.apiKey = await this.verifyApiKey(
        token,
        address,
        http.getResponse(),
      );
    } else request.userId = await this.verifyAccessToken(token);
    return true;
  }

  private async verifyAccessToken(token: string): Promise<string> {
    try {
      const { sub } = await this.jwt.verifyAsync<{ sub: string }>(token);
      return sub;
    } catch {
      throw new UnauthorizedException();
    }
  }

  private async verifyApiKey(
    token: string,
    address: string,
    response: Response,
  ): Promise<ApiKeyIdentity> {
    if (!token.startsWith(API_KEY_PREFIX)) throw new UnauthorizedException();
    const keyHash = sha256(token);
    const hash = Buffer.from(keyHash).toString('base64');
    // Before the lookup, or wrong keys would keep the database busy. Keys that
    // worked before pass, so a neighbour with a wrong key cannot block them.
    if (!this.knownKeys.has(hash)) {
      await this.limiter.take(response, 'unknownKey', address);
    }
    const key = await this.prisma.apiKey.findUnique({
      where: { keyHash },
      include: { project: { select: { deletedAt: true } } },
    });
    const now = new Date();
    if (
      !key ||
      key.revokedAt ||
      key.project.deletedAt ||
      (key.expiresAt && key.expiresAt <= now)
    ) {
      this.knownKeys.delete(hash);
      throw new UnauthorizedException();
    }
    this.knownKeys.add(hash);

    const { projectId, id, name } = key;
    // Not on every request: that would turn each read into a write.
    const stale = new Date(now.getTime() - LAST_USED_PRECISION_MS);
    if (!key.lastUsedAt || key.lastUsedAt < stale) {
      await this.prisma.apiKey.update({
        where: { projectId_id: { projectId, id } },
        data: { lastUsedAt: now },
      });
    }
    return { projectId, id, name };
  }
}
