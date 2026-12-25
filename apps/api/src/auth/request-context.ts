import type { MemberRole } from '@hookflow/database';
import {
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';

/** Who is acting, for permission checks and the audit log. */
export interface Actor {
  userId: string;
  ip: string | null;
}

/** The organization a request acts on, proven by the caller's membership. */
export interface OrganizationAccess {
  organizationId: string;
  role: MemberRole;
}

export interface ApiKeyIdentity {
  id: string;
  projectId: string;
  name: string;
}

export interface AuthenticatedRequest extends Request {
  userId?: string;
  access?: OrganizationAccess;
  apiKey?: ApiKeyIdentity;
}

export type AuthMode = 'user' | 'apiKey' | 'public';
export const AUTH_MODE = 'hookflow:auth-mode';
export const REQUIRED_ROLE = 'hookflow:required-role';

/** No authentication. Every other route needs a signed-in user by default. */
export const Public = () => SetMetadata(AUTH_MODE, 'public' satisfies AuthMode);

/** Authenticates with a project API key instead of a signed-in user. */
export const ApiKeyAuth = () =>
  SetMetadata(AUTH_MODE, 'apiKey' satisfies AuthMode);

/** The least role allowed. Required on every route with an organization or project id. */
export const RequireRole = (role: MemberRole) =>
  SetMetadata(REQUIRED_ROLE, role);

function requestValue<T>(
  context: ExecutionContext,
  read: (request: AuthenticatedRequest) => T | undefined,
): T {
  const value = read(context.switchToHttp().getRequest<AuthenticatedRequest>());
  if (value === undefined) {
    throw new Error('Route does not match its authentication mode');
  }
  return value;
}

export const CurrentActor = createParamDecorator(
  (_: unknown, context: ExecutionContext): Actor =>
    requestValue(context, ({ userId, ip }) =>
      userId === undefined ? undefined : { userId, ip: ip ?? null },
    ),
);

export const CurrentAccess = createParamDecorator(
  (_: unknown, context: ExecutionContext): OrganizationAccess =>
    requestValue(context, ({ access }) => access),
);

export const CurrentApiKey = createParamDecorator(
  (_: unknown, context: ExecutionContext): ApiKeyIdentity =>
    requestValue(context, ({ apiKey }) => apiKey),
);
