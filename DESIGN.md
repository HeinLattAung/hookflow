# HookFlow design

The rules for every screen. When a screen needs something else, change this file first. The values are in [globals.css](apps/dashboard/src/app/globals.css), and `/design` in the dashboard shows every shared part in every state. The first samples are kept in [docs/design](docs/design/f1/a.html), but the app is newer.

## Idea

**A webhook has a route.** It is accepted, tried, maybe tried again, and it arrives or it does not. The interface draws that route from real times. This is the one memorable element. Everything around it is quiet, so a problem is the loudest thing on the screen.

The reader is a developer looking for a failure, often in a hurry. Every screen answers first: does something need me, and what can I do?

## The route

It appears in three sizes. The marks always mean the same:

| Mark                  | Meaning                           |
| --------------------- | --------------------------------- |
| Blue bar              | Delivered on the first attempt    |
| Small open red circle | An attempt failed                 |
| Filled blue circle    | Delivered after more than one try |
| Filled red square     | Gave up                           |
| Line                  | Waiting, in the colour of the end |
| Open amber circle     | Sending now, or dashed: to come   |
| Short grey stroke     | Canceled                          |

- **In a list row:** small, without text. It has a text label for screen readers.
  Marks keep a small distance, because the first waits would be too short to see.
- **On a delivery:** large, with the time, answer and wait of each attempt. The marks are larger, with a tick or a cross inside. It runs downwards where it has less than 560 pixels of width.
- **On the overview, as the timetable:** one lane for each endpoint, all on the same clock. A pale red area runs from the first to the last failed attempt of an outage.

Lengths: the timetable uses true time. The other two use the square root of the time, because waits go from 5 seconds to 15 minutes. That is why the waits are also written as text.

Limits: the timetable draws single deliveries only for short periods. With more than 60 late deliveries in a lane, more than 12 at the same time, or a period longer than an hour, it shows totals for each time slot instead. In totals, a light blue block with a blue edge means delivered late.

## Colour

| Token        | Light     | Dark      | Used for                                   |
| ------------ | --------- | --------- | ------------------------------------------ |
| `ground`     | `#ffffff` | `#12172b` | Page                                       |
| `tint`       | `#f3f4f8` | `#1a2139` | Code, row under the pointer                |
| `picked`     | `#e6e9f5` | `#1f2747` | Selected row                               |
| `line`       | `#dcdfe8` | `#2b3454` | Dividers. Never the only edge of a control |
| `control`    | `#858ca3` | `#6b769c` | Edges of fields and buttons                |
| `ink`        | `#17203f` | `#e8ebf5` | Text                                       |
| `soft`       | `#59617c` | `#a5adc6` | Secondary text                             |
| `frame`      | `#1a2450` | `#0c1020` | Navigation                                 |
| `frame-pick` | `#2d3a72` | `#232c4f` | Current page in the navigation             |
| `frame-soft` | `#b4bcdc` | `#a5adc6` | Other pages in the navigation              |
| `action`     | `#1a2450` | `#e8ebf5` | Main button                                |
| `on-action`  | `#ffffff` | `#12172b` | Text on the main button                    |
| `blue`       | `#2f58c9` | `#6c8df0` | Delivered, and the focus ring              |
| `red`        | `#c6273a` | `#f0606d` | Failed, errors, deleting                   |
| `red-tint`   | `#fcecee` | `#29192c` | Behind an outage or an error               |
| `amber`      | `#8a5a00` | `#e0b050` | Waiting or sending                         |

- **Blue means delivered.** Buttons use `action`, and links are underlined ink. Blue buttons would also make HookFlow look like its competitors.
- Colour never carries a meaning alone: there is always a shape or a word.
- Text has a contrast of at least 4.5:1 on every surface it is used on, and controls at least 3:1. Checked for all pairs above.
- No gradients and no glow.

## Type

- **Radio Canada** for everything, in 400, 500 and 600. It was drawn for a broadcaster, its figures have equal widths, and `I`, `l` and `1` look different. Free, under the Open Font License.
- **Noto Sans Myanmar** for Burmese names, as a fallback.
- **Spline Sans Mono** only for code: payloads, headers, answers and keys. Not for times or numbers.

| Use                    | Size, line height | Weight |
| ---------------------- | ----------------- | ------ |
| Page title             | 28, 1.2           | 600    |
| Page title on a phone  | 24, 1.2           | 600    |
| Section title          | 18, 1.2           | 600    |
| Text                   | 15, 1.45          | 400    |
| Names in a list        | 15, 1.45          | 500    |
| Secondary, table heads | 14, 1.45          | 400    |
| Code                   | 13, 1.6           | 400    |

Fields use 16 on phones, because iOS zooms into smaller ones. The public page and the page for signing in add one larger size, `display`: 36 to 68, line 1.04.

Numbers always use `tabular-nums` and stand right-aligned in tables. Sentence case everywhere, no capitals for labels, no small label above a title.

## Space and shape

- **Spacing:** 4, 8, 12, 16, 24, 40. Close things belong together: 8 to 12 inside a group, 40 between sections.
- **Page:** the navigation is 204 wide, the content at most 1320, with 36 at the sides, 24 on a tablet and 16 on a phone.
- **Lines and space instead of boxes.** A box is only for something that floats (menu, dialog) or is quoted (code). Never a box in a box.
- **Corners:** 6 on things that can be pressed, 4 on code, 10 on dialogs. Rows, tables and sections have none.
- **Shadow:** only on things that float.
- **Touch:** controls are at least 44 high on touch screens, and 36 with a mouse. A small link keeps its size and gets a larger area to hit, with the class `tap`.

## Layout

- **Desktop:** navigation on the left, with the project at the top and the account at the bottom. Events and deliveries show the details beside the list, not on another page. The list is 400 wide, and 352 or 320 in a narrower window.
- **Below 1100:** the navigation becomes a top bar with a menu. The project stays in the bar.
- **Without a project** (the list of projects, a project that does not exist): only the top bar, because there is nothing to navigate.
- **Public pages** (the first page, signing in, creating an account): a dark blue band, the same in light and dark, that holds the logo, one large sentence and a route. The first page shows it above the content, and signing in shows it at the left. It is the only place for large type.
- **Below 700:** the list and the details are separate views with a way back. Nothing is hidden without another way to reach it.

## Components

- **Use the shared parts** in `components/`: `ui`, `forms`, `overlays`, `toasts`, `table`, `split`, `delivery-status`, `delivery-route`, `url` and `timetable`. A new part, or a new state of one, is added to `/design` too.
- **Buttons:** one main button per screen. Others have a `control` edge. Deleting is a red word in a menu or a dialog, never beside the everyday buttons. Deleting a whole project has its own section at the end of its settings, and asks for the project's name.
- **Secrets that are shown once:** a dialog that a click outside does not close. Copying is the main button until it is done, and closing without it asks again.
- **Health of an endpoint in a list:** one mark for each hour. Failures are red and also taller, and the words beside the marks say the same.
- **Choices that need a sentence each,** such as roles: radio buttons with the sentence below the name, not a menu that hides it.
- **Status:** a mark and a word in the colour of the status. No coloured pill in every row.
- **Lists with details** (`split`): rows by day with a name, one line below it, the route and the time. For Tab a list is one stop. The arrow keys move between rows, and open details follow.
- **Addresses** (`url`): in a title they break before a slash. In a row they lose their middle, because endpoints of one server differ only at the end.
- **Advice:** a failed attempt says what happened and what to do about it (`lib/attempts.ts`).
- **Selected row:** the `picked` surface, never a coloured bar at the side.
- **Command menu** (`Cmd K` or `Ctrl K`): every page, the main actions, other projects, and events by type. A new page is added to `lib/pages.ts`, which also feeds the navigation. It never opens over another dialog.
- **Empty:** say what belongs here and offer one next step.
- **Loading:** keep the shape of the content, and show it only after 200 ms. Nothing that is already readable may move when the data arrives.
- **Not loaded:** the message and "Try again", in place of the data. The rest of the page stays usable. A page that crashes keeps the navigation.
- **Messages:** a message in the corner only when the page itself does not show the result. One about a failure stays until it is closed.
- **Errors:** beside the thing that failed, with what happened and what to do.
- **High contrast mode of the system:** it replaces the colours. What is chosen gets an outline, buttons an edge, and charts keep their colours (`data-marks`).
- **Labels for screen readers** contain the visible words in the same order, or control by voice does not find the button.
- **Icons:** Lucide, 18 pixels, one stroke width. Always with a word, or with a label for screen readers.

## Motion

- Feedback up to 150 ms, menus 200 ms, panels up to 300 ms, starting fast and ending slowly.
- Only `transform` and `opacity`.
- One special moment: when a delivery is sent again, its route grows with each real attempt.
- Nothing moves for decoration, and nothing moves on page load. With "reduce motion" on, everything changes at once.

## Words

- Say what happened: "order.shipped did not reach warehouse", not "Delivery failed".
- One name for one thing: delivery, attempt, endpoint, "send again". The Replays page keeps its name, because the API uses it.
- Buttons say what they do, with the number: "Send 5 again".
- Never promise that something is delivered exactly once.
