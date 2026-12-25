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
- **Except within 10 seconds.** Two tabs can refresh at the same moment. The loser gets a 401 and the session survives.
- **A session ends 30 days after login**, however active it is.
- **Logout takes effect for refresh at once**, but an access token already issued stays valid for up to 15 minutes. That is the cost of not checking the database for every token.

Refresh tokens are random values, not JWTs. They need a database lookup anyway, so a signature would add nothing.

## Roles

| Action                                     | Viewer | Developer | Admin | Owner |
| ------------------------------------------ | :----: | :-------: | :---: | :---: |
| Read the organization, projects, key names |  yes   |    yes    |  yes  |  yes  |
| Manage endpoints and events (steps 4 to 6) |        |    yes    |  yes  |  yes  |
| Manage projects and API keys               |        |           |  yes  |  yes  |
| Read the audit log                         |        |           |  yes  |  yes  |
| Manage members, except owners              |        |           |  yes  |  yes  |
| Manage owners                              |        |           |       |  yes  |

Any member may leave. The last owner can neither leave nor be demoted.

The role is read from the database on every request instead of being stored in the token, so demoting or removing someone works immediately.

## Routes are closed by default

Two global guards run on every route:

1. `AuthGuard` requires a signed-in user, unless the route is marked `@Public()` or `@ApiKeyAuth()`.
2. `AccessGuard` handles routes with an organization or project ID. It answers 404 to outsiders, so they cannot learn which IDs exist, and 403 to members whose role is too low. A route that forgets `@RequireRole()` is refused.

One test reads every route from the OpenAPI document and calls it as an outsider and without a token. New routes are covered automatically.

## Known gaps

- **No rate limiting until step 7.** Login can be guessed at full speed, and each attempt costs the server a slow hash. Do not expose the API publicly before then.
- **Registration reveals whether an email has an account.** Hiding that needs email verification, which needs an email service.
- **No password reset or email verification**, for the same reason. Members can only be added once they have an account.
- **Expired refresh tokens are not deleted yet.**
