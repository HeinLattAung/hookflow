# HookFlow design

The rules for every screen. When a screen needs something else, change this file first. The values are in [globals.css](apps/dashboard/src/app/globals.css), and `/design` in the dashboard shows every shared part in every state.

Why it looks like this: [decision 8](docs/decisions/0008-night-design.md).

## Idea

**HookFlow is a small post office at night.** A courier pigeon in a red cap carries each webhook to a shop, and every endpoint is a shop. If the shutter is down, nobody takes the webhook, so the pigeon waits and knocks again. Someone who has never heard of webhooks can understand the product from that picture.

The picture explains, and the facts stay exact. "Nobody answered" always stands beside the real reason, such as 503.

The reader is a developer looking for a failure, often in a hurry. Every screen answers first: does something need me, and what can I do? The drawings never stand between the reader and that answer.

## The drawings

| Drawing            | Means                          | Where                                                  |
| ------------------ | ------------------------------ | ------------------------------------------------------ |
| Shop, shutter up   | The endpoint accepts webhooks  | Endpoints, one endpoint, an event, a delivery          |
| Shop, shutter down | It does not, or it is disabled | The same                                               |
| Courier pigeon     | HookFlow itself                | First page, signing in, overview, replays, first steps |
| Post office        | HookFlow as a place            | First page, signing in, first steps, end of the menu   |
| Road               | The thick line below a heading | Every page. Everything drawn stands on it              |

- **One scene for each page,** in its heading. In rows there are only the small shop of an endpoint and the cap of a member, which show what kind it is. Keys hang on API keys, caps on Members, a book lies on Audit log, and a signpost shows the name of the project on Settings. On a phone these small ones are left out.
- **The state is real.** A shutter moves only because of data, or because the reader did something.
- **The sign of a shop** comes from its address, because an endpoint has no name of its own: the first part of the host that is not `www`, `api`, `app`, `hooks` or `webhooks`, with spaces for `-` and `_`. `night-shop.example` becomes "Night Shop". If two are the same, the last part of the path takes its place, and a server on one's own computer is named by its path or its port. At most 14 characters fit. The code is in `lib/signs.ts`. The full address always stands near it.
- **The colour of a shop** helps to find it again and means nothing else. There are six, given out in the order in which the endpoints were added, and they are the same on every page.
- **A full street:** up to 8 endpoints are shops. More become a list with a small shop in each row, with those that need help first.
- **For screen readers** a drawing is hidden when the words beside it say the same. Otherwise it has a label.
- Outlines are `#0d1633` and 3.5 wide in light and dark. That is why drawings stand on `stage`, never on the dark ground. A small shop in a row has its own piece of `stage`.

## The route

It appears in three sizes. The marks always mean the same:

| Mark                | Meaning                           |
| ------------------- | --------------------------------- |
| Green ring          | Delivered on the first attempt    |
| Small red cross     | An attempt failed                 |
| Filled green circle | Delivered after more than one try |
| Filled red square   | Gave up                           |
| Line                | Waiting, in the colour of the end |
| Dotted amber circle | Sending now, or to come           |
| Short grey stroke   | Canceled                          |

- **In a list row:** small, without text. It has a text label for screen readers.
  Marks keep a small distance, because the first waits would be too short to see.
- **On a delivery:** large, with the time, answer and wait of each attempt. The marks are larger, with a tick or a cross inside. It runs downwards where it has less than 560 pixels of width.
- **On the overview, as the timetable:** one lane for each endpoint, all on the same clock. Where nothing was accepted, the line turns from green to a dashed red one.

Lengths: the timetable uses true time. The other two use the square root of the time, because waits go from 5 seconds to 15 minutes. That is why the waits are also written as text.

Limits: the timetable draws single deliveries only for short periods. With more than 60 late deliveries in a lane, more than 12 at the same time, or a period longer than an hour, it shows totals for each time slot instead. In totals, a light green block with a green edge means delivered late.

## Colour

| Token       | Light     | Dark      | Used for                                            |
| ----------- | --------- | --------- | --------------------------------------------------- |
| `ground`    | `#ffffff` | `#0f1630` | Page                                                |
| `stage`     | `#ffffff` | `#22338a` | Headings with a drawing                             |
| `tint`      | `#eefafd` | `#172144` | Row under the pointer                               |
| `picked`    | `#dcf3fa` | `#1d3a5c` | Selected row                                        |
| `line`      | `#d5daea` | `#2c3860` | Dividers. Never the only edge of a control          |
| `edge`      | `#0d1633` | `#7d8cc0` | Edges of fields and buttons                         |
| `road`      | `#0d1633` | `#4459a8` | The thick line below a heading                      |
| `ink`       | `#0d1633` | `#eaf1ff` | Text                                                |
| `soft`      | `#4f5876` | `#a9b6d9` | Secondary text                                      |
| `frame`     | `#2a3f9f` | `#1a2766` | Navigation, forms that open in a page               |
| `ice`       | `#7fe7f2` | `#7fe7f2` | Current page, main button on `frame`. Text: `night` |
| `action`    | `#0d1633` | `#7fe7f2` | Main button                                         |
| `on-action` | `#ffffff` | `#0d1633` | Text on the main button                             |
| `code`      | `#0d1633` | `#080d20` | Payloads, answers, keys                             |
| `green`     | `#0a7f5a` | `#5fe0ab` | Marks: delivered                                    |
| `good`      | `#08664a` | `#5fe0ab` | Words: delivered                                    |
| `red`       | `#d3263a` | `#ff8b95` | Marks: failed                                       |
| `bad`       | `#b01c2f` | `#ff9fa8` | Words: failed, errors, deleting                     |
| `amber`     | `#8a5a00` | `#ffd166` | Marks: waiting or sending                           |
| `wait`      | `#7a4f00` | `#ffd166` | Words: waiting or sending                           |
| `on-mark`   | `#ffffff` | `#0d1633` | The tick or cross inside a mark                     |
| `focus`     | `#2f58c9` | `#7fe7f2` | Focus ring. On `frame` it is `ice`                  |

- **Green means delivered, red failed, amber waiting.** These three appear nowhere else in the app, except in the drawings. Blue is the night and has no meaning.
- On `frame`, text is white, secondary text is `#dbe3ff`, the main button is `ice`, and an error is `#ffc2c9` with a field edge of `#ff8b95`.
- Colour never carries a meaning alone: there is always a shape or a word. Green and red look alike to some readers, so a delivered mark is round and a failed one is a cross or a square.
- Text has a contrast of at least 4.5:1 on every surface it is used on, and controls at least 3:1. Checked for all pairs above.
- No gradients and no glow.

## Type

- **Radio Canada Big** in 700 for titles and headings, set tight (-0.025em), with the class `headline`. The same family as the text, drawn for large sizes.
- **Radio Canada** for everything else, in 400, 500 and 600. It was drawn for a broadcaster, its figures have equal widths, and `I`, `l` and `1` look different. Free, under the Open Font License.
- **Noto Sans Myanmar** for Burmese names, as a fallback.
- **Spline Sans Mono** only for code: payloads, headers, answers and keys. Not for times or numbers.

| Use                      | Size, line height | Weight, font |
| ------------------------ | ----------------- | ------------ |
| First page, signing in   | 44 to 104, 1      | 700, Big     |
| Title of the overview    | 38 to 68, 1       | 700, Big     |
| Large titles, first page | 38 to 68, 1       | 700, Big     |
| Page title               | 34 to 48, 1       | 700, Big     |
| Title of details         | 28 to 40, 1.1     | 700, Big     |
| Section title            | 22 to 26, 1.1     | 700, Big     |
| Sentence below a title   | 18, 1.5           | 400          |
| Text                     | 16, 1.5           | 400          |
| Names in a list          | 16, 1.35          | 600          |
| Secondary                | 15, 1.35          | 400          |
| Code                     | 13, 1.65          | 400          |

Fields use 16 everywhere, because iOS zooms into smaller ones. The large title of the overview is a sentence about the state, such as "Night Shop isn't answering the door". When all is well it says so in the same size.

Numbers always use `tabular-nums`, except in titles, where it would make wide gaps, and stand right-aligned in tables. Sentence case everywhere, no capitals for labels, no small label above a title.

## Space and shape

- **Spacing:** 4, 8, 12, 16, 24, 40. Close things belong together: 8 to 12 inside a group, 40 between sections.
- **Page:** the navigation is 232 wide, the content at most 1320, with 48 at the sides, and down to 16 on a phone.
- **The road** is 8 thick and runs below the heading of every page, from edge to edge. Between a list and its details the line is 3.
- **Lines and space instead of boxes.** A box is only for something that floats (menu, dialog) or is quoted (code). Never a box in a box.
- **Edges:** 2.5 thick on everything that can be pressed or filled in, and on what floats.
- **Corners:** 10 on things that can be pressed, on code and on dialogs, and 6 on what is inside one of these. Rows, tables and sections have none.
- **Shadow:** only on things that float.
- **Touch:** controls are at least 44 high, and main buttons and fields 48. In a row of buttons all are as high as the main one. A small link keeps its size and gets a larger area to hit, with the class `tap`.

## Layout

- **Desktop:** navigation on the left, with the project at the top and the account at the bottom. Events and deliveries show the details beside the list, not on another page. The title and the filters are above both, and below the road each of the two scrolls by itself. The list is 430 wide, and down to 310 in a narrower window.
- **Below 1100:** the navigation becomes a top bar with the project and four tabs: Overview, Deliveries, Endpoints and More. More opens the other pages and the account, and it is marked when one of them is open. The bar stays at the top while the page scrolls. Below 900 the tabs are a second row, and only that row stays.
- **Failures** that wait for someone are counted in red at Deliveries, on every page.
- **Without a project** (the list of projects, a project that does not exist): only the top bar, because there is nothing to navigate.
- **The first page** opens with a street at night, with the post office, the shops and the courier, the same in light and dark. The visitor can close a shop and watch what HookFlow does, with the exact route below the street. The sections below it follow light and dark. Signing in and creating an account show the post office at the left, and the form follows light and dark. Below 1100 only the courier is left, above the form.
- **Below 700:** the list and the details are separate views with a way back. Nothing is hidden without another way to reach it.
- **Below 480 of height** (a phone on its side, or with its keyboard open): the bar and the filters of a list scroll away, so that there is room for rows. The buttons of a dialog stay in sight at every height.

## Components

- **Use the shared parts** in `components/`: `ui`, `forms`, `select`, `segments`, `overlays`, `toasts`, `table`, `split`, `delivery-status`, `delivery-route`, `drawings`, `url` and `timetable`. A new part, or a new state of one, is added to `/design` too.
- **Buttons:** one main button per screen. Others have an `edge` of 2.5. The main button of a page stands beside its title. Deleting is a red word in a menu or a dialog, never beside the everyday buttons. Deleting a whole project has its own section at the end of its settings, and asks for the project's name.
- **Forms that add something** open as a `frame` band below the heading (`components/band.tsx`), with the page still readable below. Escape closes it, and the button that opened it gets the focus back. On a page that is not their own, like the overview, the same forms are dialogs. Changing or deleting something that exists is asked in a dialog.
- **Secrets that are shown once:** always a dialog that a click outside does not close, also if the form was a band: a link clicked beside a band would lose the secret. Copying is the main button until it is done, and closing without it asks again.
- **Health of an endpoint in a list:** one mark for each hour. Failures are red and also taller, and the words beside the marks say the same. What is only waiting is called waiting.
- **Tables of numbers:** the failures are never outside the screen of a phone.
- **Choices that need a sentence each,** such as roles: radio buttons with the sentence below the name, not a menu that hides it.
- **Status:** a mark and a word in the colour of the status. No coloured pill in every row.
- **Where an event went:** one shop for each endpoint, up to 4. More are rows.
- **A replay:** one bar with a part for each result, as long as its share, and the numbers in words below.
- **Lists with details** (`split`): rows by day with a name, one line below it, the route, and the result in a word above the time. Where the list is narrower than 384, the word is only for screen readers. For Tab a list is one stop. The arrow keys move between rows, and open details follow.
- **Long names** (`url`): in a title or a heading, an address breaks before a slash and an event type before a dot or an underscore, never inside a word. In a row, an address loses its middle, because endpoints of one server differ only at the end.
- **The result of a delivery** (`headlineOf` in `lib/attempts.ts`) is a title in the words of the post office. "Nobody answered" only if nobody did, or if the server had a problem of its own (500 and above). With any other answer the shop "did not take it". The status, the exact answer, the advice and "Send again" stand directly below. The shutter is down after a failed attempt and goes up when sending again worked.
- **Advice:** a failed attempt says what happened and what to do about it (`lib/attempts.ts`).
- **Selected row:** the `picked` surface, never a coloured bar at the side.
- **Command menu** (`Cmd K` or `Ctrl K`): every page, the main actions, other projects, and events by type. A new page is added to `lib/pages.ts`, which also feeds the navigation. It never opens over another dialog.
- **Empty:** say what belongs here and offer one next step.
- **Loading:** keep the shape of the content, and show it only after 200 ms. Nothing that is already readable may move when the data arrives.
- **Not loaded:** the message and "Try again", in place of the data. The rest of the page stays usable. A page that crashes keeps the navigation.
- **Messages:** a message in the corner only when the page itself does not show the result. One about a failure stays until it is closed.
- **Errors:** beside the thing that failed, with what happened and what to do. One about a field stands below that field, which also gets the focus.
- **High contrast mode of the system:** it replaces the colours. What is chosen gets an outline, buttons an edge, and charts keep their colours (`data-marks`).
- **Labels for screen readers** contain the visible words in the same order, or control by voice does not find the button.
- **Icons:** Lucide, 18 pixels, one stroke width. Always with a word, or with a label for screen readers.

## Motion

Motion answers one question: what did this change, and where did it go? If it answers nothing, it is left out.

| What                                    | Time   | How                                                                                             |
| --------------------------------------- | ------ | ----------------------------------------------------------------------------------------------- |
| Pressing a button                       | 100 ms | It shrinks a little. Not if it opens a menu, which moves                                        |
| A tick, a new word, an error, a spinner | 150 ms | Fades in. An error also comes down 4 pixels                                                     |
| Menus and lists of choices              | 150 ms | Grow a little out of the button that opened them                                                |
| The chosen one of a few                 | 200 ms | Its edge slides to it from the one before                                                       |
| Dialogs and the command menu            | 200 ms | Fade in and grow a little, and the page behind gets darker                                      |
| The colour of the open row              | 200 ms | Moves there from the row that was open before                                                   |
| Details beside a list                   | 150 ms | Fade in                                                                                         |
| New rows in a list                      | 300 ms | Come out from under the heading and push the others down. Not for someone who has scrolled down |
| A new result in a row, a finished step  | 300 ms | The mark pops up                                                                                |
| A new attempt on a route                | 300 ms | Its mark pops up, the line draws itself, and the older stops make room                          |
| The menu on a phone, and messages       | 300 ms | Come in from the edge they belong to                                                            |
| Anything that closes                    | 120 ms | Fades out. Leaving is faster, because the reader is done                                        |
| Loading                                 | slow   | After 200 ms the shapes appear and get lighter and darker                                       |

- **Only `opacity`, `scale`, `translate` and `rotate` move.** The browser can do that without drawing the page again. Colours and sizes change at once.
- **Nothing waits for motion.** A dialog can be typed into and closed while it still opens. What leaves cannot be clicked any more.
- **Starting fast, ending slowly**, with the one curve `ease-out`. No bouncing.
- **Not on the things themselves:** no motion for a row under the pointer, for numbers that update, or for text that is already readable.
- **One special moment:** on the first page the route draws itself once, stop by stop, in about a second. It starts with the page and does not wait for the scripts.
- **Otherwise nothing moves on page load**, and nothing for decoration. Only what changes while someone watches may move.
- **The courier flies only on the first page,** and only after the visitor closes or opens the shop. A flight takes 600 ms, the one exception to the 300 above, and it beats its wing on the way. In the app the pigeon sits still, also where no row of a list is open yet. A shutter moves in 300 ms, when sending again worked or a shop stopped answering.
- **With "reduce motion" on**, everything changes at once. Only a spinner still turns, slowly.
- **No library.** The browser's own transitions are enough. The names are in `globals.css`: `pops`, `dims`, `presses`, `turns`, `appears`, `enters`, `arrives`, `draws`, `breathes`, and only on the first page `flies` and `flaps`. What they cannot do is in `lib/motion.ts`: fading out what React removed, and letting something move from its old place.

Browser tests use the shared parts, the first page, a list and a route, and fail if anything else than these four properties moves or takes over 300 ms. `pnpm test:speed` checks that it stays smooth.

## Words

- **The words of the post office** are for titles and short sentences: knock, closed, nobody answered, your street. Buttons, menus, tables and errors use the exact words: send again, endpoint, attempt, 503.
- Say what happened: "order.shipped did not reach warehouse", not "Delivery failed".
- One name for one thing: delivery, attempt, endpoint, "send again". The Replays page keeps its name, because the API uses it.
- Buttons say what they do, with the number: "Send 5 again".
- Never promise that something is delivered exactly once.
