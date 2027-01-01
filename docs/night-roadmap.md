# Night roadmap

The [night design](decisions/0008-night-design.md) in the real app. One step at a time, with approval in between, at no cost. The work was done on a branch, because every push to `main` changes the live page.

- [x] N1. Rules and missing designs: [DESIGN.md](../DESIGN.md), dark mode, and the pages that had no design yet
- [x] N2. Base: colours, fonts, buttons, fields, menus, tables, messages, and the shop, courier and post office as parts on `/design`. The small drawings of single pages come with those pages.
- [x] N3. Navigation and overview
- [x] N4. Deliveries and events
- [x] N5. Endpoints, replays, API keys, members, audit log, settings, projects
- [x] N6. First page, signing in, creating an account
- [x] N7. Release: all tests, new pictures and demo video, documentation

For every step:

- Every feature stays. Only the look and the layout change.
- Real data, also difficult data: long addresses, many endpoints, empty projects.
- Desktop and phone, light and dark, and the keyboard alone.
- The limits for [speed](architecture/performance.md) and the [browser protection](decisions/0006-browser-protection.md) still hold, and no animation library is added.
