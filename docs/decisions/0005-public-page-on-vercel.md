# 5. Only the public page is hosted

Date: 2026-12-27. Status: online at <https://hookflow-khaki.vercel.app>. Every push to `main` updates it.

**The public page alone, on Vercel.** It shows the idea in a minute, needs no API and holds no data. The Hobby plan is free for personal projects. Instead of signing in, it leads to the recording and to GitHub.

**Not the whole app.** The worker has to run all the time, which Vercel does not offer, and free plans elsewhere put a process to sleep, so retries would stop. An open sign-up would also let strangers send requests from our server.

**A setting at build time instead of a second site.** `NEXT_PUBLIC_SHOWCASE=true` changes a few links and sections of the same page, so the two cannot drift apart. The price is a few conditions in `page.tsx`, and one more build in CI.
