---
name: stack-gotchas
description: Use when working in a Next.js 16 / React 19 / Tailwind 4 / Prisma 7 / Playwright / Vercel / Neon / Vitest codebase, especially before writing framework code, running migrations or end-to-end tests, or debugging stale production data. Known traps that cost real time, with the fix for each.
---

# Stack gotchas

Each entry is something that broke once and cost real time. Check the installed docs before you trust memory.

## Next.js 16
- APIs differ from older training data. Read `node_modules/next/dist/docs/` for the feature before you write it.
- `after()` from `next/server` runs work after the response is sent. Use it for logging or analytics writes that must never slow down or break a request.
- `fetch(url, { next: { revalidate: N } })` serves stale data while it revalidates. Stacked with any in-process memo, production can lag a data-branch update by about 15–20 minutes. Re-request before you call it a bug.
- Give every outbound fetch a timeout: `signal: AbortSignal.timeout(5000)`.

## Tailwind 4
- Utilities live in a cascade layer, so any unlayered CSS beats them. Global fixes (like the 16px input rule) belong in unlayered CSS; component styling should stay in utilities.

## Prisma 7
- `prisma migrate diff --from-url` is gone. Use `--from-config-datasource --to-schema prisma/schema.prisma --script` (the config file reads `DATABASE_URL`). An empty script means no drift.
- AI agents are blocked from `prisma db push --accept-data-loss`. Apply the migration SQL to a local database with `psql` instead.

## Playwright and testing
- If `import "playwright"` fails, import from `@playwright/test`. Cloud containers may ship Chromium at a fixed path; pass `executablePath`.
- Run suites with `--trace off` unless you are debugging one test (traces cost about a third of the CPU).
- Emulate a named phone (`devices["iPhone 15"]`) instead of a raw viewport, so touch and DPR come along.

## GitHub and CI
- `gh pr`/`gh issue`/`gh repo view` need GraphQL. Where it's refused, use `gh api` REST. See the `ship-loop` skill.
- CodeQL flags `url.includes("host.com")` anywhere, including tests. Compare `new URL(url).hostname`.
- Only GitHub Actions can write to a protected data branch. Data jobs commit JSON there; the app fetches the raw file with a revalidate window.

## Vercel and Neon
- Keep database URLs and secrets in Vercel environment variables. Never echo them, never commit them, never ask anyone to paste them into chat.
- To check a production deploy, read the GitHub Deployments API for the merge sha (`ship-loop/scripts/wait-deploy.sh`), then curl the routes.

## Shell
- Heredocs that contain `${...}` or backticks can trip safety checks or break quoting. Write files with the editor tool or Python instead.
- Before deleting or overwriting anything, look at it first.
