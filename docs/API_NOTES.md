# API_NOTES.md - Observed behavior of external APIs

All shapes below are **empirically observed**, not assumed. Probed 2026-07-28; the lock-in
endpoints (matchups, game log, schedule, state) were verified 2026-11-16.

## Sleeper API - `https://api.sleeper.app/v1`

Read-only, no auth, no key. Rate limit ~1000 req/min. **No write access exists** -
this app can advise but never execute a transaction. Every recommendation therefore
ends in a one-tap deep link into the league's own Sleeper screen (see
`lib/sleeperLinks.js`), and the user carries the thesis over themselves from there.

### Resolve user - `/user/EZ8`
```json
{ "user_id": "882695796544577536", "username": "ez8", "display_name": "EZ8",
  "avatar": "d22e52781a5d7a94bcbf2aa70e748382" }
```
Username is case-insensitive; `EZ8` resolves. `user_id` is the stable handle.

### Leagues - `/user/{user_id}/leagues/nba/{season}`
EZ8 has exactly **one NBA league per season**, name **"NSL Fantasy Hoops"**, a
14-team dynasty. Full `previous_league_id` chain assembled:

| Season | league_id | previous_league_id | status |
|--------|-----------|--------------------|--------|
| 2026 | 1347007735815766016 | 1240499656799039488 | pre_draft |
| 2025 | 1240499656799039488 | 1120065345508716544 | complete |
| 2024 | 1120065345508716544 | 939559419015180288 | complete |
| 2023 | 939559419015180288 | 882658029521240064 | complete |
| 2022 | 882658029521240064 | null (CHAIN START) | complete |

**Resolved `SLEEPER_LEAGUE_ID=1347007735815766016`** (current 2026 season). Ingest
walks `previous_league_id` back to null to assemble the full 5-season corpus.

### League detail - `/league/{league_id}`
Key fields: `name`, `sport` ("nba"), `season`, `status`, `total_rosters` (14),
`previous_league_id`, `roster_positions`, `scoring_settings`, `settings`.

`roster_positions` (2026): `PG, SG, SF, PF, C, UTIL, UTIL, + 9×BN`. No IR slot.
Dynasty markers present: `taxi_slots`, `taxi_years`, `pick_trading: 1`.

`scoring_settings` (2026) - **points league, category-weighted**, NOT H2H categories:
```json
{ "pts": 0.5, "reb": 1.0, "ast": 1.0, "stl": 2.0, "blk": 2.0, "to": -1.0,
  "tpm": 0.5, "dd": 1.0, "td": 2.0, "bonus_pt_40p": 2.0, "bonus_pt_50p": 2.0,
  "ff": -2.0, "tf": -2.0 }
```
Steals & blocks are weighted 4× points and 2× rebounds/assists - the valuation
model must read this from the league object, never hardcode. (See `lib/valuation`.)

### Rosters - `/league/{league_id}/rosters`
14 entries. Keys: `roster_id`, `owner_id`, `co_owners`, `players` (array of
player_id strings), `starters`, `reserve`, `taxi`, `keepers`, `player_map`,
`settings`, `metadata`. `settings` carries the standings:
`{ wins, losses, ties, fpts, fpts_decimal, fpts_against, ppts (potential pts),
   waiver_position, waiver_budget_used, total_moves }`.

### Users - `/league/{league_id}/users`
14 entries. Keys: `user_id`, `display_name`, `avatar`, `is_owner`, `is_bot`,
`metadata` (has `team_name` sometimes, `mention_pn`, `allow_pn`), `settings`.
Note: `metadata.avatar` (when present) is a FULL URL to a custom team logo, distinct
from the top-level `avatar` which is a user-avatar id. 7 of 14 managers set one.

### ⭐ The ownership signal - who held which roster, in which season

This is the basis of the principals / succession model (DECISIONS D22), and all of it
was verified against the live chain on 2026-07-29.

**`owner_id` on the rosters endpoint is per season, and it is the succession source.**
Each league in the chain has its own `/league/{league_id}/rosters`, and the `owner_id`
there is whoever held that roster **that season**. Walk the chain, read the owner off
each season, and a handover is exactly the season where the id changes. Nothing has to
be inferred.

Observed across the full 2022-2026 chain: **13 of 14 rosters carry one stable `owner_id`
in all five seasons.** Roster 11 changes exactly once:

| Roster | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|
| 11 | `882785740399087616` | same | same | `866379005824217088` | same |

Those are two different platform **user ids**, not a renamed display name:
`882785740399087616` resolves to `NSLKB` and `866379005824217088` to `kdewitt4`. So the
league has **15 principals over 14 rosters, one of them former**.

**`/league/{league_id}/users` is per season too, and it is the only place a departed
manager's name survives.** The 2024 users payload contains `NSLKB`; the 2025 and 2026
payloads do not. Both list exactly 14 users. Any display-name lookup for a historical
fact therefore has to fall back through the chain, most recent season first, or a
departed manager renders as a raw user id. `lib/principals.js` does this in `userOf()`.

**Roster ids are stable across this league's `previous_league_id` chain**, verified: the
same 14 ids appear in every season, and the one ownership change kept `roster_id: 11`.
That is what makes per-season joins comparable at all, and it is why crediting a **made
draft pick** to a person needs the ownership table rather than the roster id alone: a
pick record carries `roster_id` and no `owner_id`, so the only correct join is
`(season, rosterId) -> owner`. Keyed on roster id alone, every 2022-2024 pick made on
roster 11 would be credited to the manager who arrived in 2025.

**`ppts` / `ppts_decimal` presence follows season status.** `roster.settings.ppts`
(points a roster could have scored with an optimal lineup) is populated for all four
`complete` seasons and is absent or zero in the `pre_draft` 2026 season, alongside
`fpts`. So any rate built on it must skip a season where either side is missing rather
than divide by zero: live start rates (`fpts / ppts`) span **83.2% to 94.8%** across
managers on the four completed seasons. See `lib/metrics/skill.js`.

### Transactions - `/league/{league_id}/transactions/{week}`
**Full parity with NFL confirmed.** Keys: `type` ("trade" | "waiver" |
"free_agent"), `status` ("complete" | "failed"), `adds` (map `player_id`→`roster_id`
receiving), `drops` (map `player_id`→`roster_id` dropping), `draft_picks` (array),
`roster_ids` (involved), `consenter_ids` (roster_ids who agreed), `creator`
(user_id who initiated - **key for dossiers: who initiates vs responds**),
`created` (ms epoch), `status_updated` (ms epoch), `metadata`, `settings`
(waiver bid), `waiver_budget`, `leg` (week within season), `transaction_id`.

`draft_picks` entry shape:
```json
{ "round": 1, "season": "2026", "league_id": null,
  "roster_id": 10, "owner_id": 3, "previous_owner_id": 10 }
```
`roster_id` = the pick's original team; `owner_id` = who owns it after this txn;
`previous_owner_id` = who owned it before.

Transactions are **paged by week** (`leg`). NBA weeks run ~1-20+. Empty weeks
return `[]`. Ingest sweeps weeks 1..25 per season and stops safely on empties.
Observed volume 2025: wk1=84, wk2=31, wk5=17, wk10=2, wk15=21.

### ⚠️ `commissioner` transactions - a real-data trap (verified)
`type` is NOT limited to trade/waiver/free_agent. The live league also emits
**`commissioner`**, and it breaks two assumptions:

1. **Multi-team trades are shredded.** Sleeper's UI can't express a 3-team trade, so
   the commissioner executes it by hand and it lands as N separate `commissioner`
   rows, one per player, with nothing linking them. Verified example - NSL Fantasy
   Hoops, **2023-07-03**, four rows that are actually ONE three-team trade:
   | tx | player | from → to |
   |---|---|---|
   | 981392875004981248 | Devin Booker | NSLKB → EZ8 |
   | 981393045398618112 | Jordan Poole | EZ8 → NSLKB |
   | 981396413038772224 | Klay Thompson | NSLKB → aidsnuge |
   | 981392784131178496 | Deandre Ayton | aidsnuge → NSLKB |
   All four share `creator: 882656931146457088` (the commissioner) and week/`leg` 1.
   → Handled by `lib/derive/coalesce.js` (time-window + roster union-find → one trade).

2. **`draft_picks` is ALWAYS EMPTY on commissioner rows.** Confirmed: every
   commissioner transaction in 2023 has `draft_picks: []` and `waiver_budget: []`.
   Picks moved as part of a commissioner trade therefore have **no transaction record
   whatsoever** - the only evidence is the `traded_picks` snapshot, which carries **no
   timestamp**.

   **The pick component of a commissioner trade is UNRECOVERABLE, and we do not
   guess.** We tried inferring it ("both parties to this pick hop are also parties to
   this coalesced trade") and it failed badly on real data: for the 2023-07-03 deal it
   attached **six** pick hops spanning 2023-2025, because rosters 6/7/11 traded picks
   with each other repeatedly over three seasons and nothing distinguishes which deal
   moved which pick. Attributing invented contents to a real trade is worse than
   admitting the data is gone, so `attachInferredPicks()` was **deleted** in D19's
   second pass rather than left sitting uncalled, and nothing anywhere reconstructs a
   pick hop. There is no `inferred: true` flag and no "(inferred)" rendering; both went
   with it.

   **Exception: a deal the owners recorded (D202).** The 2023-07-03 deal's picks are
   now known from the owner of roster 6, not inferred: the 2023 first-rounders of
   rosters 6 and 7 were swapped. `lib/derive/manualTrades.data.js` holds that record and
   `applyManualTrades()` puts it in place of the coalesced rows. Only owner-confirmed
   entries go there.

   **What the app does instead is mark the deal, not guess its contents.** A
   commissioner-executed transaction is detectable with no inference at all - its id
   carries the `coalesced-` prefix minted by `coalesceCommissionerTrades` - so
   `isCommissionerExecuted()` (`lib/tradegraph/index.js`) is the one reader of that
   fact, and every surface showing such a deal says the same sentence about it: the
   `/deals` index tags it `no pick record`, and the receipt and the provenance rail
   both open with "Pick record missing." The gap is stated wherever it is visible, and
   never filled.

   Worth knowing, for anyone tempted to reconstruct this later: a pick hop keyed only
   by `(season, round, originalRoster)` is ambiguous, because a pick can change hands
   several times. Match on the full hop
   `(season, round, originalRoster, previousOwnerId, ownerId)` or a later recorded
   trade will mask an earlier unrecorded one. A `unrecordedPickMoves()` helper keyed on
   the short form did live in `lib/picks.js`; it was deleted along with the claim that
   it was "surfaced separately", because in three rounds it never acquired a caller.

**Corollary - trust the recorded trade, not the memory.** Picks a manager remembers
receiving in a commissioner deal often actually moved in a *separate, properly
recorded* trade. Verified: the NSLKB 2025 + 2026 firsts that EZ8 associates with the
July 2023 three-teamer were in fact recorded in tx `1049520302340022272` on
**2024-01-07**, an 8-player / 7-pick two-team trade with NSLKB.

Consequence for analytics: without the coalescing fix, commissioner-era trades are
invisible to strategy/dossier/ledger entirely.

### Traded picks - `/league/{league_id}/traded_picks`
90 entries for 2025. Shape:
```json
{ "round": 1, "season": "2025", "roster_id": 1, "owner_id": 8, "previous_owner_id": 3 }
```
Snapshot of current pick ownership (vs `draft_picks` which is per-transaction).

### Players - `/players/nba`
**2.3 MB, 2105 players.** Cache aggressively; never call from a render path.
586 have a current `team`; 2053 have `age`. Rich per-player fields:
`player_id, full_name, first_name, last_name, team, position, fantasy_positions[],
age, years_exp, birth_date, height, weight, college, number, status, injury_status,
injury_body_part, depth_chart_position, depth_chart_order, search_rank`, plus
external IDs for other platforms are present but unused by this app (espn_id notably
for optional headshot CDN behind a flag).

`search_rank` is Sleeper's **REDRAFT** ordinal - it tracks `adp_std` on the projections
endpoint almost exactly (below). It was the model's price anchor until D116; it is now
the fallback when the dynasty market is unavailable, and the D74 star-tier selector.

#### The depth chart fields, measured (2026-08-19)

`depth_chart_position` + `depth_chart_order` are a real, live depth chart, and this app
now reads both (`lib/depth`, surfaced at `/depth/[team]`). Counted over the whole
payload on that date:

| Fact | Count |
|---|---|
| players with a `team` | 593 of 2,108 |
| of those, carrying BOTH depth fields | 474 |
| carrying NEITHER | 119 |
| carrying exactly ONE of the two | **0** |
| distinct `depth_chart_position` values | exactly `PG SG SF PF C` |
| teams covered | all 30 (12-19 charted players each) |
| `news_updated` present | 559 of 593 (freshest hours old, median ~6 weeks, oldest 2023) |

**`depth_chart_order` IS NOT A RANK, and this is the load-bearing caveat.** Across the
149 (team, position) groups the payload contains:

- **117 are non-contiguous.** LAL's centres are `1, 2, 5`. GSW's power forwards are
  `1, 5, 6, 7, 8`. DAL's point guards are `1, 3`.
- **44 contain a duplicate order.** LAC lists two small forwards at `1`; BOS lists two
  power forwards at `1`; MEM's centres come back `1, 2, 2, 5, 5`; CHA lists three power
  forwards all at `2`, the widest tie in the payload.
- **18 have no order 1 at all.** MEM's power forwards come back `2, 2, 3`.
- Group sizes run 1 to 6, and one team is missing a position entirely.
- **Distinct stated orders per group run 1 to 5**, against group sizes of 1 to 6: the
  gap between those two is exactly the tie case, and it is 44 groups wide.

Re-measured 2026-08-20; the first two counts were 116 and 43 on 2026-08-19. They drift by
a group or two as the provider edits, which is itself the argument against a surface built
against one night's shape. The third has not moved.

So sort by it; never index by it, and never render an ordinal ("3rd string") computed
from it. `lib/depth` publishes ahead / level / behind counts instead, which is what a
sort can actually support - and `DepthGroup.layers` groups the entries by DISTINCT stated
order so that a surface cannot draw one row per player and thereby imply a rank. A
`contiguous` boolean used to be computed here too; it was read by no rendering code and
was removed (SHELVED.md S9), because this table is where that measurement belongs.

**`depth_chart_position` is not `position`.** 120 of the 474 charted players - a
quarter - are charted somewhere other than where they are listed (Bronny James listed
`SG`, charted `PG`; Anthony Davis listed `C`, charted `PF`; Jrue Holiday listed `PG`,
charted `SG`). For a depth chart the chart's own position is the answer.

**`news_updated` is the age of the RECORD, not of the chart.** It moves when anything
about the player's news moves, so it supports "this record was touched then" and
nothing stronger. It is still the only freshness signal the payload carries.

### Matchups - `/league/{league_id}/matchups/{week}`
Shape `{ roster_id, matchup_id, points, players, starters, starters_points,
players_points }`, ~8 KB for all 14 rosters, CDN cache 60 s. Semantics in lock-in mode
(`game_mode: 1`), verified 2026-11-16 by the lock-in study against 364 matchups / 2,538
filled slots (2025 weeks 1-23, 2026 weeks 1-3) and one live week-4 snapshot:

- `points` = sum of `starters_points` (364 of 364). Each slot banks one game; no player
  fills two slots (0 duplicates in 2,538).
- `starters_points` is live: it tracks the in-game score. An unlocked starter's score
  **resets at his next tip** and is 0 if he does not play that game (10 cases in the live
  snapshot). A starter never locked banks his last team game of the week (120 slots
  banked exactly 0 after the player had played earlier that week; each had a DNP last game).
- `players_points` for a starter equals `starters_points` (2,538 of 2,538). For a bench
  player it is usually his latest game (77%), but 267 of 3,082 (8.7%) equal an earlier game
  for no known reason. Treat bench `players_points` as unreliable.
- `starters` is only the final lineup. Mid-week lineup moves leave no trace, which is why
  `scripts/snapshot-lineups.js` copies this endpoint hourly to the `data` branch (D129).
- **Lock state is not exposed** anywhere. It can be inferred with certainty only when
  `starters_points` differs from the latest completed game and matches an earlier one
  (`lib/lockin/lockState.js`). In the week-4 snapshot: 34 certainly locked, 50 ambiguous
  until the next tip, 10 reset, 4 mid-game (n=98 starters).
  Re-checked 2026-11-25: still no lock field. Locks seen in the Sleeper app can be recorded by
  hand (`scripts/lockin/mark-locks.mjs`, D139).
- Weeks run Monday to Sunday by the schedule's `week` (0 of 2,298 banked games outside
  their week). League playoffs are weeks 21-23.

Read by `lib/lockin/load.js` and the regret ledger (`lib/lab/regret/source.js`).

### Per-player game log - `https://api.sleeper.app/stats/nba/player/{id}?season_type=regular&season={s}&grouping=week`
No `/v1`. Undocumented. One row per **team game**, including rows for games the player
did not play (`sp` = 0, empty stats) and rows for **games not yet played** (created ahead,
with `updated_at` at the scheduled tip). "Played" means `sp` > 0 on a game the schedule
marks `complete` (`lib/lockin/normalize.js`). Rows update live during a game; the last
update lands a median 3.4 h after tip, but p90 is 31.5 h and the max 158 h (n=192
completed 2026 games), so stat corrections can move a banked score a day later. About
77 KB for a full season, 13.5 KB for 2026 to date. Populated from 2015 on (2012 was
empty for the two veterans probed). CDN `s-maxage=60`.

### Schedule - `https://api.sleeper.app/schedule/nba/regular/{season}`
No `/v1`. Undocumented. The whole season: `game_id`, `week`, `date`, `status`
(`pre_game`, `in_game`, `complete`, `postponed`, `canceled`), per-side `team`, `points`,
quarter and overtime `scoring`, starting fives (`starters`). **No tip times**: a tip can be
recovered only afterwards, from a game-log row's `updated_at`. About 1.05 MB for a full
season. CDN `s-maxage=600`. Read by `lib/lockin/load.js`.

### State - `/state/nba`
Gives the current `season` and `week`; `lib/lockin` and `scripts/snapshot-lineups.js`
read the week from it. When it flips on Monday was not measured.

### Drafts

Probed empirically 2026-07-29 against all five leagues in the chain. **NBA drafts
return full, usable pick data** - no NFL-only gaps. Every endpoint below returned
`HTTP 200` for every real id in the chain.

#### `/league/{league_id}/drafts` → `200`, array

One draft per league season (14-team `NSL Fantasy Hoops`). Verified ids:

| Season | league_id | draft_id | `status` | `type` | `rounds` | picks |
|---|---|---|---|---|---|---|
| 2026 | 1347007735815766016 | 1347007735828324352 | `pre_draft` | `linear` | 3 | **0** |
| 2025 | 1240499656799039488 | 1240499656807424000 | `complete` | `linear` | 3 | 42 |
| 2024 | 1120065345508716544 | 1120065345508716545 | `complete` | `linear` | 3 | 42 |
| 2023 | 939559419015180288 | 939559419015180289 | `complete` | `linear` | 3 | 42 |
| 2022 | 882658029521240064 | 882658030053965824 | `complete` | **`snake`** | **17** | **238** |

Observed keys: `draft_id, league_id, season, season_type, sport ("nba"), status,
type, created, start_time, last_picked, last_message_id, last_message_time,
creators[], metadata{name,description,scoring_type}, settings{rounds, teams,
pick_timer, reversal_round, player_type, slots_*, ...}, draft_order`.

⚠️ **`slot_to_roster_id` is NOT on the list endpoint.** The `/drafts` array items
carry `draft_order` but omit `slot_to_roster_id`. It only appears on
`/draft/{draft_id}`. Since `slot_to_roster_id` is the *entire* basis of pick
lineage, drafts must be re-fetched individually - the list alone is not enough.

#### `/draft/{draft_id}` → `200`, object

Same shape as the list item **plus** `slot_to_roster_id`:
```json
"slot_to_roster_id": { "1": 11, "2": 2, "3": 7, ... }   // draft slot -> roster_id
"draft_order":       { "882695796544577536": 6, ... }    // user_id -> draft slot
```
Verified the two agree via `/league/{id}/rosters` (`owner_id` of
`slot_to_roster_id[slot]` === the `draft_order` user at that slot) - 14/14 for 2025.

Bad id → `HTTP 404`, body `null`.

#### `/draft/{draft_id}/picks` → `200`, array

All fields the feature needs are present for NBA. Observed keys (identical for all
five seasons): `draft_id, pick_no, round, draft_slot, roster_id, picked_by,
player_id, is_keeper, reactions, metadata`.

```json
{ "draft_id":"1240499656807424000", "draft_slot":1, "pick_no":1, "round":1,
  "roster_id":6, "picked_by":"882695796544577536", "player_id":"4760",
  "is_keeper":null, "reactions":null,
  "metadata":{ "first_name":"Cooper","last_name":"Flagg","player_id":"4760",
               "position":"SF","team":"DAL","status":"ACT","number":"32",
               "sport":"nba","injury_status":"","years_exp":"0",
               "news_updated":"1753899621158" } }
```

Data-quality checks across 2022-2025 (364 picks): **0** missing `player_id`, **0**
null `picked_by`, `is_keeper` is `null` on every single pick.
`picked_by` === the `owner_id` of `roster_id` in 364/364 cases.
`metadata` numeric-ish fields are **strings** (`number`, `years_exp`,
`news_updated`), so schemas must coerce, not assume numbers.
`metadata.team_abbr` / `metadata.team_changed_at` appear in 2024 + 2025 but are
**absent** in 2022 + 2023 → must be optional.

A `pre_draft` draft returns `[]` with `HTTP 200` (2026), **not** a 404. Bad
draft_id → `HTTP 404`, body `null`. A bad league_id on `/drafts` returns `[]` with
`HTTP 200` (so "no drafts" and "no such league" are indistinguishable).

#### ⭐ The lineage key - verified, not assumed

Two different roster ids live on each pick and the distinction is the whole feature:

- `slot_to_roster_id[draft_slot]` = the roster that **originally owned** that slot.
- `pick.roster_id` = the roster that **actually made** the pick, after trades.

Verified against `/draft/{draft_id}/traded_picks` for 2025:
`traded_picks[(season, round, originalRoster)].owner_id ?? originalRoster`
predicted `pick.roster_id` for **42/42 picks, 0 mismatches**. So a traded pick is
resolved to its player by: original roster → slot (reverse `slot_to_roster_id`) →
the pick at that `(round, slot)`.

`/draft/{draft_id}/traded_picks` also exists (`200`) with the same shape as the
league endpoint plus a numeric `draft_id`. Not needed by us - the chain-wide
`h.tradedPicksHistory` already carries this.

#### ⚠️ Do NOT compute `pick_no` from round + slot

`pick_no === (round - 1) * teams + draft_slot` holds for the `linear` rookie drafts
(2023-2026) but is **FALSE for the 2022 `snake` startup draft** - verified: round 2
runs slot 14 → 1 (`pick_no` 15 = slot 14, 16 = slot 13, …). Always order the board
by the API's own `pick_no` and never reconstruct it.

#### Caveats worth remembering

- Roster ids are stable across the chain here, but `slot_to_roster_id` is scoped to
  its own season's league. The roster 11 owner swap between **2024 and 2025**
  (`882785740399087616` → `866379005824217088`) changed the *user* on a roster, not
  the `roster_id`, so per-season slot maps stay comparable. Full detail in the
  ownership-signal section above; the swap is why made picks must be credited through
  `(season, rosterId) -> owner`.
- 2022 is a 17-round startup snake draft, not a rookie draft - it has no traded
  picks to trace, but it is still a legitimate, browsable board.
- `metadata` is denormalized onto each pick, which makes the board renderable even
  if a player later drops out of `/players/nba`. Prefer `h.players` for display and
  fall back to `metadata`.

### Projections - `/projections/nba/regular/{season}` (the dynasty market, D116)
`200`, **object keyed by `player_id`**, ~2,100 keys, **~190 KB** for 2026 (170-255 KB for
2021-2025). Unauthenticated, one request. Read by `SleeperProvider.getMarket(season)`
(memoized 1h) and parsed by `RawProjectionMap` / `toMarketEntry` in
`lib/providers/sleeper/schemas.js`. Every value is a flat map of numbers; ~270 keys map
to `{}` (a player with no market and no line) and must not fail the parse.

Two families of key, meaning different things:

- **`adp_dynasty`** - average draft position in Sleeper's dynasty drafts. **The only
  place Sleeper publishes its dynasty market.** 836 players carry a real value on the
  2026 snapshot (1.3, 2.7, 3.5 ...: a two-decimal mean, so ties happen).
- **`adp_std`** - redraft ADP. 935 real values on 2026. Tracks `search_rank` on
  `/players/nba` so closely it is the same signal (Boozer `search_rank` 25 vs `adp_std`
  25.1; Dybantsa 53 vs 53.6) - which is the finding behind D116.
- **`999` is the "no ADP" sentinel on both**, never a position (990 rows carry
  `adp_dynasty: 999` on 2026). `toMarketEntry` maps anything `<= 0` or `>= 999` to `null`.
- **The per-game projected line** - `pts reb ast stl blk to tpm dd td`, `sp` (SECONDS
  played; `/60` for minutes), `fgm/fga/ftm/fta/tpa`, plus composite keys (`pts_reb_ast`,
  `pts_std`, ...) - on ~530 players for 2026. **`gp` is `1.0` on every row that has it**:
  the line is PER GAME, not a season total, and there is no projected games-played
  anywhere in the payload, so a season total (`fppg * gp`) is not constructible.
  `toMarketEntry` only builds a projection when `sp > 0` and `pts` is present.

**One snapshot per season, 2021-2026, and the ADPs are point-in-time.** Victor
Wembanyama is `adp_dynasty` 7.8 in the 2023 snapshot and 1.9 in 2024; Scoot Henderson
35 then 103. Dynasty-ADP coverage grows by season (2021: 345 real values; 2024: 540;
2026: 836). A re-fetch on 2026-10-01 found **0 changed rows** in the 2021, 2024 and 2026
snapshots, so past seasons are frozen (the CURRENT season's ADPs move daily until tip-off).

**⚠️ The STAT LINES in past snapshots are hindsight, not projections.** In 2021-2025 the
per-game line matches the realized season at rho 0.99 (median abs difference 0.06; `pts`
within 0.06 of the actual per-game figure on ~86% of rows). Sleeper overwrote them with
actuals. Only the 2026 line is a genuine projection (rho 0.93 against 2025 actuals). Any
backtest must use the ADPs from a past snapshot and never its stat line.

Coverage vs the rostered universe (2026): every top-200 `search_rank` player has a
dynasty ADP; every top-300 player without one is a teamless free agent.

### Season stats - `/stats/nba/regular/{season}`
`200`, **object keyed by `player_id`**, ~1,850 keys, 140-320 KB per season (2013-2025
checked). SEASON TOTALS, not per game: `gp`, `gs`, `sp` (seconds), `pts reb ast stl blk
to tpm dd td tf ff`, shooting splits, plus rank/defense composites (`rank_std`,
`pos_rank_std`, `pts_allowed`, ...). Read by `scripts/derive-age-curve.js` and the D116
calibration studies (`scripts/calibration/`); nothing in the request path reads it.

- **30 `TEAM_XXX` pseudo-ids** (`TEAM_BOS`, ...) carry team lines with `gp` populated.
  Filter to numeric ids before treating a key as a player.
- **`bonus_pt_40p` / `bonus_pt_50p` are not counts of 40/50-point games** - they appear
  as a ~0/1 flag on hundreds of rows per season, including low-scoring ones. Exclude them
  from any fantasy-point computation built off this blob.
- **The season in progress is empty before it starts**: `stats2026` (preseason,
  2026-10-01) was ~1,800 keys mapping to `{}`. It fills with season-to-date totals once
  games are played (read in the 2026-11-16 red-team audit). Sleeper season `Y` = NBA season `Y-(Y+1)`, so `stats2025` is 2025-26.
- `/stats/nba/regular/{season}/{week}` is a TRAP - it returns only the last game of the
  week for ~557 players (see `lib/lab/regret/source.js`). Per-game box scores live at
  `https://api.sleeper.app/stats/nba/player/{id}?season_type=regular&season={s}&grouping=week`
  (no `/v1`).

## Stats provider decision
*Superseded in part (D116).* The original call was that Sleeper's stats/projections
endpoints were unreliable and **not used** for valuation, with v1 running on
`search_rank` + age/role behind a `StatsProvider` interface. That still holds for the
stat LINES (see the hindsight warning above). It no longer holds for the market: since
D116 the price anchor is read from `adp_dynasty` / `adp_std` on the projections
endpoint, falling back to `search_rank` exactly when that endpoint is unavailable.
