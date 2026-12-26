import { createRegistry, Histogram } from '@hookflow/metrics';
import { Injectable } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

@Injectable()
export class MetricsService {
  readonly registry = createRegistry();

  private readonly requests = new Histogram({
    name: 'hookflow_http_request_duration_seconds',
    help: 'Time to answer a request to the API',
    labelNames: ['method', 'route', 'status'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [this.registry],
  });

  /** Express middleware. It must come first, to time everything after it. */
  readonly measure = (
    request: Request,
    response: Response,
    next: NextFunction,
  ): void => {
    const start = performance.now();
    // "close" also comes if the client hangs up before the answer.
    response.once('close', () => {
      // The pattern, such as /v1/projects/:projectId. The real path has IDs in
      // it, and each one would become a time series of its own.
      const { path } = (request.route ?? {}) as { path?: string };
      const route = path ?? 'none';
      this.requests.observe(
        {
          // Clients can invent methods, but a route only matches its own.
          method: path ? request.method : 'none',
          route,
          status: response.writableFinished ? response.statusCode : 'aborted',
        },
        (performance.now() - start) / 1000,
      );
    });
    next();
  };
}
