import type { ApiEnv } from '@hookflow/config';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Ip,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import type { CookieOptions, Request, Response } from 'express';
import { PrismaService } from '../database/prisma.service.js';
import {
  type LoginInput,
  loginSchema,
  type RegisterInput,
  registerSchema,
} from './auth.schemas.js';
import { AuthService, type Session } from './auth.service.js';
import { clientAddress } from '../rate-limit/client-address.js';
import { RateLimiter } from '../rate-limit/rate-limiter.js';
import { type Actor, CurrentActor, Public } from './request-context.js';
import { sha256 } from './tokens.js';

export const REFRESH_COOKIE = 'hookflow_refresh';

@ApiTags('auth')
@Controller('v1')
export class AuthController {
  private readonly cookieOptions: CookieOptions;

  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
    private readonly limiter: RateLimiter,
    config: ConfigService<ApiEnv, true>,
  ) {
    this.cookieOptions = {
      httpOnly: true, // page scripts cannot read it
      sameSite: 'strict', // other sites cannot send it
      secure: config.get('NODE_ENV', { infer: true }) === 'production',
      path: '/v1/auth',
    };
  }

  @Public()
  @Post('auth/register')
  async register(
    @Body({ schema: registerSchema }) input: RegisterInput,
    @Ip() ip: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.limiter.take(response, 'register', clientAddress(ip));
    return this.respond(response, await this.auth.register(input));
  }

  @Public()
  @HttpCode(200)
  @Post('auth/login')
  async login(
    @Body({ schema: loginSchema }) input: LoginInput,
    @Ip() ip: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const address = clientAddress(ip);
    // Hashed, so Redis holds no email addresses.
    const account = Buffer.from(sha256(input.email)).toString('hex');
    // The account comes last: a blocked address must not use up its allowance.
    await this.limiter.take(response, 'loginAddress', address);
    await this.limiter.take(response, 'loginPair', `${address}:${account}`);
    await this.limiter.take(response, 'loginAccount', account);
    return this.respond(response, await this.auth.login(input));
  }

  @Public()
  @ApiCookieAuth()
  @HttpCode(200)
  @Post('auth/refresh')
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.limiter.take(response, 'refresh', clientAddress(request.ip));
    const token = readRefreshToken(request);
    if (!token) throw new UnauthorizedException();
    return this.respond(response, await this.auth.refresh(token));
  }

  @Public()
  @ApiCookieAuth()
  @HttpCode(204)
  @Post('auth/logout')
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token = readRefreshToken(request);
    if (token) await this.auth.logout(token);
    response.clearCookie(REFRESH_COOKIE, this.cookieOptions);
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentActor() { userId }: Actor) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, email: true, name: true, createdAt: true },
    });
  }

  private respond(response: Response, session: Session) {
    response.cookie(REFRESH_COOKIE, session.refreshToken, {
      ...this.cookieOptions,
      expires: session.expiresAt,
    });
    return { accessToken: session.accessToken };
  }
}

function readRefreshToken(request: Request): string | undefined {
  const cookies = request.cookies as Record<string, unknown>;
  const token = cookies[REFRESH_COOKIE];
  return typeof token === 'string' ? token : undefined;
}
