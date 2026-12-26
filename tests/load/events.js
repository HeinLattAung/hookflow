// The k6 side of the load test: sends events at a fixed rate, however slowly the
// API answers. run.ts starts everything and checks the result.
import { check } from 'k6';
import http from 'k6/http';

const keys = __ENV.KEYS.split(',');
const rate = Number(__ENV.RATE);

export const options = {
  scenarios: {
    events: {
      executor: 'constant-arrival-rate',
      rate,
      duration: `${__ENV.SECONDS}s`,
      preAllocatedVUs: 100,
      maxVUs: 400,
    },
  },
  thresholds: {
    http_req_failed: ['rate==0'],
    http_req_duration: ['p(95)<100', 'p(99)<250'],
    dropped_iterations: ['count==0'], // k6 itself kept up
  },
  summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max'],
};

export default function () {
  const response = http.post(
    `${__ENV.API_URL}/v1/events`,
    JSON.stringify({
      eventType: 'order.created',
      data: { orderId: `${__VU}-${__ITER}`, items: [{ sku: 'mug', qty: 2 }] },
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        // Each project may send 100 events a second.
        Authorization: `Bearer ${keys[(__VU + __ITER) % keys.length]}`,
        'Idempotency-Key': `${__VU}-${__ITER}`,
      },
    },
  );
  check(response, { accepted: ({ status }) => status === 202 });
}
