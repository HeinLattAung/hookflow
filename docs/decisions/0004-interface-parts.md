# 4. Interface parts

Date: 2026-12-26. Status: accepted.

**Base UI for menus, selects, dialogs and messages.** Focus, keyboard and screen reader behaviour are hard to get right and easy to break. Base UI brings the behaviour without a look, is free (MIT), and is one package. The price is a larger download than the browser's own `<select>` and `<dialog>`. Those cannot be styled the same way in every browser, and a deletion could not require an answer.

**The browser's own fields and checkboxes.** They already do everything needed, including form validation.

**No copy of shadcn/ui.** It was a reference for how the parts fit together. Its source brings its own look, variants nobody uses here, and two helper packages. HookFlow's parts are a few short files.

**Lucide for icons.** Free (ISC), one stroke style, and only the icons in use reach the browser.

**Tailwind's default values are removed.** Only the values in `DESIGN.md` exist, so a page cannot drift away from the design by accident.

**A page of our own instead of Storybook.** `/design` is one file, needs no second build, and is the real app with its real styles.
