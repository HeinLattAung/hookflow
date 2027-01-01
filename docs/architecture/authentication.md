# Authentication and access

## Two kinds of caller

| Caller            | Credential                               | Used for                             |
| ----------------- | ---------------------------------------- | ------------------------------------ |
| Dashboard user    | Access token (JWT, 15 minutes)           | Managing organizations and projects  |
| Customer's server | API key, `hf_live_` plus 256 random bits | Sending events, for one project only |

One is never accepted in place of the other.

## Sessions

Login returns an access token in the body and a refresh token in a cookie. The cookie is `HttpOnly`, so page scripts cannot read it, and `SameSite=Strict`, so other sites cannot send it. In production it also requires HTTPS.

- **Each refresh token works once.** Refreshing returns a new one. PostgreSQL stores only hashes.
- **Reuse ends the session.** A spent token that appears again was probably copied, so every token from that login is revoked.
- **Except when the answer was lost.** A page that is left while it refreshes never receives its new token. For 10 seconds the API answers the spent token again, until one of the answers is used. Each new token records which one it replaced, so using two answers to the same token also ends the session.
- **A session ends 30 days after login**, however active it is.
- **Logout takes effect for refresh at once**, but an access token already issued stays valid for up to 15 minutes. That is the cost of not checking the database for every token.

```mermaid
sequenceDiagram
  participant T as Thief
  participant B as Browser
  participant A as API
  B->>A: refresh with token 1
  A-->>B: token 2, and token 1 is spent
  Note over T: has a copy of token 1
  T->>A: refresh with token 1, later
  A->>A: a spent token: revoke the whole session
  A-->>T: 401
  B->>A: refresh with token 2
  A-->>B: 401, please sign in again
```

Refresh tokens are random values, not JWTs. They need a database lookup anyway, so a signature would add nothing.

## Roles

| Action                                     | Viewer | Developer | Admin | Owner |
| ------------------------------------------ | :----: | :-------: | :---: | :---: |
| Read the organization, projects, key names |  yes   |    yes    |  yes  |  yes  |
| Manage endpoints, replay deliveries        |        |    yes    |  yes  |  yes  |
| Manage projects and API keys               |        |           |  yes  |  yes  |
| Read the audit log                         |        |           |  yes  |  yes  |
| Manage members, except owners              |        |           |  yes  |  yes  |
| Manage owners                              |        |           |       |  yes  |

Any member may leave. The last owner can neither leave nor be demoted.

The role is read from the database on every request instead of being stored in the token, so demoting or removing someone works immediately.

The dashboard has a page for members and one for the audit log. There are no invitations: a person needs an account before an admin can add them.

## Audit log

Every administrative change writes one entry in the same transaction, so there is no change without an entry and no entry without a change. Entries store IDs. `GET /v1/organizations/:organizationId/audit-logs` adds the names that people and things have now, also after they were deleted, and takes `about=members|projects|endpoints|api_keys|replays`.

## Routes are closed by default

Three global guards run on every route:

1. `AuthGuard` requires a signed-in user, unless the route is marked `@Public()` or `@ApiKeyAuth()`.
2. `RateLimitGuard` limits each caller; see [security](security.md#rate-limits).
3. `AccessGuard` handles routes with an organization or project ID. It answers 404 to outsiders, so they cannot learn which IDs exist, and 403 to members whose role is too low. A route that forgets `@RequireRole()` is refused.

One test reads every route from the OpenAPI document and calls it as an outsider and without a token. New routes are covered automatically.

## Known gaps

- **Registration reveals whether an email has an account.** Hiding that needs email verification, which needs an email service.
- **No password reset or email verification**, for the same reason. Members can only be added once they have an account.
- **A lost answer is repeated for 10 seconds only.** Someone who loses the connection at that moment and returns later has to sign in again. A longer time would give a copied token longer to work.
