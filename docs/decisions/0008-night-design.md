# 8. The night design

Date: 2027-01-01. Status: accepted. Replaces the look of [decision 3](0003-design-direction.md). Its layout stays: a list with the details beside it, and the timetable on the overview.

The first design was clear but looked like many other tools for developers. Three versions were built as prototypes to click through: a clean blue one, a post office by day in yellow, and the same street at night. The night street was chosen.

**A picture that explains the product.** A courier, shops with shutters and a road say "delivery, closed, try again" before anyone reads a word. It is drawn in SVG by hand, so it costs nothing, needs no library and no image files, and follows the data.

**Exact words beside the picture.** A developer must see 503 and not only "nobody answered". So the words of the post office stay out of buttons, tables and errors.

**Green means delivered, not blue.** Blue is now the night, so it can no longer carry a meaning. Green and red are hard to tell apart for some readers, so the marks also differ in shape.

**Dark mode stays.** Its dark outlines would disappear on a dark page, so drawings stand on a blue `stage`. The first page is always night.

**No name for an endpoint.** The prototype had one, but the database does not. The sign of a shop comes from the address instead. A real name would need a change in the API, the database and the SDK for something the address already says.

**A street only up to 8 endpoints.** More shops would hide the one that is closed, so a longer street is a list with problems first.
