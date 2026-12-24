@AGENTS.md

## Commands (keep this file short: commands and traps only)
- Install: `pnpm install`
- Dev server (local Postgres `ci`/`ci`, same as CI):
  `LEAGUE_PROVIDER=sleeper DATABASE_URL=postgresql://ci:ci@localhost:5432/ci NEXT_PUBLIC_USE_PLAYER_PHOTOS=true PARQUET_FULL_ACCESS_PASSWORD=devpw-local pnpm next dev -p 3111`
- Sign in locally: cookie `parquet_full` = `await accessToken("devpw-local")` from `lib/auth/focus.js`, plus `parquet_roster=<roster id>` and `parquet_guide=1`
- Unit tests: `npx vitest run` - lint: `npx eslint <files>`
- e2e: `npx playwright test e2e/<spec>.js --trace off --reporter=line` (cloud containers: prefix `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`)
- Schema drift: `DATABASE_URL=... npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` (empty output = no drift)
- Phone audit: `plugins/ship-kit/skills/phone-audit/scripts/audit.mjs` with `BASE_URL=http://localhost:3111` and the cookies above in `COOKIES`

## Where things live
- **Start with `docs/MAP.md`**: topic to file to the decision that holds now, and which job writes which data file
- Decisions: `docs/DECISIONS.md`; the next number is the last `## D` heading + 1
- Agent team: `.claude/agents/`, with per-agent notes in `.claude/agent-memory/`
- Shipping, phone audit, gotchas: the `ship-kit` plugin in `plugins/ship-kit/` (`/plugin marketplace add EZ8EZ/parquet`)

## Traps
- **Free hosting plan: read `docs/HOSTING.md` before adding a page, timer, scheduled job, or anything that calls the live site.** Vercel switched the app off once (Dec 2026) and the one-time unblock is used. Never loop, poll or audit against production; use localhost.
- Data-branch loaders revalidate on a timer, so production lags a data update by about 15-20 minutes. That is not a bug.
- Secrets (DATABASE_URL, the production password) live only in Vercel env vars. Never print, commit or ask for them.
- Scraped rankings and tracked trade attempts stay in Neon behind the password, never in git.
