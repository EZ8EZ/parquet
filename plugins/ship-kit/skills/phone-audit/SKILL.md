---
name: phone-audit
description: Use when asked to "optimize for iPhone", "check mobile", "audit the phone layout", or before shipping a UI change to a mobile-first web app. Drives real pages at three phone widths and reports horizontal overflow, small tap targets, inputs that make iOS zoom, console errors and non-200 pages.
---

# Phone audit

Measure first, then fix only what the audit finds. A clean audit is a finding too.

## Run it
Start the app, then:

```bash
BASE_URL=http://localhost:3000 PAGES=/,/settings node scripts/audit.mjs
```

| Env | Default | Meaning |
|---|---|---|
| `BASE_URL` | `http://localhost:3000` | where the app runs |
| `PAGES` | `/` | comma-separated paths |
| `DEVICES` | `iPhone SE,iPhone 15,iPhone 15 Pro Max` | Playwright device names (375, 393 and 430 px wide) |
| `COOKIES` | none | JSON array of `{"name","value"}`, for signed-in or role views |
| `TAP_MIN` | `24` | smallest allowed tap target in px (WCAG 2.2 AA 2.5.8); targets under 44 are counted too |
| `PW_CHROMIUM_PATH` | none | Chromium binary, if Playwright can't find its own |

Run it once per role or account that sees different UI (each team, admin vs viewer). Bugs hide in the views nobody opens.

## Fixes that worked
- **iOS zooms on any input under 16px.** One unlayered rule fixes every input at once: `@media (pointer: coarse) { input:not([type=checkbox],[type=radio],[type=range]), select, textarea { font-size: max(16px, 1em); } }`.
- **Thin chart bars can't be tapped.** Make the whole chart a scrub area: pointer events plus `setPointerCapture`, pick the nearest column by x, and set `touch-action: pan-y` so vertical scrolling still works. Keep the buttons for keyboard and screen readers.
- **Selected pill clipped in a horizontal scroller.** On mount, set the row's `scrollLeft` so the `[aria-current]` item is visible. Don't use `scrollIntoView`; it scrolls the whole page.
- **Sideways swipes between cards or tabs:** act on pointerup when |dx| ≥ 48px and |dx| ≥ 1.5·|dy|, so vertical scrolls never trigger them.

## Gotchas
- Visually hidden 1×1 inputs (screen-reader-only) are flagged as small. Check before "fixing" them.
- Inline text links inside a paragraph are exempt from the tap-size rule; the script already skips them.
- Overflow inside a container that scrolls or clips is intentional. The script only reports elements whose ancestors don't clip them.
- Tailwind 4 puts utilities in a layer, so an unlayered rule beats them. That's useful for global fixes like the zoom rule, and a trap when you expected a utility to win.
- Take screenshots a person will look at with `deviceScaleFactor: 2`; use 1 for screenshots only you will read.
