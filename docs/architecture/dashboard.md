# Dashboard and analytics

The dashboard is a Next.js app that runs in the browser. It has no access to the database and no server code of its own: it calls the same API as everyone else, so the API's permission checks are the only ones that count. Buttons a role cannot use are hidden only for convenience.

The API address is `http://localhost:4000`. To change it, set `NEXT_PUBLIC_API_URL` when building the dashboard, and `CORS_ORIGIN` for the API.

## Sessions

- The access token lives only in memory, never in `localStorage` or a readable cookie. After a reload, the httpOnly refresh cookie gets a new one.
- Each refresh token works once. Requests in one tab share one refresh, and a browser lock lets tabs take turns.
- Signing out in one tab signs out the others and drops everything they had loaded.
- After signing in, the dashboard only returns to paths of its own site.
- No other site may show the dashboard in a frame. There is no `script-src` policy yet, so a script injected into the page would not be blocked by the browser.

## What it shows

| Page       | Contents                                                            |
| ---------- | ------------------------------------------------------------------- |
| Overview   | Delivery rate, response times, results over time and by endpoint    |
| Events     | Every event by type, its deliveries and its exact data              |
| Deliveries | The log: every attempt with its response, error and next retry      |
| Replays    | Replays of failed deliveries and how they went                      |
| Endpoints  | Add, edit, disable and delete endpoints, and rotate signing secrets |
| API keys   | Create and revoke keys                                              |

Pages update by asking the API again: every 2 seconds while a delivery is on its way, otherwise every 5 to 10 seconds. Filters are in the URL, so a filtered page can be shared.

Event data is indented without parsing it. `JSON.parse` would show the number `12345678901234567890` as `12345678901234567000`.

## Analytics

`GET /v1/projects/:projectId/analytics?range=24h|7d|30d` needs the viewer role.

- A delivery counts in the period in which it was created, by the status it has now. Replaying a failure adds a new delivery and leaves the failure in the numbers.
- The success rate is delivered ÷ (delivered + failed). Waiting and canceled deliveries are left out.
- Response times count attempts that got a response, whatever its status. Timeouts are not in them.
- `utcOffset`, in minutes, makes days start at the reader's midnight. In a range that includes a clock change, days before it start an hour off.

The numbers are counted from the delivery tables on each request, so they are always exact and there is no second copy to keep in step. IDs start with their creation time, so the primary keys find a period without new indexes. With 300,000 deliveries in one project on a laptop, the slowest of the queries took 38 ms for 30 days (100,000 deliveries). A project with millions of deliveries a month would need totals saved per hour.
