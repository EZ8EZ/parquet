<p align="center">
  <img src="docs/assets/banner.svg" alt="Parquet: lock or hold, by the numbers" width="100%">
</p>

<p align="center">
  <a href="https://github.com/EZ8EZ/parquet/actions/workflows/ci.yml"><img src="https://github.com/EZ8EZ/parquet/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://parquet-ez.vercel.app"><img src="https://img.shields.io/badge/live-parquet--ez.vercel.app-8b7dff" alt="Live"></a>
  <img src="https://img.shields.io/badge/Next.js-16-0b0d10" alt="Next.js 16">
  <img src="https://img.shields.io/badge/tests-1,900%2B-15181d" alt="Tests">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-15181d" alt="MIT"></a>
</p>

**Lock or hold, by the numbers: a phone-first companion for one Sleeper lock-in dynasty basketball
league. Box scores, the official NBA injury report, and nothing it cannot prove.**

The league is NSL Fantasy Hoops, 14 dynasty teams on Sleeper playing in **lock-in mode**. Each week every starting slot banks one
game. After each game a manager either locks the score or lets it ride, hoping for a better one,
knowing an unlocked player who sits out his last game scores zero. Sleeper shows the matchup.
Parquet shows the decision: what holding is worth, who could still beat the score on the table, and
what each choice does to your chance of winning the week.

It is built for the people in one league, not the dynasty market. It names its sample size
everywhere, and it refuses to say what the data cannot support.

<table>
  <tr>
    <td width="25%"><img src="docs/assets/screen-lock.jpg" alt="The lock page: win chance, both lineups and tonight's deadlines"></td>
    <td width="25%"><img src="docs/assets/screen-call.jpg" alt="One lock-or-hold call: the model's call, who could beat the score, and what each branch needs"></td>
    <td width="25%"><img src="docs/assets/screen-odds.jpg" alt="The odds board at fair prices"></td>
    <td width="25%"><img src="docs/assets/screen-menu.jpg" alt="The menu, dropped from the team chip"></td>
  </tr>
  <tr>
    <td align="center"><sub>The week as a scoreboard</sub></td>
    <td align="center"><sub>One call, fully argued</sub></td>
    <td align="center"><sub>Odds at fair prices</sub></td>
    <td align="center"><sub>Everything else, one tap up</sub></td>
  </tr>
</table>

<sub>Screens from the built-in sample league (`LEAGUE_PROVIDER=fixture`): invented players, real engine.</sub>

---

## Three kinds of data

Every number in Parquet comes from one of three places. Each new source has to beat the current
model on held-out seasons before it changes anything.

| | What it is | What it feeds |
|---|---|---|
| **Sleeper's own** | Matchups, rosters and standings, the schedule, every player's game log, Sleeper's injury flags | Lineups, banked scores, schedules, form |
| **Derived** | What Sleeper's data implies but never shows: each player's next-game distribution and play chance, the value of holding with *k* games left, true max PF (the best lineup the whole roster could have banked) | The lock-or-hold call, win chance, lock history, the League tab |
| **Public NBA** | The official NBA injury report (every 5 PM ET report since 2022, 78,583 rows) and ESPN's estimated return dates | Who plays tonight; injured players in the odds |

The official injury report earned its place. It **halved the error** of the next-game play forecast on
seasons it never saw: Brier 0.116 → 0.058 on 2025-26 and 0.103 → 0.041 on 2026-27. Questionable players
played 57% of the time, Doubtful 2%, Out never (13,612 times). A roster projection added under 1%
to the odds at this point of the season, and ships because it won on held-out seasons. True max PF
added nothing to the forecast, so it only describes.

## The engine, in one breath

For each starter, `lib/lockin` models his next game from recent form and the spread of his last 30
games. His chance of playing comes from his history plus the official report's status for that game.
The value of holding with *k* games left follows by backward induction (lock iff the score on the table
≥ r<sub>k</sub>). Then 4,000 paired simulations of both lineups to Sunday give the win chance if you lock
and if you hold, and what each branch needs: *"They're projected at 198 · if lock, need 65 more from slots
projected for 60."*

The model's call rests on points; the win chance sits beside it as information. In a replay of
2022-2025 against what managers actually banked, the call gained **−0.8 points per team-week (95%
interval −2.8 to +1.3, n=948)**: no measurable gain, and Parquet says so on the page.

## When the data lies

Sleeper **re-serves finished lock-in weeks with recomputed banked scores.** The starting lineups and
the box scores stay put; the banked scores do not. Week 6 finished 165.5 to 213 in Sleeper's app. The
matchups endpoint now serves 176.5 to 194.5 for it. Only the season standings still agree with the app.

So Parquet keeps its own record:

- A GitHub Action loops all day, copying the week's matchups, the standings and the newest official
  injury report every 10 minutes to an orphan [`data`](https://github.com/EZ8EZ/parquet/tree/data) branch.
- A copy read *during* the week is the truth. A copy read after it never replaces it.
- **Official totals come from the standings.** Two standings copies bracket a span of weeks, and the
  change in season points is exactly what each team banked over it. Against the starters' best games
  (box scores), that makes points left on the table exact for every week, even weeks no copy survives.
- **Slot-level detail comes only from the live copies,** and only for slots whose games had all finished
  when the copy was taken. When a live copy disagrees with the official result, the page says so.
- Every model fitted on past weeks was re-checked, and those that touched a corrupted copy were refit
  on the verified seasons ([D152](docs/DECISIONS.md)).

## What a manager sees

- **Lock or Hold** (`/lockin`): the week as a scoreboard (both lineups, banked and projected, the win
  chance), a *what if* panel to lock or type scores on either side, then **Tonight** (what to start and
  lock before each tip), **Calls**, **Players**, **Win %**, **Week**, and **History** (last week call
  by call against the model's rule, plus your lock history).
- **The player sheet**: any slot, card or row opens one player's call, form and week, with previous
  and next.
- **EZ Bets** (`/odds`), the odds board: the 2026-27 champion, No. 1 seed and playoffs (Yes and No), the last
  manager to win a title and the first to two, counting past titles. Lines only where a book would post
  them. Fair prices with no house margin, re-priced every Monday, each shareable as text or a clean image.
- **Lock Lab** (`/numbers`, beta): the stats Sleeper can't show. Sleeper ranks by average; lock-in scores the one
  game you keep, so spread is worth points. A chart of every player's average against how far his lock value sits
  over or under what that average usually brings, a stat card behind every player (lock value, rank gap, lock
  premium, range, boom and bust, bank this week), leaders for each stat, and the full board in tiers one tap away.
  Rebuilt every morning.
- **The menu**, dropped from the chip at the top right (it names the page you are on): refresh, switch team, Lock or
  Hold, EZ Bets, Lock Lab and, with the password, **Beta**: a hub holding the report card, true max PF, the trade
  tracker and every older page (Team, Trade, League, search, the methodology). Older pages show a beaker and
  "Beta" in the chip. Among them:
  - **Recap** (`/recap`): each season told as a chapter in that season's team names, opening with a drawn scene of
    the final and the move it turned on, in that season's faces. Then the season's awards, standings and trades.
  - **The Trophy Room** (`/awards`): champions, a record book, season-by-season awards, then career superlatives.
    Lineup awards are judged against the true max.
  - **Trade pages** (`/trades/[id]`): points banked since the trade, and each pick's lottery odds when it moved.

Sharing mode (`PARQUET_FULL_ACCESS_PASSWORD`): without the password, only Lock or Hold, EZ Bets, Lock Lab and the Season recap open
(the list is `lib/publicPages.js`); every other page sends the visitor to the team picker, whose optional password
field, at the bottom, opens the rest once a team is tapped. `/unlock` redirects there. With the password, the menu's
"View as public" previews the public view without dropping it (D188).

## House rules

1. **No grades on a manager's past choices.** A forward-looking call is labelled as the model's.
2. **Never state what the data cannot support.** A failed read is a named gap, not a quiet week.
3. **Every number carries its n**, with method and caveats where it is a measurement.
4. **No AI, no subjective input.** Fits run offline in `scripts/`, land as constants in `lib/`, and
   nothing is fitted at request time.
5. **Orthogonal is data, diagonal is refusal.** The mark is the Boston Garden's basket-weave parquet,
   laid on a square grid. Nothing in the interface runs at 45° except the hatch that means "we will
   not say" ([D96](docs/DECISIONS.md)).

## Architecture

```mermaid
flowchart LR
  S[Sleeper API] --> C[lib/providers<br/>one cached client]
  NBA[Official NBA<br/>injury report] --> GA
  ESPN[ESPN return dates] --> OD
  GA[GitHub Action<br/>every 10 min] --> D[(data branch<br/>live copies, standings,<br/>injury report, odds)]
  C --> E[lib/lockin<br/>models · policy · simulation]
  D --> E
  E --> UI[Next.js app<br/>/lockin · /odds · ...]
  OD[scripts/odds<br/>20,000 seasons<br/>every Monday] --> D
  OD --> B[lib/odds/board.data.js<br/>fallback] --> UI
  F[scripts/ offline fits] --> K[constants in lib/] --> E
```

`app/` pages · `components/` UI · `lib/` logic as pure functions (`lib/lockin` the weekly engine,
`lib/injury` the public injury data, `lib/odds`, `lib/maxpf`, `lib/valuation`) · `scripts/` offline
fits, backtests, the snapshot job and the odds pricer. Next.js 16, React 19, Tailwind 4, Zod 4,
Vitest 4, Playwright; Prisma 7 only for the optional decision ledger.

## Run it

Node 22 and pnpm.

```bash
pnpm install --frozen-lockfile
pnpm db:generate                    # Prisma client; no database needed
pnpm dev                            # the real league, live from Sleeper
LEAGUE_PROVIDER=fixture pnpm dev    # offline: a synthetic league, the screenshots above
```

```bash
pnpm test && pnpm lint && pnpm build
pnpm e2e                            # Playwright, against the sample league
```

<details>
<summary><b>Environment variables</b> (all optional; <code>.env.example</code> documents each)</summary>

| Variable | Default | Effect |
|---|---|---|
| `LEAGUE_PROVIDER` | `sleeper` | `sleeper`, `fixture` or `csv` |
| `SLEEPER_LEAGUE_ID` | NSL Fantasy Hoops 2026 | League to read (`lib/providers/defaults.js`) |
| `SLEEPER_USERNAME` | `EZ8` | Whose team is "you" by default |
| `CSV_DIR` | unset | CSV export directory, with `LEAGUE_PROVIDER=csv` |
| `DATABASE_URL` | unset | Postgres, only for the decision ledger; unset, Prisma is never loaded on the read path |
| `AUTH_SECRET` | unset | Unset is single-user mode; set, ledger writes need a signed seat (`pnpm claim-links <origin>`) |
| `PARQUET_FULL_ACCESS_PASSWORD` | unset | Sharing mode: Lock or Hold, EZ Bets, Lock Lab, the Season recap and the team picker are open; everything else needs the password, entered on the team picker |
| `PARQUET_SNAPSHOT_BASE` | the `data` branch | Where the live copies are read from |
| `PARQUET_INJURY_REPORT_URL` | the `data` branch | Where the newest official injury report is read from |
| `PARQUET_ODDS_BOARD_URL` | the `data` branch | Where the weekly re-priced odds board is read from |
| `PARQUET_NUMBERS_URL` | the `data` branch | Where the daily Lock Lab data is read from |
| `NEXT_PUBLIC_USE_PLAYER_PHOTOS` | on | `false` turns Sleeper headshots off |
| `PARQUET_DEBUG_TIMINGS` | unset | `1` logs the two heaviest loaders' times |
| `LOCKIN_REPLAY_DIR` | unset | Development only: `?at=<id>` replays recorded Sleeper responses |

</details>

<details>
<summary><b>Operating it</b>: deploy, the data branch, re-pricing the odds</summary>

**Deploy.** The app runs on Vercel's free plan with little room to spare: see [docs/HOSTING.md](docs/HOSTING.md). Connect the repository to Vercel; no environment variables are required. To share the lock
page, set `PARQUET_FULL_ACCESS_PASSWORD` and turn off Vercel Deployment Protection; the password is entered on
the team picker. Sharing mode hides
pages; it does not secure data, and `/api/*` stays open.

**The data branch.** `.github/workflows/snapshot-lineups.yml` runs from `main` (start it by hand from
Actions → *Snapshot lineups* → *Run workflow*). It needs `contents: write`. Locally:
`SNAPSHOT_DIR=/tmp/lineups node scripts/snapshot-lineups.js`.

**Numbers.** `.github/workflows/numbers.yml` rebuilds the Lock Lab data every morning
(`scripts/numbers/make-numbers.mjs`, about 5 seconds) and keeps it on the `data` branch as `numbers/latest.json`,
dated copies in `numbers/history/`; the page shows the newer of that and the bundled copy, and a file that fails
`scripts/numbers/check-numbers.mjs` is never kept ([D166](docs/DECISIONS.md)). Run it by hand from Actions →
*Numbers* → *Run workflow*.

**Re-pricing the odds.** `.github/workflows/reprice-odds.yml` re-simulates every Monday (and Tuesday, in case
Sleeper settles the week late) and keeps the board on the `data` branch as `odds/board.json`, dated copies in
`odds/history/`. The page shows the newer of that and the bundled board, and a file that fails the check never
publishes ([D164](docs/DECISIONS.md)). Start it by hand from Actions → *Re-price odds* → *Run workflow*. Locally:

```bash
node --import ./scripts/odds/next-loader.mjs scripts/odds/make-board.mjs            # simulate and price
node --import ./scripts/odds/next-loader.mjs scripts/odds/make-board.mjs --reprice  # prices only
```

**Recording a lock seen in the Sleeper app** (its API does not expose lock state):
`node scripts/lockin/mark-locks.mjs --me <roster> <names>`, then commit `lib/lockin/knownLocks.data.js`.

</details>

## Docs

Every choice, and what was rejected, is numbered in [**docs/DECISIONS.md**](docs/DECISIONS.md)
(D1 to D164). Alongside it: [DESIGN.md](docs/DESIGN.md) (the design system, also live at `/design`),
[API_NOTES.md](docs/API_NOTES.md) (Sleeper as observed), [SHELVED.md](docs/SHELVED.md) (what was cut
and what would bring it back), [QUESTIONS.md](docs/QUESTIONS.md) (owner decisions) and
[TEAM.md](docs/TEAM.md).

## License

MIT. See [LICENSE](LICENSE).
