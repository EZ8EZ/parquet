# Team usage ledger

One row per task. Tokens are the subagent totals the harness reported at completion (input + output, cached included). Use this to allocate work when budget is tight: cost per merged outcome matters more than cost per task.

| date | agent | model | task | tokens | wall time | outcome |
|---|---|---|---|---|---|---|
| 2026-12-06 | fullstack-engineer | - | Public trade tracker (D183): /trades list and /trades/[id], banked-since per side from D157-final copies plus official totals, value now beside it, coverage, sample league for fixture mode, D186 symbol pass | not reported to agent | ~3 h (one context compaction) | Committed on the worktree branch; lint, 2085 unit tests (129 files), build, e2e trades/smoke/nav/a11y 72/72 green. Live: 9 trades counted, 45 of 52 trade-weeks; earlier seasons show value now only (follow-up in D183). Hand check of one trade matched the copies. High cost: the slot-resolution design and the fixture league took most of it. |
| 2026-12-06 | fullstack-engineer | - | Report card follow-up: banked source (official totals for both parts, D157 finished slots otherwise), loader split, day cache for finished weeks, D181 revised | not reported to agent | ~1 h | Committed on the worktree branch; lint, 2046/2046 unit, e2e 6/6, build green. Measured and declined the endpoint switch before the coordinator withdrew it (0/14, 0/14, 3/14 vs official). |
| 2026-12-06 | fullstack-engineer | - | Weekly report card (D181): lib/reportcard (grading, week components via weekReview, loader, sample league), public /report-card page, nav/focus wiring, tests | not reported to agent | ~1.5 h | Committed on the worktree branch; lint, 2042/2042 unit, e2e 6/6 (report card x2, smoke, a11y, nav chip) green. Found the league is 14 rosters, not 12, and that the live lineup copies are pre-final (1 of 14 matches official in week 6); both flagged for the owner. |
| 2026-12-06 | fullstack-engineer | (not named, per the task's rule) | EZ Bets weekly lines count each roster's games: offline fit (n=1,078 team-weeks), board wiring, page, tests (D179) | not reported to agent | ~25 min | Committed on worktree branch for merge; lint, 2004/2004 unit, 35/35 e2e (odds, nav, a11y) green. Fit is real but small out of sample (32.63 -> 32.09). |
| 2026-12-06 | fullstack-engineer | - | /max-pf season first (D185): ranked season table, your roster across seasons, measured readiness study (n = 56 / 42), weeks moved below | not reported to agent | ~1 h | Committed on the worktree branch; lint, 2078 unit tests (130 files), build, e2e maxpf + smoke + a11y 64/64 green (one cold-server flake on the first combined run, hardened). Study is a 10-second offline script on public Sleeper data. |
| 2026-12-06 | fullstack-engineer | - | True max PF as an append-only weekly record (D182): freeze/merge logic, weekly data-branch job, loader with fallback, public /max-pf page, genesis check, backfill | not reported to agent | ~1 h | Committed on the worktree branch; lint, 2029 unit tests (126 files), build, e2e smoke/a11y/nav/new maxpf spec green. Genesis is 2022 (already covered); no new 2026 week was finished (week 7 still in play), so the backfill only filled week 6 banked and team names. A full public rebuild took 3 min and reproduced every written week. |
| 2026-12-06 | fullstack-engineer | - | UI pass on Lock or Hold, Numbers, EZ Bets (D178): tabs that fit, win chance beside the call, EZ Bets games/futures views, Numbers reading guide behind a tap | not reported to agent | ~1.5 h | Committed on the worktree branch; lint, 1994 unit tests, e2e 50/50 + smoke 29/29 green. About a quarter of the time went on worktree setup (install, prisma generate) and a dev-server crash mid e2e run. |
| 2026-11-25 | qa-engineer | opus | QA gate for the next release (what-if assumptions, lock board tabs, player sheet tabs, dossier copy) across 3 candidate revisions (a544aba, 1daba39, d27d8ca) | not reported to agent | ~2 h | SHIP on d27d8ca (1 MAJOR + minors), then targeted re-check of baa983b: all 8 findings fixed, SHIP; then e3f2de0 quick check, SHIP; gates green (1765 tests, lint, build, e2e 86/86 on rerun); engine no-assumption output identical to release on 40 desk comparisons. Two candidate switches cost roughly a third of the time. |
| 2026-10-01 | postdoc-market-analyst | sonnet | Market anchor study Q1-Q5 + red-team follow-ups | 306,470 | ~18 min | Changed the shipped design (blend w=0.45, age exponent 0.63). High value. |
| 2026-10-01 | phd-value-curve | opus | Value-vs-rank curve on surplus over replacement | 104,622 | 3.5 min | Shipped as D117. High value. |
| 2026-10-01 | phd-pick-curve | opus | Rookie pick curve, bootstrap by class | 109,769 | 3.3 min | Shipped (refit by lead on model scale). |
| 2026-10-01 | fullstack-engineer | opus | Post-draft pick fix D115 (worktree) | 130,835 | 8.2 min | Merged. |
| 2026-10-01 | fullstack-engineer | opus | Roster-crunch engine | 91,382 | 1.6 min | Merged. |
| 2026-10-01 | fullstack-engineer | opus | Draft-recap engine | 89,125 | 1.4 min | Merged. |
| 2026-10-01 | fullstack-engineer | opus | Gameplan developmental protection | 106,060 | 4.5 min | Merged. |
| 2026-10-01 | fullstack-engineer | opus | Draft recap UI (paired with pick PhD) | 109,263 | 3.3 min | Merged; copy later neutralized. |
| 2026-10-01 | fullstack-engineer | opus | Before tip-off panel UI (paired with curve PhD) | 111,577 | 3.9 min | Merged. |
| 2026-10-01 | fullstack-engineer | opus | Tradefinder test fixes for D117 | 86,629 | 0.8 min | Merged. |
| 2026-10-01 | red-team-reviewer | opus | Cross-team review, 12 challenges | 142,461 | 5.5 min | 4 MUST items fixed before merge. Highest value per token. |
| 2026-10-01 | qa-engineer | sonnet | 47-route sweep x3 rosters, axe 390px review | 144,607 | 6.3 min | Caught pick/player scale mismatch. |
| 2026-10-01 | docs-recorder | opus | D116 entry, API_NOTES, calibration scripts | 206,289 | 9.5 min | Merged. |
| 2026-10-01 | docs-recorder | opus | D117 entry, D116 TODOs | 101,618 | 2.1 min | Merged. |
| 2026-10-01 | docs-recorder | opus | Team definitions, docs/TEAM.md, dashboard | 150,314 | 9.7 min | Merged. |
| 2026-10-01 | docs-recorder | sonnet | Dashboard statuses + docs/TEAM.md threads | 118,643 | 2.9 min | Merged. |
| 2026-10-01 | scout | sonnet | 5 parallel codebase maps | 430,317 total (78-91k each) | ~30-50 s each | Cheap, fast, enough to plan. |
| 2026-10-01 | fullstack-engineer | opus | Home action queue (lib/actions + ActionQueue) | 114,751 | 3.2 min | Merged. |
| 2026-10-01 | fullstack-engineer | opus | Model vs market on /values (lib/marketgap) | 102,731 | 1.9 min | Merged after lead fixed deep-tail sort (relevant pool + log ratio). |
| 2026-10-01 | fullstack-engineer | opus | Crunch: taxi deadline + IR relief | 100,882 | 1.8 min | Merged. |
| 2026-10-01 | fullstack-engineer | opus | Trade evaluator measured consolidation read | 93,088 | 1.6 min | Merged. |
| 2026-10-01 | postdoc-rookie-scout | sonnet | NBA draft + college dataset, rookie prior study | 253,189 | 33 min | Shipped as D118. College stats measured to add nothing; NBA pick strongest signal. |
| 2026-12-06 | phd-value-curve | opus | Lock-in trade values: out-of-sample study of a lock-in value signal vs the market (D180) | not reported to agent | ~40 min | Clean negative: blend does not beat the market on the 2025 test (dRMSE +0.094 [-0.010, 0.205], n=256); no values changed, Step 2 not built. Study, doc, D180 committed. ~1,800 Sleeper log fetches (~6 min). |
| 2026-12-01 | red-team-reviewer | opus | Review 8e9eac2 (headline-case odds titles, seasonSpan, EZ Bets, page-naming chip) | not reported to agent | ~10 min | No MUST; 2 SHOULD (raw Sleeper seasons left on /odds method text, D163 header format), 3 NICE. Did not run tests (running elsewhere). |
| 2026-11-24 | fullstack-engineer | opus | Head-to-head lock-in UI: matchup, win chance, opponent sheet, what-if, boom/bust, availability, model call, lock history (lockin-opponent-ui) | not reported to agent | ~1.5 h | On branch for review; test, lint, build, 85/85 e2e green on the fixture. Contract moved five times mid-task; flagged a card vs what-if mismatch the engine is fixing. |
| 2026-11-17 | fullstack-engineer | opus | Tonight UI for the play-first engine (tonight-ui branch, 8 commits) | not reported to agent | ~2 h incl. one context reset | On branch for PR; test, lint, build, 82/82 e2e green. Caught an engine bug live (Out player started first). |
| 2026-11-16 | docs-recorder | opus | Docs realignment: README rewrite, D119-D133 + index, methodology production/lock-in, API_NOTES, SHELVED S1, QUESTIONS 10, TEAM handoff, .env.example, TS-era refs | not reported to agent | ~1.5 h | Committed on worktree branch for review; gates green. |

## Read-outs (2026-10-01)
- Opus implementation tasks with a tight brief cost ~85-130k tokens and 1-8 minutes each; the brief quality, not the model, decided whether they merged cleanly.
- The red-team pass (~142k) prevented a wrong anchor from shipping: the best cost/benefit of the day.
- Long empirical studies (~300k) are worth it only when their answer can change a shipped constant; scope them to that.
- Scouts on sonnet are the cheapest way to cut the lead's own reading time.
