'use client';

import { Book } from '@/components/page-drawings';
import { Lead, PageTop } from '@/components/page-top';
import { Select } from '@/components/select';
import { Fetching } from '@/components/states';
import { Button, Empty, LoadMore, Panel } from '@/components/ui';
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
      <PageTop title="Audit log" drawing={<Book />}>
        {organization && (
          <Lead>
            {can('admin')
              ? `Who changed what in ${organization.name}, in all its projects.`
              : 'Only admins and owners can see who changed what.'}
          </Lead>
        )}
      </PageTop>
      {organization && can('admin') && <Log organization={organization} />}
    </>
  );
}

function Log({ organization }: { organization: Organization }) {
  const { filters, set, isFiltered } = useFilters('about');
  const { query: entries, rows } = usePages<AuditEntry>(
    ['organizations', organization.id, 'audit-logs'],
    `/v1/organizations/${organization.id}/audit-logs`,
    filters,
  );
  const days = Map.groupBy(rows ?? [], ({ createdAt }) => dayName(createdAt));
  return (
    <div className="max-w-5xl">
      <div className="mb-6">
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
        {rows?.length === 0 && (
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
          <section key={day} className="mb-10">
            <h2 className="headline px-3 pb-3 text-section">{day}</h2>
            <ul className="divide-y divide-line border-y border-line">
              {rows.map((entry) => (
                <Entry key={entry.id} entry={entry} />
              ))}
            </ul>
          </section>
        ))}
        <LoadMore query={entries} />
      </Panel>
    </div>
  );
}

function Entry({ entry }: { entry: AuditEntry }) {
  const { actor, projectName, ip, createdAt, action } = entry;
  const { before, target, after } = sentenceOf(entry);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 px-3 py-3">
      <p className="[overflow-wrap:anywhere]">
        <span className="font-semibold">{actor?.name ?? 'An API key'}</span>{' '}
        {before}
        {target && (
          <>
            {' '}
            <span className="font-semibold">{target}</span>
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
