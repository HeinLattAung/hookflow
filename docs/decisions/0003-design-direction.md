# 3. Design direction

Date: 2026-12-26. Status: accepted.

Three directions were built as real screens with the same outage: A (route), B (timetable) and C (night desk). They are in [design/f1](../design/f1/a.html). The rules that follow from the choice are in [DESIGN.md](../../DESIGN.md).

**Direction A for the whole app.** A list with the details beside it is familiar, works for every page, and needs no change in the API.

**The timetable from B on the overview.** It shows an outage in one look and explains retries without words. It needs the time of each attempt from the API, and totals instead of single deliveries when there are many.

**Not C.** It starts from the problem, which is a good idea, but it needs a new way to group failures in the API and is weak for browsing. Its plain sentences are used in A.

**Blue only means delivered.** On 2026-12-26, Svix and Hookdeck both used a strong blue on a light background, as HookFlow did. Navigation and buttons are now a dark ink.

**Radio Canada instead of Schibsted Grotesk.** Schibsted leaves gaps around dots and colons when its figures have equal widths, as in `05 : 35`. Golos Text, used in the first samples, has no figures of equal width at all.
