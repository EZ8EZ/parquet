# Map

Start here. One page: which file answers a question, and which decision currently holds. `docs/DECISIONS.md` is far too
long to read; look one entry up with `grep -n "^## D272" docs/DECISIONS.md`, and search titles with `grep "^## D" docs/DECISIONS.md`.
Later entries win over earlier ones. `lib/map.test.js` fails if a path or a decision named here stops existing.

## If you are changing...

| Topic | Start in | Holds now |
|---|---|---|
| Which pages are public | `lib/publicPages.js` | D188, D240 |
| Password, team cookie, who may see what | `lib/auth/focus.js`, `proxy.js` (does not cover `/api`: each route checks itself) | D188 |
| The menu and old addresses | `lib/nav.js`, `lib/redirects.mjs` | D188, D204 |
| The lock or hold call | `lib/lockin/index.js`, `lib/lockin/model.js`, `lib/lockin/policy.js` | D234, D284; log every rule change in `lib/lockin/mechanics.js` (D243) |
| Lock it, or use the spot (bench players who tip first) | `lib/lockin/reuse.js`, `lib/lockin/reuseView.js`, `lib/lockin/reuseCheck.js`, `components/lockin/SpotPicker.jsx` | D283 |
| What a slot has banked, and whether it is locked | `lib/lockin/slotLock.js`, `lib/lockin/lockState.js`, `lib/lockin/steady.js` | D265, D277 |
| Win chance and what-if | `lib/lockin/winprob.js`, `lib/lockin/scenario.js` | D253, D260 |
| The matchup box | `lib/lockin/duel.js`, `components/lockin/` | D260 |
| A call card and the panel behind it | `lib/lockin/holdView.js`, `lib/lockin/gameRows.js` | D263, D267, D278-D281 |
| The Week and Season tabs | `lib/lockin/weekPlan.js`, `lib/lockin/seasonRun.js`, `lib/lockin/seasonBook.js` | D264, D271 |
| How soft an opponent is | `lib/lockin/matchups.js` | D268 |
| The Film Room | `lib/reportcard/` | D261 |
| What a trade does to a lineup | `lib/trade/shape.js` (runs on the phone), `scripts/trade/make-shape.mjs` (daily) | D269, D275 |
| Finding a deal | `lib/trade/find.js` | D272 |
| The offer log | `lib/trade/offers.js`, `app/api/offers/route.js` | D274 |
| What a player or pick is worth | `lib/valuation/`, `lib/picks.js` | D116, D117, D212, D250 |
| Who came out ahead in a trade | `lib/tradetracker/line.js`, `prices.js`; the phone side is `board.js` | D282, D183 |
| What this league pays | `lib/trade/leaguePrice.js` | D249, D252 |
| Title and playoff odds | `scripts/odds/make-board.mjs`, `lib/odds/board.js` | D145, D164 |
| The draft lottery | `lib/draft/lottery.js` | D208, D227 |
| Colours, type, spacing, charts | `docs/DESIGN.md`, `components/ui/` | D267 |
| Reading Sleeper | `lib/providers/sleeper/client.js`, `lib/lockin/source.js`, `docs/API_NOTES.md` | D276 |
| Server cost | `docs/HOSTING.md` | D254, D255, D256, D276 |

## Where data comes from

The app reads Sleeper live, and these files that GitHub jobs write to the `data` branch. A page shows a new file about
15 to 20 minutes after the job.

| File on `data` | Written by | When (UTC) | Read by |
|---|---|---|---|
| `snapshots/lineups`, `snapshots/rosters`, `snapshots/injury`, `snapshots/calls` | `.github/workflows/snapshot-lineups.yml` | every 10 minutes | `lib/lockin/source.js` |
| `numbers/latest.json`, `numbers/matchups.json`, `numbers/trade.json` | `.github/workflows/numbers.yml` | daily, 14:43 | `lib/numbers/load.js`, `lib/lockin/source.js`, `lib/trade/loadShape.js` |
| `trades/prices.json` | same job | a new week every 7 days | `lib/tradetracker/prices.js` |
| `odds/board.json` | `.github/workflows/reprice-odds.yml` | Monday, Tuesday | `lib/odds/board.js` |
| `maxpf/trueMaxPf.json` | `.github/workflows/maxpf.yml` | Monday to Wednesday | `lib/maxpf/load.js` |
| `history/` | `.github/workflows/history.yml` | Monday | `lib/archive/load.js` |
| `weekly/status.json` | `.github/workflows/weekly-watchdog.yml`, which re-runs whatever is late (D239) | hourly, Monday to Wednesday | `lib/weekly/load.js` |

The database (Neon, `prisma/schema.prisma`) holds only what people do: shared locks, usage, trade attempts, offers. The
app works without it. Tables are created on first use by the same statements as their migration.

## Things that look right and are wrong

- **Never take a finished week's banked scores from Sleeper's matchups endpoint.** It re-serves them changed. Official
  totals come from the standings (D159); starters are safe.
- **The engine must not change data it is handed.** Boards share one decoded copy (D276).
- **Heavy maths never runs in a request.** It goes in a GitHub job, or on the phone.
- **`next/link` and `next/image` are banned** for cost. Use `components/ui/Link.jsx` and plain `<img>`.
- **No verdicts on a manager's past choices** (D6), and no number without a reason on hand (D263).
- **`scripts/trade/past.json` is rebuilt by hand** once a season finishes: `scripts/trade/make-past.mjs`. So is `lib/tradetracker/pastPrices.json`:
  `scripts/trade/make-prices.mjs`. Both carry the season's league id; until the rebuild, the last saved week stands in.
- **`main` is public.** Scraped rankings, trade attempts and offers stay in the database.

## Other documents

`docs/ROADMAP.md` what is next. `docs/SHELVED.md` what was cut and why. `docs/agents/` findings and open questions from the
maths and basketball reviews. `docs/LOCKIN_VALUE_STUDY.md` and `docs/LOCKIN_CONTEXT_STUDY.md` the two long studies.
