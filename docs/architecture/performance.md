# Performance

`pnpm test:speed` measures the dashboard and fails when it gets heavier or slower. It needs `pnpm infra:up` and [Chromium](testing.md), and takes about a minute.

## How it measures

- **A slow computer:** the browser runs four times slower than this one.
- **A slow connection:** 1.6 Mbit a second with a delay of 150 ms, and an empty cache.
- **Real pages:** the built apps, with a project that has a day of deliveries.
- **Stutter:** the time between frames. A smooth screen shows one every 16.7 ms. The worst of several tries counts, because one stutter is what people notice. The test first makes a page stand still, to prove that it would see it.

On GitHub only the sizes and the jumps of the layout can fail the test. Shared computers are too uneven to say anything about time.

## Results before the upgrade

On 2026-12-31, on an Apple laptop. The limits are in [speed.spec.ts](../../tests/speed/speed.spec.ts).

| Page, first visit | Download | Of it scripts | Main content visible |
| ----------------- | -------: | ------------: | -------------------: |
| First page        |   383 KB |        294 KB |                0.7 s |
| Sign in           |   329 KB |        247 KB |                1.9 s |
| Overview          |   444 KB |        318 KB |                2.9 s |
| Deliveries        |   446 KB |        318 KB |                2.9 s |

| Action                               | Longest frame | Answer to the click |
| ------------------------------------ | ------------: | ------------------: |
| Breaking the receiver, on first page |         17 ms |               40 ms |
| Opening the command menu             |         17 ms |               32 ms |
| Scrolling 200 deliveries             |      33-50 ms |               32 ms |
| Opening a delivery beside 200 rows   |      50-83 ms |            40-48 ms |

The API answers the dashboard within 6 ms with this little data, and accepts events [quickly under load](testing.md#results-under-load).

## Results after browser protection

U2 made every page of the app at the time of the visit, see [decision 0006](../decisions/0006-browser-protection.md). It did not get slower:

| Page, first visit | Download | Of it scripts | Main content visible |
| ----------------- | -------: | ------------: | -------------------: |
| First page        |   326 KB |        238 KB |                0.7 s |
| Sign in           |   322 KB |        239 KB |                0.7 s |
| Overview          |   457 KB |        319 KB |                2.8 s |
| Deliveries        |   456 KB |        319 KB |                2.9 s |

The sign-in form now comes with the page instead of after the scripts. It still reacted only once they had loaded, after 2 seconds.

## Results after the performance step

U4, on the same laptop:

| Page, first visit | Download | Scripts before it can be used | All scripts | Can be used after |
| ----------------- | -------: | ----------------------------: | ----------: | ----------------: |
| First page        |   267 KB |                        181 KB |      181 KB |             1.7 s |
| Sign in           |   215 KB |                        168 KB |      168 KB |             1.4 s |
| Overview          |   448 KB |                        296 KB |      346 KB |             2.4 s |
| Deliveries        |   447 KB |                        290 KB |      346 KB |             2.4 s |

| Action                             | Longest frame | Answer to the click |
| ---------------------------------- | ------------: | ------------------: |
| Scrolling 200 deliveries           |         33 ms |               32 ms |
| Opening a delivery beside 200 rows |         17 ms |               24 ms |

What changed:

- **The first page and the sign-in form load no code for data, menus or messages.** Only the pages of the app do.
- **Dialogs, the command menu and the phone menu come 2 seconds after the page**, or at once if someone opens them earlier. In the app this moves scripts instead of saving them: all together they grew by 27 KB, because more, smaller files compress less well and share less.
- **The code font loads only where code is shown.** It was 25 KB that every page waited for.
- **The overview asks for all its data at once**, not for the numbers after the newest events.
- **A row of a list is drawn again only if it changes.** Before, opening a delivery drew all 200.
- **Signing in works before the scripts have loaded.** React keeps the form and sends it then. Before, the browser sent it by itself and put the email and the password into the address of the page. A browser test holds the scripts back to check this.

## Results with motion

U5 and U6 added motion to the shared parts, the route, the lists and the first page, by the [rules in DESIGN.md](../../DESIGN.md#motion). On 2027-01-01, on the slowed computer, the worst of three tries:

| Action                                                 | Longest frame | Late frames | Answer to the click |
| ------------------------------------------------------ | ------------: | ----------: | ------------------: |
| Opening and closing a menu, a dialog or the phone menu |         17 ms |         0 % |            16-24 ms |
| Showing a message                                      |         17 ms |         0 % |               24 ms |
| Opening the command menu                               |         17 ms |         0 % |               40 ms |
| The first page draws its route                         |         17 ms |         0 % |                     |
| New rows arrive in a list                              |         17 ms |         0 % |                     |
| Opening a delivery beside 200 rows                     |         17 ms |         0 % |               24 ms |

The pages grew by at most 4 KB. No animation library was added. New rows were measured with 50 rows in the list, because a list with older rows loaded does not update.

## Results with the night street

N5 gave every page its own drawing and its own form. The menu loaded the scripts of all pages in advance, so the overview grew from 470 to 517 KB, over its limit of 470. Now only the four pages that are opened often load in advance. The others load when a pointer or the keyboard reaches their link, or when the menu of a phone opens. On 2027-01-01:

| Page       | All files | Scripts |
| ---------- | --------: | ------: |
| First page |    268 KB |  186 KB |
| Sign in    |    232 KB |  170 KB |
| Overview   |    438 KB |  340 KB |
| Deliveries |    424 KB |  340 KB |

N6 brought the street and the flying courier to the first page, which first grew to 291 KB, over its limit of 285. The code font was loaded in all its weights, although code only uses one. Without the others the font is 13 KB instead of 36, and the limit of the first page is now 272 KB.

Then the overview loaded 340 KB of scripts before it could be used, over its limit of 315: the scripts of the other pages came while its own data was still on the way. Now the menu asks for them only once the open page has its data, and it is 305 KB.

The first run on GitHub then failed: the overview loaded 369 KB of scripts there, over its limit of 365, but 340 KB on the laptop. The test stopped when the network was quiet for half a second, which on a fast computer is before the dialogs and menus come. Now it always waits for them, so the numbers of N5 above are about 28 KB too low for the app. The error pages were the reason for the weight: for one button each, they brought their own copy of all shared parts. With that button in a file of its own, every page is lighter, and the limits are now 262 KB for the first page and 230 KB for sign in. On 2027-01-01:

| Page       | All data | Scripts |
| ---------- | -------: | ------: |
| First page |   256 KB |  174 KB |
| Sign in    |   224 KB |  162 KB |
| Overview   |   459 KB |  361 KB |
| Deliveries |   445 KB |  361 KB |

The courier flies for 600 ms. On a computer four times slower the longest frame was 17 ms, no frame was late, and closing the shop answered within 40 ms.

## A million events

`pnpm test:large` fills a temporary database with a million events over 30 days in one project, 1.2 million deliveries and as many attempts, about 1 GB. Then it times what the dashboard asks for. It takes about a minute, and fails if a list takes over 100 ms or analytics over 400 ms. It does not run on GitHub, because it is only about time.

| Request                                           |  Before |   After |
| ------------------------------------------------- | ------: | ------: |
| Lists, with any filter that finds rows, any place | 8-11 ms | 8-11 ms |
| Lists with a filter that finds nothing            |   38 ms |   34 ms |
| Analytics, hour                                   |   20 ms |   21 ms |
| Analytics, day                                    |   35 ms |   33 ms |
| Analytics, 7 days                                 |  159 ms |   96 ms |
| Analytics, 30 days                                |  578 ms |  225 ms |
| Accepting an event, 95% under                     |    8 ms |    8 ms |

These are the middle of 15 tries, on 2026-12-31. The lists needed no new index. Analytics got faster by counting each response time before finding the middle, instead of sorting a million of them, and by a cheaper way to find the bucket of a time.

An open overview also asks less often: every 15 seconds for 7 days and every 30 for 30 days, and the browser remembers for two hours that it may ask the API. Before, it asked for that permission again before almost every request.

## What the first results showed

- **Scripts are most of every page**, also of the first one, which needs few of them.
- **Signing in waited for its scripts.** The form appeared only when they had loaded.
- **The overview and the lists wait for scripts, then for the session, then for the data**, one after the other.
- **A long list makes opening a delivery stutter.** It is the only action that clearly does.
- **PostgreSQL needs statistics.** Right after many new rows, analytics took about 25 ms instead of 3, until PostgreSQL had counted them. It does that by itself after about a minute.

## Known gaps

- **Analytics still count every delivery of the period**, so 30 days take longer with each million. Beyond a few million a month, totals saved per hour would be needed.
- **A status that no delivery has is searched in the whole project**, for example canceled: 34 ms with a million events, and more with more.
- **`pnpm test:large` has one reader at a time.** Many people who open the 30 days at once were not measured.
- **Half of the scripts are React and Next.js.** They cannot get smaller here.
- **The frames are counted inside the page.** Work that only the graphics card does is not seen.
- **No real phone was used**, only a slower processor and connection.
