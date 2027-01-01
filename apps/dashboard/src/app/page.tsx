import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Pigeon, Shop } from '@/components/drawings';
import { Logo } from '@/components/logo';
import { LiveRoute } from '@/components/public/live-route';
import { Knocks, SealedLetter } from '@/components/public/pictures';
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
export const viewport: Viewport = { themeColor: '#2a3f9f' };

const WIDTH = 'mx-auto max-w-330 px-4 sm:px-6 lg:px-9';
const SPACE = 'py-16 lg:py-28';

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
      <div className="night overflow-x-clip">
        <header
          className={`${WIDTH} flex min-h-16 items-center justify-between gap-4 py-2`}
        >
          <Logo />
          {/* Leads to the sign-in form, or straight in with a session. */}
          <Link
            href={SHOWCASE ? GITHUB_URL : '/projects'}
            className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline"
          >
            {SHOWCASE ? 'GitHub' : 'Sign in'}
          </Link>
        </header>
      </div>
      <main className="overflow-x-clip">
        <div className="night">
          {/* Above the street, which reaches up behind it. */}
          <div
            className={`${WIDTH} relative z-1 pt-7 pb-8 md:mb-[clamp(-19rem,-17vw,-3.75rem)] md:pb-0 lg:pt-14`}
          >
            <h1 className="max-w-[8.6em] headline text-display">
              Nobody answered. We’ll knock again.
            </h1>
            <p className="mt-5 max-w-[30em] text-lead">
              HookFlow carries your webhooks to your customers. If a server is
              down, it waits and tries again, and you see every attempt.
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
          <LiveRoute />
        </div>

        <section className="bg-stage">
          <div className={`${WIDTH} ${SPACE}`}>
            <h2 className="max-w-[11em] headline text-sentence">
              Five knocks, each one more patient than the last
            </h2>
            <p className="mt-5 mb-12 max-w-[36em] text-pretty text-lead text-soft">
              A server that restarts needs a moment. HookFlow waits a little
              longer each time, for 13 to 19 minutes in all. After that it keeps
              the webhook, and you send it again from the dashboard, alone or
              together with all the others that failed.
            </p>
            <Knocks />
          </div>
        </section>

        {SHOWCASE && (
          <Section id="demo" title="The whole app in a little over a minute">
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
              First the street, then the real app: a receiver breaks, and one
              click sends the webhook again. Then HookFlow&apos;s own worker is
              killed while sending, and another one takes over. The recording
              has a voice, and captions if you watch without sound.
            </p>
          </Section>
        )}

        <div id="send" className="bg-tint">
          <Section title="One request in, one signed webhook out">
            <div className="grid gap-x-10 gap-y-10 md:grid-cols-2">
              <SendExample />
              <div className="min-w-0">
                <h3 className="mb-3 flex min-h-11 items-center font-semibold">
                  Your customer receives this
                </h3>
                <Code>{RECEIVED}</Code>
              </div>
            </div>
          </Section>
        </div>

        <section className="bg-stage">
          <div
            className={`${WIDTH} ${SPACE} flex flex-wrap items-center gap-x-20 gap-y-8`}
          >
            <SealedLetter className="w-full max-w-120 min-w-0 flex-[1_1_18rem]" />
            <div className="flex-[1_1_20rem]">
              <h2 className="headline text-title">
                A broken seal means it is not from you
              </h2>
              <p className="mt-4 max-w-prose text-lead text-soft">
                Every webhook is signed with a secret that only you and your
                customer know. If someone sends a fake one or changes it on the
                way, the signature is wrong, and the receiver can refuse it. The
                secret can be changed without a gap, because the old one keeps
                working for a while.
              </p>
            </div>
          </div>
        </section>

        <section className={`${WIDTH} pt-16 lg:pt-28`}>
          <h2 className="mb-6 headline text-title">When something breaks</h2>
          <dl className="border-t border-line">
            {PROBLEMS.map(([problem, answer]) => (
              <div
                key={problem}
                className="grid gap-x-10 gap-y-1 border-b border-line py-4 md:grid-cols-[2fr_3fr]"
              >
                <dt className="font-semibold">{problem}</dt>
                <dd className="max-w-prose text-soft">{answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={`${WIDTH} ${SPACE}`}>
          <h2 className="max-w-[13.5em] headline text-sentence text-pretty">
            We sent in 16,001 events, killed the only worker halfway, and lost
            none
          </h2>
          <p className="mt-6 max-w-[40em] text-lead text-soft">
            Four arrived twice, because a worker that dies while sending cannot
            say whether the webhook arrived, so another one sends it again. The
            event ID stays the same, and the receiver can ignore the copy. This
            was a load test of 40 seconds on one laptop on January 1, 2027, with
            400 events a second. It shows the recovery, not years of operation.
          </p>
        </section>

        <div className="night">
          <div
            className={`${WIDTH} flex flex-wrap items-end justify-between gap-x-14 pt-12 lg:pt-16`}
          >
            <div className="flex-[1_1_20rem] pb-10 lg:pb-16">
              <h2 className="max-w-[9em] headline text-sentence">
                Put your own shop on the street
              </h2>
              <p className="mt-5 mb-6 max-w-[30em] text-lead">
                {SHOWCASE
                  ? 'This site is only the first page. The app needs Node.js, pnpm and Docker, and the instructions are on GitHub.'
                  : 'Create an account and a project. A guide then takes you to the first webhook that arrives.'}
              </p>
              <ButtonLink
                kind="primary"
                href={SHOWCASE ? `${GITHUB_URL}#run-it` : '/register'}
              >
                {SHOWCASE ? 'How to run HookFlow' : 'Create an account'}
              </ButtonLink>
            </div>
            <div className="flex items-end gap-5">
              <Pigeon className="h-16 sm:h-22" />
              <Shop
                sign="Your shop"
                number={3}
                isOpen
                className="h-44 sm:h-64"
              />
            </div>
          </div>
        </div>
      </main>
      <footer className="night">
        <div className="bg-night">
          <div
            className={`${WIDTH} flex flex-wrap items-center justify-between gap-x-10 gap-y-3 py-8 text-small text-soft`}
          >
            <p className="max-w-prose">
              HookFlow is a portfolio project. It runs on your own computer,
              costs nothing and has no customers.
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
        </div>
      </footer>
    </>
  );
}

const PROBLEMS = [
  [
    'Your request gets no answer',
    'Send it again with the same idempotency key. HookFlow returns the first event instead of creating a second one.',
  ],
  [
    'A worker of HookFlow dies',
    'Every accepted event is already saved in the database. Another worker takes over what the first one was sending.',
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
  <section id={id} className={`${WIDTH} py-12 lg:py-20`}>
    <h2 className="mb-6 headline text-title">{title}</h2>
    {children}
  </section>
);
