# Frontend roadmap

**Status: all ten steps are done.** The rules are in [DESIGN.md](../DESIGN.md). One step at a time: build, check in a browser, show the result, get approval, continue.

## Who it is for

A developer whose webhooks stopped arriving. They come from an alert or a customer's complaint, often in a hurry, with two questions: **what failed, and how do I fix it?** Everything else, such as adding endpoints or people, happens rarely and calmly.

Employers are the second audience. They look for a few minutes, so the public page and the first screen must explain the product without a tour.

## What is wrong today

Reviewed on 2026-12-26 in a browser, at 1440 and 375 pixels, with the demo account.

| Problem                                                                                                    | Fixed in |
| ---------------------------------------------------------------------------------------------------------- | -------- |
| Every page is the same: a title, then white boxes. Nothing shows what matters most                         | F1, F2   |
| Blue means "delivered", "link" and "main button" at once, so lists full of successes shout                 | F2       |
| Browser-default menus and checkboxes, and no icons, messages after an action or loading states             | F2, F3   |
| On a phone, the navigation is cut off at "Endpoints", and the deliveries table hides the endpoint and time | F3, F4   |
| The delivery page, the heart of the product, is one line of text in an empty page                          | F4       |
| Finding a failure takes a page change for each try. The list and the details are never visible together    | F4       |
| Endpoints do not show whether they work, and Delete has the same weight as Edit                            | F6       |
| No screens for members, the audit log and project settings, although the API has them                      | F6, F7   |
| No public page: visitors land on a sign-in form                                                            | F8       |

Worth keeping: plain wording, filters in the URL, light and dark mode, the chart's table view, and the airmail idea, where blue and red stand for delivered and not delivered.

## Direction

Chosen on 2026-12-26: **direction A, the route, for the whole app, with the timetable of direction B on the overview.** The reasons are in [decision 3](decisions/0003-design-direction.md), and all three directions are still in [design/f1](design/f1/a.html).

## Steps

### F1. Design direction

Study real products for this job (Stripe, Svix, Linear, Resend) and note what works, without copying. Then three directions as real HTML screens, with real data.

**You get:** three screens to choose from, then `DESIGN.md` with the rules for everything after. No change to the app.

### F2. Foundation

Colours, type, spacing and motion as tokens, for light and dark. Then the parts: buttons, fields, menus, dialogs, tables, status, messages, loading and empty states.

**You get:** one internal page that shows every part in every state: `/design` in the dashboard. The current pages already use the parts, and get their new layouts in F3 to F7.

### F3. App frame

Side navigation, a switcher for organizations and projects, a real phone menu, a command menu (`Cmd K`), messages after actions, loading, error and "not found" pages.

**You get:** all current pages inside the new frame, still working.

### F4. Events and deliveries

The core of the product. A list with quick filters, and details beside it instead of on another page. The route of each delivery, its request and response, and a replay whose result you can watch. Usable from the keyboard alone.

**You get:** from "something failed" to "sent again" without leaving the page.

### F5. Overview and first steps

The overview answers "is everything fine?" in one look: a sentence that says what needs attention, then the timetable. The timetable needs the time of each attempt, which the list of deliveries already has since F4. New users get a guide that notices each finished step.

**You get:** one look at the overview, and you know whether to act and where.

### F6. Endpoints, API keys and project settings

Endpoints with their recent health and a page of their own. A clear flow for secrets that are shown once. Dangerous actions out of the way. Renaming and deleting a project.

**You get:** the list of endpoints says which one has a problem, and its page is the place to fix it.

### F7. Team

Members, roles, and what each role may do. The audit log, readable as sentences.

**You get:** you can see who has access and who changed what, and change it in the dashboard.

### F8. Public page and sign-in

One page that explains HookFlow with a working picture of a delivery that fails and recovers, then the code to send an event. Sign-in and registration in the same style. No invented customers, quotes or numbers; the load test results are real.

**You get:** the public page at `/`. Its route is the part from the dashboard with a sample delivery: the visitor breaks the receiver and repairs it. Signing in and creating an account have the same dark blue band.

### F9. Polish

One pass over the whole app for motion, phones and tablets, keyboard and screen readers, contrast and speed. Checked with automated tools and by hand.

**You get:** what the check found is repaired, and a test checks every page from now on.

- **Screen readers and voice:** details on a phone had no main heading, and the names of two kinds of buttons did not match their text.
- **Keyboard:** long data could not be scrolled in every browser.
- **Touch:** links and the attempts of a route were too small to hit.
- **High contrast mode:** charts and the chosen row were invisible.
- **Loading:** the Members page moved while loading (layout shift 0.27, now 0).
- **Look:** uneven edges of filters and empty lists, and names that stood as close to the next value as to their own.

Measured on 2026-12-26 on one computer, with the built dashboard, a processor slowed down 4 times and a connection of 8 Mbit/s with a delay of 100 ms: the main content of the 8 measured pages was there after 0.4 to 1.1 seconds. Each loads about 330 to 400 KB.

### F10. Release

Final review of every page in a browser. New screenshots and demo recording, updated README and case study, then a commit.

**You get:** the pictures and the recording show the new design (`pnpm demo:record` makes them again). The review found two problems with long addresses, now repaired: titles broke inside a word, and in lists the names of different endpoints looked the same.

## Every step is done when

- it was looked at in a browser at 375, 768, 1440 and 1920 pixels, in light and dark
- it works with the keyboard alone, with visible focus, and contrast is at least 4.5:1 for text
- loading, empty, error and very long content were tried, not only the perfect case
- `pnpm check` and `pnpm test:browser` pass, with new tests for new flows
- you have seen it and approved it

## How the ten sources are used

They disagree in places, so each one has a job.

| Source                                                                                   | Used for                                                       | Steps    |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------- | -------- |
| [frontend-design](https://github.com/anthropics/skills/tree/main/skills/frontend-design) | Finding a direction that comes from the product                | F1, F8   |
| [design-md-skill](https://github.com/arumwu/design-md-skill)                             | How real products describe their design systems                | F1       |
| [taste-skill](https://github.com/Leonxlnx/taste-skill)                                   | Work screens: open on the task, keep evidence visible          | F1, F4   |
| [impeccable](https://github.com/pbakaus/impeccable)                                      | Rules for tools, critique and the final polish                 | F1 to F9 |
| [shadcn/ui](https://github.com/shadcn-ui/ui)                                             | Source code for accessible parts, restyled completely          | F2, F3   |
| [ibelick/skills](https://github.com/ibelick/skills)                                      | Baseline rules for spacing, type and accessibility             | F2, F9   |
| [ui-ux-pro-max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)                 | Checklist for forms, touch, navigation and charts              | F4 to F7 |
| [hallmark](https://github.com/nutlope/hallmark)                                          | The public page, and a list of patterns that look generated    | F8       |
| [motion-ref-skill](https://github.com/joepUI/motion-ref-skill)                           | Choosing a motion only where it solves a problem               | F3, F9   |
| [agent-skills](https://github.com/vercel-labs/agent-skills)                              | React performance, and the review against interface guidelines | F2, F9   |

Where they conflict:

1. The brief wins, then `DESIGN.md`, then the sources.
2. **Motion:** one source forbids it unless requested, another suggests 200 to 500 ms. Here: up to 200 ms for feedback, up to 300 ms for panels, none for decoration, and off when the system asks for less motion.
3. **Ready-made look:** shadcn/ui says not to restyle its parts. Here they are only a starting point, or HookFlow would look like every other dashboard.
4. **Work screens and the public page follow different rules.** Work screens are dense and familiar. Only the public page may be bold.

The sources are read as guides. They are not installed: some run their own scripts, and one adds a script that runs after every answer.

## Decisions for you

- **New free packages:** Base UI (accessible menus and dialogs) and Lucide (icons). The two small helpers that shadcn/ui needs were not necessary. No paid service. An animation library only if plain CSS is not enough.
- **"Send a test event" button:** not built. The guide of F5 gives a command to copy instead, which also proves that the API key works. A button needs a new API route, and would fit the page of an endpoint. For the redesign, F4 added the time of each attempt to two answers, F5 extended the analytics, F6 added the dates of the signing secrets, and F7 added names and a filter to the audit log.
- **Not included:** password reset and editing a profile, because the API cannot do them yet, and translations.
