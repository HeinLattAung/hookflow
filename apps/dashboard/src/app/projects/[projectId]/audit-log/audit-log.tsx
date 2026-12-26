'use client';

import { Select } from '@/components/forms';
import { Fetching } from '@/components/states';
import { Button, Empty, Heading, LoadMore, Panel } from '@/components/ui';
import { sentenceOf } from '@/lib/audit';
import { clockTime, dayName, fullTime } from '@/lib/format';
import type { AuditEntry, Organization } from '@/lib/types';
import { useFilters } from '@/lib/use-filters';
import { usePages } from '@/lib/use-pages';
import { useProject } from '@/lib/use-project';

export function AuditLog() {
  const { organization, can } = useProject();
  return (
    <>
      <Heading title="Audit log" />
      {organization &&
        (can('admin') ? (
          <Log organization={organization} />
        ) : (
          <p className="text-soft">
            Only admins and owners can see who changed what.
          </p>
        ))}
    </>
  );
}

function Log({ organization }: { organization: Organization }) {
  const { filters, set, isFiltered } = useFilters('about');
  const entries = usePages<AuditEntry>(
    ['organizations', organization.id, 'audit-logs'],
    `/v1/organizations/${organization.id}/audit-logs`,
    filters,
  );
  const days = Map.groupBy(entries.rows ?? [], ({ createdAt }) =>
    dayName(createdAt),
  );
  return (
    <>
      <div className="-mt-3 mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="text-soft">
          Who changed what in {organization.name}, in all its projects.
        </p>
        <Select
          label="About"
          hideLabel
          value={filters.about}
          onChange={(value) => set('about', value)}
          options={[
            ['', 'All changes'],
            ['members', 'Members and roles'],
            ['projects', 'Projects'],
            ['endpoints', 'Endpoints'],
            ['api_keys', 'API keys'],
            ['replays', 'Sent again'],
          ]}
        />
      </div>
      <Fetching query={entries} />
      <Panel>
        {entries.rows?.length === 0 && (
          <Empty
            title="No such changes yet"
            action={
              isFiltered && (
                <Button onClick={() => set('about', '')}>
                  See all changes
                </Button>
              )
            }
          >
            Every change to members, projects, endpoints and API keys is written
            down here.
          </Empty>
        )}
        {[...days].map(([day, rows]) => (
          <section key={day} className="mb-6">
            <h2 className="px-3 pb-2 text-small font-medium text-soft">
              {day}
            </h2>
            <ul className="divide-y divide-line border-y border-line">
              {rows.map((entry) => (
                <Entry key={entry.id} entry={entry} />
              ))}
            </ul>
          </section>
        ))}
        <LoadMore query={entries} />
      </Panel>
    </>
  );
}

function Entry({ entry }: { entry: AuditEntry }) {
  const { actor, projectName, ip, createdAt, action } = entry;
  const { before, target, after } = sentenceOf(entry);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 px-3 py-3">
      <p className="[overflow-wrap:anywhere]">
        <span className="font-medium">{actor?.name ?? 'An API key'}</span>{' '}
        {before}
        {target && (
          <>
            {' '}
            <span className="font-medium">{target}</span>
          </>
        )}
        {after && ` ${after}`}
      </p>
      <time
        dateTime={createdAt}
        title={fullTime(createdAt)}
        className="text-small whitespace-nowrap text-soft"
      >
        {clockTime(createdAt)}
      </time>
      <p className="col-span-2 mt-0.5 flex flex-wrap gap-x-4 text-small text-soft [overflow-wrap:anywhere]">
        {projectName && !action.startsWith('project.') && (
          <span>In {projectName}</span>
        )}
        {actor && <span>{actor.email}</span>}
        {ip && <span>From {ip}</span>}
      </p>
    </li>
  );
}
