import { useState } from 'react';
import { Segments } from '@/components/segments';
import { Timetable } from '@/components/timetable';
import { signsOf } from '@/lib/signs';
import { doorOf } from '@/lib/timetable';
import type { Analytics, DeliveryStatus, LateDelivery } from '@/lib/types';

const MINUTE = 60_000;
const START = new Date(2026, 0, 5, 9).getTime();
const at = (minutes: number) =>
  new Date(START + minutes * MINUTE).toISOString();
/** Minutes from the first attempt to each of the five. */
const WAITS = [0, 0.1, 0.7, 3.2, 14.8];

const ENDPOINTS = ['warehouse', 'billing', 'email'].map((name) => ({
  id: name,
  url: `https://${name}.example.com/hooks`,
}));
const SIGNS = signsOf(ENDPOINTS);

const late = (
  minute: number,
  status: DeliveryStatus,
  attemptCount: number,
): LateDelivery => ({
  id: `${minute}`,
  endpointId: 'warehouse',
  eventType: 'order.created',
  status,
  attemptCount,
  attemptTimes: WAITS.slice(0, attemptCount).map((wait) => at(minute + wait)),
  nextAttemptAt:
    status === 'pending' ? at(minute + WAITS[attemptCount]!) : null,
  createdAt: at(minute),
});

/** An outage from 9:15 to 9:36. */
const ROUTES = [
  late(15, 'dead', 5),
  late(17, 'dead', 5),
  late(21, 'dead', 5),
  late(24, 'succeeded', 5),
  late(28, 'succeeded', 5),
  late(35, 'succeeded', 4),
  late(50, 'pending', 4),
];

const EMPTY = { succeeded: 0, late: 0, unfinished: 0, dead: 0, canceled: 0 };

/** The same invented hour, with single deliveries or as totals. */
function sample(asTotals: boolean): Analytics {
  const minutes = Array.from({ length: 60 }, (_, index) => index);
  const warehouse = minutes.map((index) => {
    const route = ROUTES.find(({ createdAt }) => createdAt === at(index));
    if (!route) {
      const isDown = index >= 15 && index < 38;
      return { ...EMPTY, index, succeeded: isDown ? 0 : index % 3 };
    }
    const hasArrived = route.status === 'succeeded';
    return {
      ...EMPTY,
      index,
      succeeded: hasArrived ? 1 : 0,
      late: hasArrived ? 1 : 0,
      dead: route.status === 'dead' ? 1 : 0,
      unfinished: route.status === 'pending' ? 1 : 0,
    };
  });
  const billing = minutes.map((index) => ({
    ...EMPTY,
    index,
    succeeded: index % 4,
  }));
  const add = (counts: (typeof EMPTY)[]) =>
    counts.reduce(
      (sum, next) => ({
        succeeded: sum.succeeded + next.succeeded,
        late: sum.late + next.late,
        unfinished: sum.unfinished + next.unfinished,
        dead: sum.dead + next.dead,
        canceled: sum.canceled + next.canceled,
      }),
      EMPTY,
    );
  const lane = (
    endpointId: string,
    buckets: typeof warehouse,
    routes: LateDelivery[],
  ) => ({
    endpointId,
    buckets,
    deliveries: add(buckets),
    successRate: null,
    responseMs: null,
    routes: asTotals ? null : routes,
  });
  return {
    since: at(0),
    until: at(60),
    bucketSeconds: 60,
    events: 0,
    successRate: null,
    responseMs: null,
    openFailures: [],
    deliveries: add([...warehouse, ...billing]),
    buckets: minutes.map((index) => ({
      start: at(index),
      ...add([warehouse[index]!, billing[index]!]),
    })),
    endpoints: [
      lane('warehouse', warehouse, ROUTES),
      lane('billing', billing, []),
    ],
  };
}

export default function TimetableSample() {
  const [view, setView] = useState('single');
  const hour = sample(false);
  return (
    <Timetable
      analytics={sample(view === 'totals')}
      endpoints={ENDPOINTS.map((endpoint, number) => ({
        ...endpoint,
        shop: { sign: SIGNS.get(endpoint.id)!, number },
        door: doorOf(hour, endpoint.id),
      }))}
      hrefOf={() => '/design'}
    >
      <Segments
        label="Drawn as"
        value={view}
        onChange={setView}
        options={[
          ['single', 'Single deliveries'],
          ['totals', 'Totals'],
        ]}
      />
    </Timetable>
  );
}
