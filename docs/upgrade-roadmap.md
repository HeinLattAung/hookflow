# Upgrade roadmap

Safer and faster first, then motion. One step at a time, with approval in between, at no cost.

- [x] U1. Measure, and set limits that a test checks: [performance](architecture/performance.md)
- [x] U2. Browser security: [injected scripts are blocked, unused browser features are off](decisions/0006-browser-protection.md)
- [x] U3. Server security: [limit wrong API keys](architecture/security.md#rate-limits), [delete expired data](architecture/database.md#retention), [keep slow endpoints from blocking others](architecture/delivery.md#slow-endpoints)
- [x] U4. Performance: [fewer scripts, no needless updates](architecture/performance.md#results-after-the-performance-step), [a million events](architecture/performance.md#a-million-events)
- [x] U5. Motion, the base: [rules](../DESIGN.md#motion), buttons, menus, dialogs, messages, loading
- [x] U6. Motion in the app: [the route, new rows, lists with details, the first page](../DESIGN.md#motion)
- [x] U7. Release: all tests, documentation, demo recording

Motion must not cost speed: only `opacity`, `scale`, `translate` and `rotate`, no animation library, within the limits of U1, and off with "reduce motion".
