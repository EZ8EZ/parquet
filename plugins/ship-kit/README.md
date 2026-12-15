# ship-kit

Lessons from shipping a production Next.js app with Claude Code, packaged for any repo.

| Piece | What it does |
|---|---|
| `ship-loop` skill | Commit, PR, CI wait, squash merge and production check over the GitHub REST API, with scripts |
| `phone-audit` skill | Playwright audit at 375 / 393 / 430 px: overflow, tap targets, iOS zoom, console errors |
| `measure-first` skill | Measure on real data before changing a number people act on; no placeholder values |
| `stack-gotchas` skill | Next.js 16, Tailwind 4, Prisma 7, Playwright, Vercel and CI traps, with fixes |
| `project-setup` skill | Day-one checklist so sessions stop relearning commands |
| `red-team-reviewer` agent | Read-only pre-merge review: MUST / SHOULD / NICE |

## Install

```
/plugin marketplace add EZ8EZ/parquet
/plugin install ship-kit@powerhouse-kit
```
