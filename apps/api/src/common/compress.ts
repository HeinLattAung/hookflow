import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { mergeMap } from 'rxjs';

const compress = promisify(gzip);

/**
 * For a long answer that the dashboard asks for again every few seconds. Not
 * for answers with secrets: their compressed length can give them away.
 */
@Injectable()
export class Compress implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const http = context.switchToHttp();
    const response = http.getResponse<Response>();
    response.vary('Accept-Encoding');
    if (!http.getRequest<Request>().acceptsEncodings('gzip')) {
      return next.handle();
    }
    return next.handle().pipe(
      mergeMap(async (body: unknown) => {
        const bytes = await compress(JSON.stringify(body));
        response.setHeader('Content-Encoding', 'gzip');
        return new StreamableFile(bytes, {
          type: 'application/json; charset=utf-8',
          length: bytes.length,
        });
      }),
    );
  }
}
