import { Counter, createRegistry, Histogram } from '@hookflow/metrics';
import { Injectable } from '@nestjs/common';

/** What the worker counts itself. See SystemMetrics for the shared state. */
@Injectable()
export class MetricsService {
  readonly registry = createRegistry();
  private readonly registers = [this.registry];

  /**
   * outcome: succeeded, retry or dead. reason: the class of the HTTP status,
   * such as 5xx, or the error code. Never the endpoint: every customer would
   * add new time series. The dashboard has the numbers for each endpoint.
   */
  readonly attempts = new Counter({
    name: 'hookflow_delivery_attempts_total',
    help: 'Finished delivery attempts',
    labelNames: ['outcome', 'reason'],
    registers: this.registers,
  });

  readonly webhookDuration = new Histogram({
    name: 'hookflow_webhook_duration_seconds',
    help: 'Time receivers took to answer a webhook, or to fail',
    buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    registers: this.registers,
  });

  readonly firstAttemptDelay = new Histogram({
    name: 'hookflow_first_attempt_delay_seconds',
    help: 'Time from creating a delivery to starting its first attempt',
    buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 300, 1800],
    registers: this.registers,
  });

  readonly postponed = new Counter({
    name: 'hookflow_deliveries_postponed_total',
    help: 'Times a delivery waited because its endpoint is slow or busy',
    registers: this.registers,
  });

  readonly recovered = new Counter({
    name: 'hookflow_deliveries_recovered_total',
    help: 'Deliveries found after losing their worker or their job',
    labelNames: ['lost'],
    registers: this.registers,
  });
}
