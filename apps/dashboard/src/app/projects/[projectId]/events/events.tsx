'use client';

import { useParams } from 'next/navigation';
import { type ReactNode, useMemo } from 'react';
import { EventResult } from '@/components/event-result';
import { Field } from '@/components/forms';
import { Inset, List, ListBody, ListHeader, Split } from '@/components/split';
import { Fetching } from '@/components/states';
import { Button, Empty, LoadMore } from '@/components/ui';
import type { EventSummary } from '@/lib/types';
import { useFilters } from '@/lib/use-filters';
import { usePages } from '@/lib/use-pages';
import { useProject } from '@/lib/use-project';

export function Events({ children }: { children: ReactNode }) {
  const { eventId } = useParams<{ eventId?: string }>();
  const { projectId, path } = useProject();
  const { filters, set, isFiltered, query } = useFilters('eventType');
  const { query: events, rows } = usePages<EventSummary>(
    [projectId, 'events'],
    `${path}/events`,
    filters,
  );
  const base = `/projects/${projectId}/events`;
  const items = useMemo(
    () =>
      (rows ?? []).map((event) => ({
        id: event.id,
        createdAt: event.createdAt,
        href: `${base}/${event.id}${query}`,
        title: event.eventType,
        note: <EventResult deliveries={event.deliveries} />,
      })),
    [rows, base, query],
  );
  const list = (
    <>
      <ListHeader title="Events">
        <form
          // Starts again when the filter changes, for example with Back.
          key={filters.eventType}
          role="search"
          className="flex min-w-0 flex-[0_1_27rem] gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            set('eventType', String(form.get('eventType')).trim());
          }}
        >
          <div className="min-w-0 flex-1">
            <Field
              name="eventType"
              label="Event type"
              hideLabel
              placeholder="Filter by event type"
              defaultValue={filters.eventType}
            />
          </div>
          <Button type="submit">Filter</Button>
          {isFiltered && (
            <Button onClick={() => set('eventType', '')}>Clear</Button>
          )}
        </form>
      </ListHeader>
      <ListBody>
        {(events.isLoading || events.error) && (
          <Inset>
            <div className="px-3 py-4">
              <Fetching query={events} />
            </div>
          </Inset>
        )}
        {rows?.length === 0 && (
          <Inset>
            <Empty
              title={isFiltered ? 'No events of this type' : 'No events yet'}
            >
              {isFiltered
                ? 'Event types must match exactly.'
                : 'Events appear here as soon as your server sends them.'}
            </Empty>
          </Inset>
        )}
        {/* Other filters make another list, not new rows in this one. */}
        <List key={query} label="Events" openId={eventId} items={items} />
        <Inset>
          <LoadMore query={events} />
        </Inset>
      </ListBody>
    </>
  );
  return (
    <Split
      title="Events"
      openId={eventId}
      back={{ href: base + query, text: 'All events' }}
      list={list}
    >
      {children}
    </Split>
  );
}
