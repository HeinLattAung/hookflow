'use client';

import { StatusBadge } from '@/components/delivery-status';
import { Cell, Row, RowLink, Table } from '@/components/table';
import {
  Button,
  Empty,
  Heading,
  LoadMore,
  Notice,
  Panel,
  Time,
} from '@/components/ui';
import type { DeliveryStatus, EventSummary } from '@/lib/types';
import { useFilters } from '@/lib/use-filters';
import { usePages } from '@/lib/use-pages';
import { useProject } from '@/lib/use-project';

export function Events() {
  const { projectId, path } = useProject();
  const { filters, set, isFiltered } = useFilters('eventType');
  const events = usePages<EventSummary>(
    [projectId, 'events'],
    `${path}/events`,
    filters,
  );
  return (
    <>
      <Heading title="Events">
        <form
          // Starts again when the filter changes, for example with Back.
          key={filters.eventType}
          role="search"
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            set('eventType', String(form.get('eventType')).trim());
          }}
        >
          <input
            name="eventType"
            aria-label="Event type"
            placeholder="order.created"
            defaultValue={filters.eventType}
            className="w-52 rounded-md border border-grey bg-surface px-3 py-1.5 text-sm placeholder:text-grey"
          />
          <Button type="submit">Filter</Button>
          {isFiltered && (
            <Button onClick={() => set('eventType', '')}>Clear</Button>
          )}
        </form>
      </Heading>
      <Notice error={events.error} />
      {events.rows && (
        <Panel>
          {events.rows.length === 0 ? (
            <Empty
              title={isFiltered ? 'No events of this type' : 'No events yet'}
            >
              {isFiltered
                ? 'Event types must match exactly.'
                : 'Events appear here as soon as your server sends them.'}
            </Empty>
          ) : (
            <Table columns={['Type', 'Deliveries', 'Received']}>
              {events.rows.map((event) => (
                <Row key={event.id}>
                  <Cell>
                    <RowLink href={`/projects/${projectId}/events/${event.id}`}>
                      {event.eventType}
                    </RowLink>
                  </Cell>
                  <Cell>
                    <Summary deliveries={event.deliveries} />
                  </Cell>
                  <Cell className="text-muted">
                    <Time value={event.createdAt} />
                  </Cell>
                </Row>
              ))}
            </Table>
          )}
          <LoadMore query={events} />
        </Panel>
      )}
    </>
  );
}

/** One badge per status, with a number if there are several. */
function Summary({ deliveries }: Pick<EventSummary, 'deliveries'>) {
  const counts = new Map<DeliveryStatus, number>();
  for (const { status } of deliveries) {
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  if (counts.size === 0) {
    return <span className="text-muted">No endpoint wanted it</span>;
  }
  return (
    <span className="flex flex-wrap gap-2">
      {[...counts].map(([status, count]) => (
        <span key={status} className="flex items-center gap-1">
          {count > 1 && <span className="tabular-nums">{count}</span>}
          <StatusBadge status={status} />
        </span>
      ))}
    </span>
  );
}
