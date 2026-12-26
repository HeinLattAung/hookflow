import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/logo';
import { LiveRoute } from '@/components/public/live-route';
import { SendExample } from '@/components/public/send-example';
import { ButtonLink, Code } from '@/components/ui';
import { API_URL } from '@/lib/api';
import { GITHUB_URL, SHOWCASE } from '@/lib/showcase';

export const metadata: Metadata = {
  title: { absolute: 'HookFlow: a failed webhook is not a lost webhook' },
  description:
    'HookFlow signs your webhooks, sends them to every subscriber, tries again when a receiver is down, and shows you each attempt.',
};

/** The blue band is the same in light and dark. */
export const viewport: Viewport = { themeColor: '#1a2450' };

const WIDTH = 'mx-auto max-w-330 px-4 sm:px-6 lg:px-9';

// Signed with the secret "whsec_example", so the signature is a real one.
const RECEIVED = `POST /webhooks HTTP/1.1
Host: shop.example.com
Content-Type: application/json
X-HookFlow-Event-Id: 01a2b0c4-7d1e-7c3a-9f52-6b8e4d2a1c70
X-HookFlow-Event-Type: order.created
X-HookFlow-Timestamp: 1798278067
X-HookFlow-Signature: v1=6174a01538090ff19adc8cb4315a7d43593708313054b3ad4946854bfacb004f

{"id":"01a2b0c4-7d1e-7c3a-9f52-6b8e4d2a1c70","eventType":"order.created","createdAt":"2026-12-26T09:41:07.120Z","data":{"orderId":"ord_123","total":49.9}}`;

export default function Home() {
  return (
    <>
      <header className="night">
        <div
          className={`${WIDTH} flex min-h-16 items-center justify-between gap-4 py-2`}
        >
          <Logo />
          {/* Leads to the sign-in form, or straight in with a session. */}
          <Link
            href={SHOWCASE ? GITHUB_URL : '/projects'}
            className="inline-flex min-h-9 items-center underline-offset-4 hover:underline pointer-coarse:min-h-11"
          >
            {SHOWCASE ? 'GitHub' : 'Sign in'}
          </Link>
        </div>
      </header>
      <main>
        <div className="night">
          <div className={`${WIDTH} pt-10 pb-12 lg:pt-20 lg:pb-16`}>
            <div className="grid items-end gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
              <h1 className="max-w-[12em] text-display font-semibold tracking-[-0.02em]">
                A failed webhook is not a lost webhook
              </h1>
              <div>
                <p className="text-section leading-normal text-soft">
                  Send one event to HookFlow. It signs it, delivers it to every
                  endpoint that wants it, and tries again when a receiver is
                  down.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  {SHOWCASE ? (
                    <>
                      <ButtonLink kind="primary" href="#demo">
                        Watch the demo
                      </ButtonLink>
                      <ButtonLink href={GITHUB_URL}>Code on GitHub</ButtonLink>
                    </>
                  ) : (
                    <>
                      <ButtonLink kind="primary" href="/register">
                        Create an account
                      </ButtonLink>
                      <ButtonLink href="#send">See the code</ButtonLink>
                    </>
                  )}
                </div>
              </div>
            </div>
            <section
              aria-label="A delivery that fails and recovers"
              className="mt-14 lg:mt-24"
            >
              <LiveRoute />
            </section>
          </div>
        </div>

        {SHOWCASE && (
          <Section id="demo" title="The whole app in one minute">
            <video
              controls
              playsInline
              preload="none"
              poster="/overview-light.png"
              src="/demo.mp4"
              width={1280}
              height={800}
              aria-label="Recording of the dashboard"
              className="h-auto w-full max-w-240 border border-line"
            />
            <p className="mt-3 max-w-prose text-small text-soft">
              A receiver breaks, and one click sends the webhook again. Then
              HookFlow&apos;s own worker is killed while sending, and another
              one takes over. The recording has a voice, and captions if you
              watch without sound.
            </p>
          </Section>
        )}

        <Section id="send" title="One request in, one signed webhook out">
          <div className="grid gap-x-10 gap-y-10 md:grid-cols-2">
            <SendExample />
            <div className="min-w-0">
              <h3 className="mb-3 flex min-h-9 items-center font-semibold pointer-coarse:min-h-11">
                Your customer receives this
              </h3>
              <Code>{RECEIVED}</Code>
              <p className="mt-3 text-small text-soft">
                The signature proves that it comes from you, and that nobody
                changed it on the way.
              </p>
            </div>
          </div>
        </Section>

        <Section title="When something breaks">
          <dl className="border-t border-line">
            {PROBLEMS.map(([problem, answer]) => (
              <div
                key={problem}
                className="grid gap-x-10 gap-y-1 border-b border-line py-4 md:grid-cols-[2fr_3fr]"
              >
                <dt className="font-medium">{problem}</dt>
                <dd className="max-w-prose text-soft">{answer}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section title="We tried to lose some">
          <p className="max-w-[34em] text-title-phone leading-snug text-pretty sm:text-title sm:leading-snug">
            In a load test, 400 events a second went in, and the only worker was
            killed halfway. HookFlow accepted 16,001 events. None was lost, and
            18 arrived twice.
          </p>
          <p className="mt-5 max-w-prose text-soft">
            Twice, because a worker that dies while sending cannot say whether
            the webhook arrived, so another one sends it again. The event ID
            stays the same, and the receiver can ignore the copy. This was a run
            of 40 seconds on one laptop on December 26, 2026. It shows the
            recovery, not years of operation.
          </p>
        </Section>

        {SHOWCASE ? (
          <Section title="Run it on your own computer">
            <p className="mb-6 max-w-prose text-soft">
              This site is only the first page. The app needs Node.js, pnpm and
              Docker, and the instructions are on GitHub.
            </p>
            <ButtonLink href={`${GITHUB_URL}#run-it`}>
              How to run HookFlow
            </ButtonLink>
          </Section>
        ) : (
          <Section title="Try it with your own endpoint">
            <p className="mb-6 max-w-prose text-soft">
              Create an account and a project. A guide then takes you to the
              first webhook that arrives.
            </p>
            <ButtonLink kind="primary" href="/register">
              Create an account
            </ButtonLink>
          </Section>
        )}
      </main>
      <footer className="border-t border-line">
        <div
          className={`${WIDTH} flex flex-wrap justify-between gap-x-10 gap-y-3 py-8 text-small text-soft`}
        >
          <p className="max-w-prose">
            HookFlow is a portfolio project. It runs on your own computer, costs
            nothing and has no customers.
          </p>
          <a
            href={
              SHOWCASE
                ? `${GITHUB_URL}/blob/main/docs/case-study.md`
                : `${API_URL}/docs`
            }
            className="tap underline"
          >
            {SHOWCASE ? 'Case study' : 'API reference'}
          </a>
        </div>
      </footer>
    </>
  );
}

const PROBLEMS = [
  [
    'The receiver is down',
    'Up to five attempts over 13 to 19 minutes, with growing waits. After that the delivery is kept, and you send it again from the dashboard, alone or together with all the others that failed.',
  ],
  [
    'Your request gets no answer',
    'Send it again with the same idempotency key. HookFlow returns the first event instead of creating a second one.',
  ],
  [
    'A worker of HookFlow dies',
    'Every accepted event is already saved in the database. Another worker takes over what the first one was sending.',
  ],
  [
    'Someone sends a fake webhook',
    'Its signature is wrong, so the receiver can refuse it. The signing secret can be changed without a gap, because the old one keeps working for a while.',
  ],
  [
    'Someone enters an internal address as their endpoint',
    'HookFlow checks the address it really connects to, and never sends to a private network.',
  ],
];

const Section = ({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: ReactNode;
}) => (
  <section id={id} className={`${WIDTH} py-10 lg:py-14`}>
    <h2 className="mb-6 text-title-phone font-semibold sm:text-title">
      {title}
    </h2>
    {children}
  </section>
);
