'use client';

import { Pencil, RefreshCw, Trash2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import { type ReactNode, useState } from 'react';
import { DeliveryRoute } from '@/components/delivery-route';
import { Route, Status } from '@/components/delivery-status';
import { Choices, Checkbox, Field } from '@/components/forms';
import { Segments } from '@/components/segments';
import { Select } from '@/components/select';
import { ROLES } from '@/lib/roles';
import type { Role } from '@/lib/types';
import { Logo } from '@/components/logo';
import { HealthStrip } from '@/components/endpoint-health';
import {
  Actions,
  Confirm,
  Dialog,
  Menu,
  SecretDialog,
} from '@/components/overlays';
import { Cell, Row, RowLink, Table } from '@/components/table';
import { Fetching } from '@/components/states';
import { toast } from '@/components/toasts';
import {
  Button,
  Code,
  CopyButton,
  Empty,
  Loading,
  Notice,
  Panel,
} from '@/components/ui';
import { UrlInRow, UrlInTitle } from '@/components/url';
import type { DeliveryStatus } from '@/lib/types';

// Its times are in the reader's time zone, which the server does not know.
const TimetableSample = dynamic(() => import('./timetable-sample'), {
  ssr: false,
});

const COLORS: [name: string, className: string, use: string][] = [
  ['ground', 'bg-ground', 'Page'],
  ['tint', 'bg-tint', 'Code, row under the pointer'],
  ['picked', 'bg-picked', 'Selected row'],
  ['line', 'bg-line', 'Dividers'],
  ['control', 'bg-control', 'Edges of fields and buttons'],
  ['ink', 'bg-ink', 'Text'],
  ['soft', 'bg-soft', 'Secondary text'],
  ['frame', 'bg-frame', 'Navigation'],
  ['frame-pick', 'bg-frame-pick', 'Current page in the navigation'],
  ['frame-soft', 'bg-frame-soft', 'Other pages in the navigation'],
  ['action', 'bg-action', 'Main button'],
  ['on-action', 'bg-on-action', 'Text on the main button'],
  ['blue', 'bg-blue', 'Delivered, focus ring'],
  ['red', 'bg-red', 'Failed, errors, deleting'],
  ['red-tint', 'bg-red-tint', 'Behind an error'],
  ['amber', 'bg-amber', 'Waiting or sending'],
];

const ROUTES: [DeliveryStatus, number, string][] = [
  ['succeeded', 1, 'On the first attempt'],
  ['succeeded', 3, 'On the third attempt'],
  ['pending', 0, 'First attempt to come'],
  ['pending', 2, 'Two failed, one to come'],
  ['processing', 2, 'Second attempt is running'],
  ['dead', 5, 'Gave up after five attempts'],
  ['dead', 1, 'Refused, not worth another try'],
  ['canceled', 2, 'Endpoint deleted meanwhile'],
];

/** What the API says about a delivery with this many finished attempts. */
function sample(status: DeliveryStatus, attemptCount: number) {
  const waits = [0, 6, 42, 190, 900].map((seconds) =>
    new Date(seconds * 1000).toISOString(),
  );
  const finished = status === 'processing' ? attemptCount - 1 : attemptCount;
  return {
    status,
    attemptCount,
    attemptTimes: waits.slice(0, finished),
    nextAttemptAt: status === 'pending' ? waits[finished]! : null,
  };
}

const LONG_URL = `https://warehouse.example.com/${'a-very-long-path/'.repeat(8)}`;
const ENDPOINTS: [string, string][] = [
  ['', 'All endpoints'],
  ['1', 'https://billing.example.com/hooks'],
  ['2', LONG_URL],
];
const ROWS: [string, DeliveryStatus, number, string, string][] = [
  ['order.created', 'succeeded', 1, 'https://billing.example.com', '48 ms'],
  ['order.paid', 'dead', 5, LONG_URL, '1,204 ms'],
  ['ဆိုင်.အသစ်', 'pending', 2, 'https://email.example.com', '–'],
];

export function Parts() {
  const [theme, setTheme] = useState('light dark');
  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Logo />
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-title-phone font-semibold sm:text-title">
            Design parts
          </h1>
          <p className="mt-2 max-w-prose text-soft">
            Every shared part in every state, with sample data. The rules are in
            DESIGN.md.
          </p>
        </div>
        <Segments
          label="Colours"
          value={theme}
          onChange={(value) => {
            setTheme(value);
            document.documentElement.style.colorScheme = value;
          }}
          options={[
            ['light dark', 'As the system'],
            ['light', 'Light'],
            ['dark', 'Dark'],
          ]}
        />
      </div>
      <Colors />
      <Type />
      <Buttons />
      <Fields />
      <Health />
      <Overlays />
      <Messages />
      <Part title="Status and route">
        <ul className="divide-y divide-line border-y border-line">
          {ROUTES.map(([status, attemptCount, text]) => (
            <li
              key={text}
              className="grid grid-cols-[7rem_7rem] items-center gap-x-6 py-2.5 sm:grid-cols-[7rem_7rem_1fr]"
            >
              <Status status={status} />
              <Route {...sample(status, attemptCount)} />
              <span className="col-span-full text-soft sm:col-auto">
                {text}
              </span>
            </li>
          ))}
        </ul>
      </Part>
      <LargeRoutes />
      <Part title="Timetable">
        <TimetableSample />
      </Part>
      <Tables />
      <Part title="Loading and empty">
        <State name="Loading, visible after 200 ms">
          <Loading rows={3} />
        </State>
        <State name="The data did not arrive">
          <Fetching
            query={{
              error: new Error('Cannot reach the API'),
              isLoading: false,
              isFetching: false,
              refetch: () => toast('Trying again'),
            }}
          />
        </State>
        <State name="Empty, with the next step">
          <Panel>
            {' '}
            <Empty
              title="No endpoints yet"
              action={<Button kind="primary">Add endpoint</Button>}
            >
              An endpoint is a URL of yours that receives webhooks.
            </Empty>
          </Panel>
        </State>
      </Part>
      <Part title="Address in a row and in a title">
        <div className="max-w-52 space-y-2">
          <UrlInRow url="https://shop.example.com/webhooks/warehouse" />
          <UrlInRow url="https://shop.example.com/webhooks/email" />
          <p className="text-section font-semibold">
            <UrlInTitle url="https://shop.example.com/webhooks/warehouse" />
          </p>
        </div>
      </Part>
      <Part title="Code">
        <Code>{`{\n  "orderId": "ord_1801",\n  "note": "မင်္ဂလာပါ"\n}`}</Code>
        <CopyButton text="ord_1801" />
      </Part>
    </main>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-10 border-t border-line pt-6">
    <h2 className="mb-6 text-section font-semibold">{title}</h2>
    <div className="space-y-6">{children}</div>
  </section>
);

const State = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <h3 className="mb-2 text-small text-soft">{name}</h3>
    {children}
  </div>
);

const Line = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-3">{children}</div>
);

const Colors = () => (
  <Part title="Colours">
    <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
      {COLORS.map(([name, className, use]) => (
        <li key={name} className="flex items-center gap-3">
          <span
            className={`size-10 shrink-0 rounded-control border border-control ${className}`}
          />
          <span>
            <span className="block font-medium">{name}</span>
            <span className="text-small text-soft">{use}</span>
          </span>
        </li>
      ))}
    </ul>
  </Part>
);

const Type = () => (
  <Part title="Type">
    <p className="text-title font-semibold">Page title, 28</p>
    <p className="text-title-phone font-semibold">Page title on a phone, 24</p>
    <p className="text-section font-semibold">Section title, 18</p>
    <p className="max-w-prose">
      Text, 15. Every event is saved before HookFlow answers, then sent to each
      endpoint that wants it.
    </p>
    <p className="font-medium">Name in a list, 15</p>
    <p className="text-small text-soft">Secondary text, 14</p>
    <p className="font-mono text-code">Code, 13: whsec_Il1O0</p>
    <p>
      Equal figures: 05:31:11 and 18:48:08
      <br />
      Burmese: မြန်မာ ဆိုင်
    </p>
  </Part>
);

function Buttons() {
  const kinds = [
    ['primary', 'Send 5 again'],
    ['secondary', 'Edit'],
    ['danger', 'Delete endpoint'],
  ] as const;
  return (
    <Part title="Buttons">
      <State name="Main, other, and confirming a deletion">
        <Line>
          {kinds.map(([kind, text]) => (
            <Button key={kind} kind={kind}>
              {text}
            </Button>
          ))}
          <Button>
            <Pencil aria-hidden />
            With an icon
          </Button>
        </Line>
      </State>
      <State name="Busy: same width, cannot be pressed twice">
        <Line>
          {kinds.map(([kind, text]) => (
            <Button key={kind} kind={kind} busy>
              {text}
            </Button>
          ))}
        </Line>
      </State>
      <State name="Not available">
        <Line>
          {kinds.map(([kind, text]) => (
            <Button key={kind} kind={kind} disabled>
              {text}
            </Button>
          ))}
        </Line>
      </State>
    </Part>
  );
}

function Fields() {
  const [endpoint, setEndpoint] = useState('');
  const [role, setRole] = useState<Role>('viewer');
  return (
    <Part title="Fields">
      <div className="grid items-start gap-6 sm:grid-cols-2">
        <Field
          label="Event types"
          placeholder="order.created"
          hint="Separate them with commas."
        />
        <Field
          label="URL with a mistake"
          type="url"
          defaultValue="htp://example.com"
          error="Start the URL with https://"
        />
        <Field label="Read only" value="Myanmar Shop" readOnly />
        <Field label="Field not available" value="Myanmar Shop" disabled />
        <Select
          label="Endpoint"
          value={endpoint}
          onChange={setEndpoint}
          options={ENDPOINTS}
        />
        <Select
          label="Menu not available"
          value=""
          onChange={setEndpoint}
          options={ENDPOINTS}
          disabled
        />
      </div>
      <Choices
        label="Role"
        value={role}
        onChange={setRole}
        options={ROLES.map(({ role, ...rest }) => ({ value: role, ...rest }))}
      />
      <div className="flex flex-wrap gap-x-6">
        <Checkbox>Off</Checkbox>
        <Checkbox defaultChecked>On</Checkbox>
        <Checkbox disabled>Not available</Checkbox>
        <Checkbox defaultChecked disabled>
          On, not available
        </Checkbox>
      </div>
    </Part>
  );
}

/** A day with an outage, then an hour that is still being sent. */
const HOURS = Array.from({ length: 24 }, (_, hour) => ({
  start: String(hour),
  succeeded: hour < 3 ? 0 : 12,
  late: 0,
  unfinished: hour === 23 ? 2 : 0,
  dead: hour === 14 || hour === 15 ? 5 : 0,
  canceled: 0,
}));

const Health = () => (
  <Part title="Health of an endpoint">
    <Line>
      <HealthStrip buckets={HOURS} />
      <span className="text-small font-medium text-red">10 need you</span>
    </Line>
  </Part>
);

function Overlays() {
  const [open, setOpen] = useState<'dialog' | 'confirm' | 'secret'>();
  const close = () => setOpen(undefined);
  return (
    <Part title="Menus and dialogs">
      <Line>
        <Menu
          items={[
            { text: 'Edit', icon: Pencil, onSelect: () => setOpen('dialog') },
            {
              text: 'Rotate secret',
              icon: RefreshCw,
              onSelect: () => setOpen('secret'),
            },
            {
              text: 'Delete endpoint',
              icon: Trash2,
              danger: true,
              onSelect: () => setOpen('confirm'),
            },
          ]}
        />
        <Button onClick={() => setOpen('dialog')}>Open a dialog</Button>
        <Button onClick={() => setOpen('confirm')}>Ask before deleting</Button>
        <Button onClick={() => setOpen('secret')}>Show a secret once</Button>
      </Line>
      {open === 'dialog' && (
        <Dialog title="Edit endpoint" onClose={close}>
          <form
            className="space-y-5"
            onSubmit={(event) => {
              event.preventDefault();
              close();
              toast('Endpoint saved');
            }}
          >
            <Field label="URL" type="url" defaultValue={LONG_URL} required />
            <Select
              label="Endpoint in a dialog"
              value=""
              onChange={() => undefined}
              options={ENDPOINTS}
            />
            <Actions>
              <Button onClick={close}>Cancel</Button>
              <Button type="submit" kind="primary">
                Save changes
              </Button>
            </Actions>
          </form>
        </Dialog>
      )}
      {open === 'confirm' && (
        <Confirm
          title="Delete endpoint"
          action="Delete endpoint"
          busy={false}
          error={new Error('HookFlow did not answer. Try again.')}
          onConfirm={close}
          onClose={close}
        >
          https://billing.example.com/hooks stops receiving webhooks. This
          cannot be undone.
        </Confirm>
      )}
      {open === 'secret' && (
        <SecretDialog
          title="New signing secret"
          secret="whsec_sample_0000000000000000000000000000000000"
          onClose={close}
        >
          Your receiver needs this secret to check that a webhook really comes
          from HookFlow.
        </SecretDialog>
      )}
    </Part>
  );
}

const Messages = () => (
  <Part title="Messages">
    <State name="Beside the thing that failed">
      <Notice
        error={new Error('An event type must look like order.created.')}
      />
    </State>
    <State name="When the page itself does not show the result">
      <Line>
        <Button onClick={() => toast('Endpoint deleted')}>It worked</Button>
        <Button
          onClick={() => toast('The endpoint could not be deleted', 'failed')}
        >
          It failed
        </Button>
      </Line>
    </State>
  </Part>
);

const LARGE: [name: string, status: DeliveryStatus, statuses: number[]][] = [
  ['Gave up', 'dead', [503, 503, 503, 503, 503]],
  ['Waiting for the third attempt', 'pending', [503, 503]],
  ['Delivered on the second attempt', 'succeeded', [503, 200]],
  ['Sending', 'processing', []],
  ['Canceled', 'canceled', [500]],
];

function LargeRoutes() {
  const [picked, setPicked] = useState(1);
  return (
    <Part title="Route of one delivery">
      {LARGE.map(([name, status, answers]) => {
        const { attemptTimes, ...rest } = sample(
          status,
          answers.length + (status === 'processing' ? 1 : 0),
        );
        return (
          <State key={name} name={name}>
            <div className="@container">
              <DeliveryRoute
                picked={picked}
                onPick={setPicked}
                delivery={{
                  ...rest,
                  id: name,
                  eventId: '1',
                  eventType: 'order.created',
                  endpointId: '1',
                  replayRequestId: null,
                  createdAt: '1970-01-01T00:00:00Z',
                  finishedAt: null,
                  attempts: attemptTimes.map((startedAt, index) => ({
                    attemptNumber: index + 1,
                    startedAt,
                    durationMs: 48,
                    responseStatus: answers[index]!,
                    responseBody: null,
                    errorCode: null,
                  })),
                }}
              />
            </div>
          </State>
        );
      })}
    </Part>
  );
}

const Tables = () => (
  <Part title="Table">
    <State name="The second row is selected">
      <Panel>
        <Table
          columns={[
            'Event',
            'Status',
            'Route',
            'Endpoint',
            { name: 'Response', number: true },
          ]}
        >
          {ROWS.map(([type, status, attempts, url, time]) => (
            <Row key={type} picked={status === 'dead'}>
              <Cell>
                <RowLink href="#table">{type}</RowLink>
              </Cell>
              <Cell>
                <Status status={status} />
              </Cell>
              <Cell>
                <Route {...sample(status, attempts)} />
              </Cell>
              <Cell className="max-w-72 truncate text-soft">{url}</Cell>
              <Cell number>{time}</Cell>
            </Row>
          ))}
        </Table>
      </Panel>
    </State>
  </Part>
);
