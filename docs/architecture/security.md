# Security

Sign-in, roles and tenant isolation are in [authentication](authentication.md). This page covers private networks, rate limits and secrets.

## Webhooks to private networks (SSRF)

Customers choose the URLs that the worker calls. Without a check, someone could register `http://169.254.169.254` or `http://localhost:6379`, and read the answer in their delivery history.

| Attack                                                         | Defense                                                             |
| -------------------------------------------------------------- | ------------------------------------------------------------------- |
| A private address or name as the URL                           | The API refuses it with a 400                                       |
| Hidden forms: `http://2130706433`, `[::ffff:127.0.0.1]`        | URLs are normalized first, then checked as addresses                |
| A public name that resolves to a private address               | The worker checks every resolved address                            |
| A name that changes its answer after the check (DNS rebinding) | The worker looks it up once and connects to exactly those addresses |
| A redirect to a private address                                | Redirects are not followed                                          |

```mermaid
flowchart TD
  start[Worker is about to send] --> lookup[Look up the host name, once]
  lookup --> check{Is every address public?}
  check -->|no| blocked[Record blocked_ip, never retry]
  check -->|yes| connect[Connect to exactly these addresses]
  connect --> redirect{Is the answer a redirect?}
  redirect -->|yes| refuse[Do not follow it: failed]
  redirect -->|no| save[Record the answer]
```

The API check is a courtesy that gives an early error. The worker's check is the real protection, because only it sees the address that is used.

Everything outside public unicast space is refused: private, loopback, link-local, carrier NAT, multicast and reserved ranges, plus IPv6 forms that contain an IPv4 address. A blocked attempt is recorded as `blocked_ip` and is not retried.

`ALLOW_PRIVATE_ENDPOINTS=true` turns the check off, so that webhooks can reach your own computer during development. Both processes refuse to start with it in production.

## Rate limits

| What                              | Counted by          | Limit                            |
| --------------------------------- | ------------------- | -------------------------------- |
| Sending events                    | Project             | 100 a second, in bursts of 1,000 |
| Other API calls                   | User                | 10 a second, in bursts of 200    |
| Login: guessing one account       | Address and account | 10 in 15 minutes                 |
| Login: trying many accounts       | Address             | 50 in 15 minutes                 |
| Login: many addresses, one target | Account             | 100 an hour                      |
| Registration                      | Address             | 20 an hour                       |
| Session refresh                   | Address             | 60 a minute                      |
| API keys that never worked before | Address             | 100 a minute                     |

A request over the limit gets a 429 with `Retry-After`.

**Wrong API keys are stopped before the database is asked.** Each API process remembers which keys worked, and those skip this limit. So a neighbour behind the same address with a wrong key cannot block them. Every request still checks its key in PostgreSQL, so a revoked key stops working immediately.

**The algorithm is GCRA**, a token bucket that needs one number per key. It runs as a script inside Redis, so requests that race through several API processes are counted correctly. Unlike a fixed window, it has no boundary where double the limit fits.

**When Redis is down, each API process counts for itself.** Refusing every request would stop event ingestion, and allowing every request would open login to guessing.

**Behind a reverse proxy, set `TRUST_PROXY_HOPS`** to the number of proxies. With 0, everyone shares the proxy's address. If it is too high, clients can fake theirs. All addresses in one IPv6 /64 network count as one, since a single customer controls them.

## Signing secrets

They are stored encrypted with AES-256-GCM and tied to their endpoint. The API shows a secret once, when it is created.

`POST /v1/projects/:projectId/endpoints/:endpointId/rotate-secret` returns a new one. The old secret keeps working for `overlapHours` (24 by default, 168 at most), and every webhook carries a signature for both. The receiver can switch at any moment in between.

If a secret has leaked, use `{"overlapHours": 0}`. It ends all old secrets at once.

## Changing the encryption key

1. Generate a key with `openssl rand -base64 32`.
2. In `.env`, move the old key to `PREVIOUS_ENCRYPTION_KEY`, put the new one in `ENCRYPTION_KEY` and raise `ENCRYPTION_KEY_VERSION` by one.
3. Restart the API and all workers. A worker re-encrypts every secret in the background and logs when it is done.
4. Remove `PREVIOUS_ENCRYPTION_KEY` and restart.

Restart every worker, not only some: one that still has only the old key cannot read re-encrypted secrets. Its deliveries stay pending and are tried again, so nothing is lost.

## Checked on the real processes

On 2026-12-26:

- 30 password guesses: 10 were checked and 20 refused, both with Redis and without it.
- 2,000 events at once: 1,073 accepted, which is the burst plus what refilled meanwhile. The rest got a 429.
- An endpoint on `localhost`, saved before the check was turned on: blocked, and nothing arrived.
- A delivery to `https://example.com` over real DNS and TLS: reached it, and it answered 405.
- Both kinds of rotation with deliveries before, during and after: every signature was valid.

## Scripts in the dashboard

If somebody got a script into a page, it could act as the signed-in user. So the browser runs only scripts that belong to HookFlow, sends data only to its API, and has the camera, microphone, location and other unused features turned off. Tests put scripts, event handlers, forms and frames into the pages and check that none works. [Why it is built this way](../decisions/0006-browser-protection.md)

## Known gaps

- **Plain `http` URLs are allowed.** The signature still protects them from changes, but not from readers on the way.
- **The encryption key is an environment variable.** A key management service would be safer, but costs money.
- **Wrong API keys are limited per address, not overall.** Someone with many addresses can still cause many lookups, but no guess can succeed. After an API restart, a correct key can get a 429 for a moment if its address is sending many wrong ones.
- **Webhooks per endpoint are not limited**, so a customer could point many events at someone else's public server. Real services make customers prove that they own the address.
- **`JWT_ACCESS_SECRET` has no gradual rotation.** Changing it makes everyone's access token invalid, and the dashboard has to refresh it.
