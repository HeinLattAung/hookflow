# 0006: Browser protection

Date: 2026-12-31. Status: accepted.

## Context

If somebody finds a way to put a script into the dashboard, it can do everything the signed-in user can. React escapes text, so no such way is known, but one mistake would be enough. The browser can refuse such scripts when the page says which ones belong to it. Next.js adds its own inline scripts to every page, so a rule without exceptions would stop the dashboard too.

## Options

| Option                             | Protects            | Cost                                                                        |
| ---------------------------------- | ------------------- | --------------------------------------------------------------------------- |
| Allow all inline scripts           | Hardly              | None                                                                        |
| A nonce, new for every visit       | Yes                 | Every page is made at the time of the visit, by a running server            |
| Hashes of the known inline scripts | Yes, finished pages | Pages with an ID in their address are made on each visit and have no hashes |

## Decision

- **The app uses a nonce** ([proxy.app.ts](../../apps/dashboard/src/proxy.app.ts)). It has a running server anyway.
- **The public page uses hashes** ([build-public-page.mts](../../apps/dashboard/scripts/build-public-page.mts)), in a header. Next.js reads the headers before it writes the pages, so the page is built twice: once to learn the hashes, once with them. It stays a finished file, so it is as fast as before and a visit starts no program on Vercel.
- **Everything else is the same for both** ([security.ts](../../apps/dashboard/src/lib/security.ts)): data goes only to HookFlow's API, forms only to HookFlow, no frames, no camera, microphone, location or payment, and other sites get no hold of the window.

## Consequences

- A script from another site, such as an analytics service, does not run until the policy names it.
- `style` attributes stay allowed, because the drawings place their parts with them. An attacker could change how a page looks, but not load anything from elsewhere.
- Browser tests fail when the policy refuses something that HookFlow needs.
- The hashes depend on how Next.js writes its pages. The build stops if the second build writes other scripts than the first.
- At first the hashes were written into the finished pages after the build. Everything worked locally, but on Vercel the pages are in another folder and are taken before `next build` ends, so the live page had no protection from inline scripts. After a deployment, look at the live header: `curl -sI https://hookflow-khaki.vercel.app | grep -i content-security`.
