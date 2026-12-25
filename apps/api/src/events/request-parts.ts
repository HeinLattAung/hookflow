import {
  BadRequestException,
  createParamDecorator,
  type ExecutionContext,
  type RawBodyRequest,
} from '@nestjs/common';
import type { Request } from 'express';

/** The request body exactly as it was sent. */
export const RawBodyText = createParamDecorator(
  (_: unknown, context: ExecutionContext): string => {
    const { rawBody } = context
      .switchToHttp()
      .getRequest<RawBodyRequest<Request>>();
    if (!rawBody) throw new BadRequestException('A JSON body is required');
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(rawBody);
      // Express also accepts UTF-16, which can look like UTF-8 with NUL bytes.
      if (text.includes('\0')) throw new TypeError();
      return text;
    } catch {
      throw new BadRequestException('The body must be UTF-8');
    }
  },
);

/** The Idempotency-Key header. A repeated header arrives joined, and is refused. */
export const IdempotencyKey = createParamDecorator(
  (_: unknown, context: ExecutionContext): string | undefined => {
    const key = context
      .switchToHttp()
      .getRequest<Request>()
      .get('idempotency-key');
    if (key !== undefined && !/^[\x21-\x7e]{1,255}$/.test(key)) {
      throw new BadRequestException(
        'Idempotency-Key must be 1 to 255 characters without spaces',
      );
    }
    return key;
  },
);
