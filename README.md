# Parquet

Parquet is a phone-first companion for one real league: NSL Fantasy Hoops, a 14-team
dynasty basketball league on Sleeper that plays in lock-in mode. It is built for the
managers in that league, not for the dynasty market in general. A first visit asks whose
team you are (`/teams`), then remembers it. Sleeper already does the matchup,
the lineup screen and the news. Parquet adds numbers Sleeper does not show, computed from
this league's own data.

## Direction

By owner decision on 2026-11-16, the spine of the app is **this week's decisions in
lock-in mode**: bank a score now or hold the slot for a later game. The decision ledger,
the revealed-vs-stated strategy read and the trade and valuation surfaces stay, but are
no longer the centre.

## What a manager sees

Four tabs at the bottom (This Week, Team, Trade, League) and a Menu, over a status bar
that reads like "Wk 5 · 3/7 scored · 2 to decide", or "first game tonight" before the
week's first game. One dark design system throughout (`DESIGN.md`, `/design`).

- **Home (This Week)**: the seven slots with each one's banked score and lock state
  (locked, unknown until his next game, reset to 0, final score stands, empty), then the
  most urgent decision as a card: the score on the table and the expected value if held
  side by side, the chance a later game beats it if he plays, and the model's lean with
  its confidence. Below it, other live decisions, who plays first, injured starters,
  league deadlines and up to three to-dos.
- **Lock or hold** (`/lockin`): the win chance against this week's opponent (both
  lineups, banked and projected), a **What if** panel (mark any slot, yours or theirs,
  locked or open, or type a hypothetical score), then six tabs: **Tonight** (what to
  start and what to lock before each tip), **Calls** (every open lock-or-hold call, with
  win chance if locked vs held and who on the bench could still beat the score),
  **Players** (form and past games against the opponents left), **Win %**, **Week**
  (who plays which night) and **History** (past lock calls against the model's).
- **The player sheet**: tap a slot, card or row to open one player's numbers in three
  tabs: **Call**, **Form** (last 15 games, next-game outcomes, minutes) and **Week** (his
  nights, plus past games against each opponent left, marked as history), with previous
  and next to compare players without closing it. "The lean's record" and "How these
  numbers are made" (the formulas, one screen) sit one tap away.
- **Refresh**: one tap re-reads only what can have changed (this week's matchups, the
  NBA state, the schedule, and the game logs of players whose games have tipped), at
  most once per team per 20 seconds. While one of your games is in progress and the tab
  is visible, the board refreshes itself every 2 minutes.

An earlier owner decision still holds (2026-08-19, D91): no AI and no subjective
component. Every number is a statistical call from the league's own data.

## The lock-in numbers

Each of the 7 starting slots banks one game per week. A manager may lock a starter's
score after a game and before his next tip. A starter never locked scores his last game
of the week, which is 0 if he does not play. For each starter `lib/lockin` computes:

- **Expected if held**: what holding is worth on average, given the games he has left. It
  comes from a model of his next game (recent form, and the spread of his last 30 games).
- **Chance a later game beats it**: the probability that a later game this week is played
  and scores more than the score he could lock now.
- **Win chance**: a 4,000-draw simulation of both lineups to Sunday. Each open slot
  keeps a score only if it beats what the slot is worth after it (which can be a bench
  player); the opponent's unknown scores follow the same rule, with no lock share
  (counting this league's 0.319, n=14,959, made his total less accurate on 2022-2025).
  Brier 0.148 on 5,125 past decision points.
- **Who could beat it**: for a score you might let go, each player who could still fill
  the slot, his chance of beating it at least once, and the chance any of them does.
- **The lean**: lock, hold or none, labelled as the model's. It weighs the whole lineup
  (open slots, who still plays tonight and later), not one player alone. Its record in a
  backtest against what managers actually banked: **−0.8 points per team-week, 95%
  interval −2.8 to +1.3, n=948 active team-weeks** (2022-2025 weeks 1-23; 2026's cached
  weeks are left out because Sleeper re-serves them with recomputed scores, D152): no
  measurable gain. It was published as +0.7 (n=271) with 2026 weeks 1-3 in the sample, and
  before that as +9.4 from a 2025 copy Sleeper no longer serves and a replay that knew later
  availability (D142).

What they are not:

- Not a reading of lock state, which Sleeper's API does not expose. A lock is certain only
  when the banked score differs from his latest completed game and matches an earlier
  one. Locks seen in the Sleeper app can be recorded by hand:
  `node scripts/lockin/mark-locks.mjs --me <roster> <names>` (`--mine`, `--list`,
  `--unmark`), then commit `lib/lockin/knownLocks.data.js` (D139).
- Not free of assumptions. The backtest's replay knows only what a manager knew each
  night; told in advance who would sit out a later game it gained +1.9 (-1.5 to +6.0).
  Sleeper does not record mid-week lineup moves, so what managers banked is read from
  their final lineups.
- Not exact at the top: the chance a later game beats it overstates by up to 13 points
  in the 0.6-0.8 band (n=731 of 4,109 games).
- Opponent history (noise: partial rho 0.026, n=18,812 games) and per-player teammate
  effects (+1.7 points on average when a teammate is out, n=6,432 games, but split-half
  r 0.15 per player) are left out.

Constants and sources: `MODEL_INFO` and `LEAN_RECORD` in `lib/lockin/index.js`.
`/methodology` explains them for a manager.

## House rules

1. **No grades or verdicts on a manager's past choices.** A forward-looking lean is
   allowed and is labelled as the model's (D6, refined by D120). Known tension:
   `/drafts/grades` and some awards still score past choices.
2. **Never state what the data cannot support** (D19). A failed Sleeper request shows as a
   named gap in a banner, not as a quiet week.
3. **Every number carries its n**, plus method and caveats where it is a measurement.
4. Plain JavaScript. Fits run offline in `scripts/` and are committed as constants in
   `lib/`; nothing is fitted at request time.

## Run it

Needs Node 22 (what CI uses) and pnpm.

```bash
pnpm install --frozen-lockfile
pnpm db:generate     # Prisma client; no database needed
pnpm dev             # http://localhost:3000, the real league, live from Sleeper
LEAGUE_PROVIDER=fixture pnpm dev   # offline, a synthetic five-season league
```

Checks (CI runs lint and test; run the build and the smoke test too):

```bash
pnpm test && pnpm lint && pnpm build
pnpm exec playwright test e2e/smoke.spec.js
```

Playwright starts its own dev server on port 3199 with the fixture league; set `E2E_PORT`
if that port is taken. `pnpm e2e` runs every spec. Environment variables, all optional
(`.env.example` documents each):

| Variable | Default | Effect |
|---|---|---|
| `LEAGUE_PROVIDER` | `sleeper` | `sleeper`, `fixture` or `csv` |
| `SLEEPER_LEAGUE_ID` | NSL Fantasy Hoops 2026 | League to read (`lib/providers/defaults.js`) |
| `SLEEPER_USERNAME` | `EZ8` | Whose team is "you" by default |
| `CSV_DIR` | unset | CSV export directory, with `LEAGUE_PROVIDER=csv` |
| `DATABASE_URL` | unset | Postgres, used only by the decision ledger. Unset, Prisma is not loaded on the read path and a note is kept for the session only. `pnpm db:push` applies the schema |
| `AUTH_SECRET` | unset | Unset is single-user mode. Set, ledger writes need a signed seat; `pnpm claim-links <origin>` prints one link per manager |
| `NEXT_PUBLIC_USE_PLAYER_PHOTOS` | on | `false` turns Sleeper headshots off. A fork's Vercel deploy defaults to off (`lib/photos.js`) |
| `PARQUET_DEBUG_TIMINGS` | unset | `1` logs load times of the two heaviest loaders |
| `PARQUET_FULL_ACCESS_PASSWORD` | unset | Focus mode for sharing: without the password a visitor sees the team picker and the lock-or-hold page only, everything else asks for it (D138). Unset, everything is open |
| `LOCKIN_REPLAY_DIR` | unset | Development only: `?at=<id>` replays a recorded set of Sleeper responses from this directory. Ignored in production builds |

## Deploy (Vercel)

Connect the repository to Vercel; no environment variables are needed. Vercel builds a
preview for each pushed branch and production from the default branch (its standard
behaviour for a Git-connected project). `pnpm build` runs `prisma generate` first.

To share the lock-or-hold helper with people outside the project: set
`PARQUET_FULL_ACCESS_PASSWORD` (a new value applies from the next deploy, and changing it
signs everyone out) and turn off Vercel Deployment Protection, which otherwise asks every
visitor for a Vercel login. Focus mode hides pages; it does not secure data, and `/api/*`
stays open.

All Sleeper reads go through one client (`lib/providers/sleeper/client.js`): 5 s timeout
per attempt, and one table of cache lifetimes, from forever for completed seasons to
5 minutes for current rosters and matchups, kept in Next's data cache so it survives cold
starts. A first load with an empty cache made 155 Sleeper requests in about 3 s (one local
run, 2026-11-16).

### Lineup snapshots and the `data` branch

Sleeper keeps neither lock state nor mid-week lineup changes. To measure them later,
`.github/workflows/snapshot-lineups.yml` runs `scripts/snapshot-lineups.js` every 10
minutes (it started hourly; GitHub dropped most hourly runs). It copies the week's matchups to
`snapshots/lineups/{season}/week-{NN}/{timestamp}.json` on an orphan `data` branch and
commits only when the payload changed. The `data` branch carries a `vercel.json` that
disables deployments, its commits say `[skip ci]`, and CI runs only on pull requests and
pushes to `main`. Nothing in the app reads these files yet.

An operator must:

1. Merge the workflow to the default branch; GitHub runs scheduled workflows only from
   there. The first run creates `data`. To start at once, run it by hand (Actions,
   "Snapshot lineups", Run workflow).
2. Let Actions push: the job asks for `contents: write`. If the push is refused, check
   Settings, Actions, General, Workflow permissions.

To try it locally without writing into the repository:
`SNAPSHOT_DIR=/tmp/lineups node scripts/snapshot-lineups.js`.

## Odds board

`/odds` posts sportsbook-style lines on this season's champion and on the last manager to win a
title (D145). Lines are computed offline and only change when re-priced:

```bash
node --import ./scripts/odds/next-loader.mjs scripts/odds/make-board.mjs
```

That reads Sleeper and the app's dynasty values, simulates 20,000 seasons, and rewrites
`lib/odds/board.data.js`; commit it to publish. Each market shares as text or as an image.

## Where things live

`app/` pages, `components/` UI, `lib/` logic as pure functions: `lib/providers/`
(Sleeper, CSV or fixture data into one model), `lib/lockin/` (the weekly engine),
`lib/valuation/` (asset values; every weight in `config.js`), `lib/gameplan/` and
`lib/trade*/` (plan and trade tools). `scripts/` holds offline fits, ingest, seed, the
snapshot job and the lock-in study (`scripts/lockin/`, with its own README). Stack: Next.js 16, React 19, Tailwind 4, Zod 4, Prisma 7 (Postgres,
optional), Vitest 4, Playwright.

## Docs

[DECISIONS.md](DECISIONS.md) (choices and what was rejected; index at the top),
[API_NOTES.md](API_NOTES.md) (Sleeper as observed), [SHELVED.md](SHELVED.md) (what was
removed and what would bring it back), [QUESTIONS.md](QUESTIONS.md) (owner decisions),
[DESIGN.md](DESIGN.md), [TEAM.md](TEAM.md).

## License

MIT. See [LICENSE](LICENSE).
