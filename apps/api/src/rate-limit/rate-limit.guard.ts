import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/request-context.js';
import { RateLimiter } from './rate-limiter.js';

/**
 * Limits every authenticated route by its caller. Public routes have no caller,
 * so the ones that need a limit take it themselves (see AuthController).
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(private readonly limiter: RateLimiter) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const { apiKey, userId } = http.getRequest<AuthenticatedRequest>();
    const response = http.getResponse<Response>();
    if (apiKey) {
      // By project, so creating more keys does not raise the limit.
      await this.limiter.take(response, 'events', apiKey.projectId);
    } else if (userId) {
      await this.limiter.take(response, 'user', userId);
    }
    return true;
  }
}
