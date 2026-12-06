# fullstack-engineer - memory

Lessons from past tasks, newest first. Read before starting; append when done.

## 2026-12-06 (true max PF record, D182)
- Check the calendar before you promise "weeks added": the brief expected new 2026 weeks, but week 7 was still in play (7 of 40 games left on the schedule). Sleeper's `/schedule/nba/regular/<season>` statuses per week answer this in one call.
- Matchups' `points` for a finished lock-in week are not the banked total (roster 6 week 6 reads 178 against the official 165.5). Banked comes from the change in standings fpts (`lib/lockin/standings.js`), never from matchups.
- A recompute (`--verify`) that matches every frozen row is the cheapest proof a rewritten script is right: 84 of 84 current-season rows, and a 3-minute full public rebuild reproduced all 1,288 past rows.
- Validate legacy data before tightening a validator: the "true max >= starters max" row check failed on 27 frozen past rows (positions are today's), so it could only be a season-level check.
- Lists other branches also edit (PUBLIC_PAGES, FOCUS_OPEN): one added line each. Use `menu: false` to keep a registry entry (smoke and a11y coverage) out of the capped full menu.
- A wrapped pill row beats a scrolling one when the selected pill sits last: the newest season was off screen at 390px until the order flipped to newest first.

## 2026-12-06
- A fresh worktree has no node_modules: `pnpm install --offline --frozen-lockfile` takes 4 s, then `prisma generate` (with a placeholder DATABASE_URL) or 20 history/ledger unit tests fail on a missing `.prisma/client`. Not a code failure.
- The study cache lives only in the main checkout (`scripts/lockin/cache`, gitignored); point `LOCKIN_CACHE_DIR` at it and offline studies run in seconds (1,078 team-weeks in 7 s).
- Re-check every number in a DECISIONS entry against the script's output before committing: I wrote "two games change favourite" and "totals fall 20-35" from memory; the output said one game and 18.5-35.5.
- A board kept on the data branch beats the bundled one on an `asOf` tie, so a same-day rebuild is invisible until the next re-price. Check which board the page actually serves (curl for a data attribute) before screenshotting.
- The worktree guard refuses heredoc-plus-run shell lines; write temp scripts with Write, run, then rm, in separate calls. Another session's `pkill` can take the dev server down mid-task; ensure-server again.
- A per-side caption at 390px: count characters against the cell (about 30 at text-meta in a name cell beside two figure columns) and keep parts `whitespace-nowrap` so a number never orphans on its own line.
- A fresh worktree has no node_modules: `pnpm install --prefer-offline --frozen-lockfile` (plain --offline misses a tarball), then `pnpm exec prisma generate` or two vitest files fail on a missing .prisma client.
- Full-page screenshots of long pages come back downscaled when read; shoot 1000px clips at full width instead (a small playwright script in the scratchpad).
- Measure layout bugs, don't eyeball them: the opponent's empty tile was 8px high (a bare span beside 44px buttons) and the tab rail 421 of 358px wide; a probe printing bounding boxes found both in one call.
- `justify-content: space-between` on an overflowing flex rail falls back to flex-start, so "spread when it fits, scroll when it does not" needs no JS.
- The lockin "opponent sheet open" e2e test flakes on a cold dev server (it clicks before hydration); it flakes on the base commit too (2 of 4 with --repeat-each 4). Check the base before blaming the change.
- If an e2e run reports connection refused mid-run, a previous run's server was reused while it shut down: kill `next dev` and wait a second before the next run.
- The worktree guard refuses heredocs and long python one-liners in Bash; use Write/Edit for file changes.

## 2026-11-24
- Building against a contract another worker is writing: keep the stub test-only, write view helpers that tolerate several shapes (record string or object, noise or real), and dump the real desk JSON the moment the engine fixture lands. Five shape changes arrived mid-task; the helpers absorbed all of them with small edits.
- Compare the same action across two panels on live data before calling them consistent: the card's win chance (rest of week on the model's policy) and the what-if row (single action vs doing nothing) differed 45% vs 2% for one player. Fixture tests could not show it.
- Home height: every new panel needs a matching cut. Order by deadline (Tonight above the what-if), fold non-hazard live rows into the "All players" link, print points as one line when win chances lead. Still 2,276px live for roster 6 (was 1,859); 1,700 needs a product call on what leaves Home. The call came (To do and deadlines to the Team tab): 1,975px.
- A sheet test that presses Escape then navigates races the sheet's async history.back(); wait for `!history.state?.parquetSheet` before the next goto instead of retrying.
- Read every engine-written line on live data before shipping: a trigger "Lock if your opponent's lead falls below 70" exposed a units bug (banked totals, not projected margin) that the engine then fixed. Copy from the engine is data to check, not just to print.
- The worktree guard refuses shell lines that mention `.git` paths or chain git with other commands; poll a ref file with a node script instead.
- First-load JS without Next's size column: sum `/_next/static` script transfer bytes per route with CDP against `next start`, before and after. Build the baseline from `git archive origin/main` into the scratchpad with `pnpm install --offline`.
- Use one shared legend under both slot strips; a second legend costs 40px and says the same thing.

## 2026-11-17
- Check a live game night against the engine JSON row by row: it caught an Out bench player being started first and bench players listed as "starting then". Fixture tests alone did not.
- For a same-moment UI-vs-engine check, record the responses (capture.mjs) and replay them on a dev server (LOCKIN_REPLAY_DIR + ?at=); the live server's desk is cached and log rows live 15 min.
- A prod server started with NEXT_PUBLIC_* values that differ from the build gives React #418 hydration errors (inlined at build). Not a code bug; start servers with the build's env.
- Playwright's default timezone is UTC; set timezoneId for screenshots that show local times.
- React recoverable errors arrive as `pageerror`, not console: listen to both.
- The worktree guard refuses compound shell lines with git: one git command per call.

## 2026-10-01
- Never name an options key `valueOf`: `{}`.valueOf is Object.prototype.valueOf and silently wins. Use `valueFn`.
- Ranked "disagreement" lists need a relevance pool and a relative (log-ratio) sort, or the deep tail dominates.
- Only one `next dev` can run per directory; a second refuses. Reuse the running :3000 server (it serves the working tree) and curl with -b "parquet_roster=N".
- Turbopack refuses symlinked node_modules in hand-made worktrees; pnpm there tries to reinstall. Use ./node_modules/.bin/vitest and eslint directly, or work in the main checkout on owned files.
- Thresholds on the value scale must be valueAtRank(N) (D116), never literals.
- Fixture duplicate names exist (two "Darnell Nowak" on one roster) - match players by id, not name, in tests.
- Tests should select fixture rosters by the rule's inputs, not hard-coded ids, so a recalibration does not break them.
