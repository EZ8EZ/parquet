# Lock-in value study (D180)

**Question.** Does a lock-in value signal predict a player's future lock-in banked points
better than the market rank alone? The signal is his expected banked points per week under
this league's lock-in rules, computed with the lock engine's math from his game-score
distribution, his play rate and the week's game count. The baseline is the app's market
rank on its own.

**Answer: no, not out of sample on the season-ahead test that decides it.** On the 2025
season (n = 256 players, trained on 2022-2024), the blend moved Spearman rho from 0.559 to
0.566 (difference +0.007, 95% CI [-0.014, 0.028]) and moved out-of-sample RMSE from 6.389
to 6.483 banked points per week (+0.094, CI [-0.010, 0.205]). The RMSE got worse, not
better. Following the gate below, no values were changed. The one place the signal does
help is short-horizon, within a season (the 2026 forward weeks, below). That is a finding
about this week's lineup, not about a dynasty price.

Script: `scripts/calibration/lockin-value/` (`fetch.mjs`, then `study.mjs`). It uses
Sleeper's public API only, with no user token and no GraphQL. The numbers below are from
the run on 2026-12-06 with a 2,000-draw bootstrap (`AS_OF=2026-12-06 BOOT=2000`). That run
takes about 30 seconds and needs no network once the cache is filled.

## Design

### Market (the baseline)
- The market is the app's own ordinal, `marketRanks` from `lib/valuation/market.js` (D116).
  It blends the dynasty and redraft ADP ranks, with weight 0.45 on dynasty.
- It is applied to Sleeper's point-in-time projections snapshot for each season
  (`/v1/projections/nba/regular/{y}`, 2022-2026), then priced through the app's base curve
  `baseAtRank` (D117).
- The pool is the market's top 300 in each snapshot.

### Signals
Each signal is computed from per-game logs (`/stats/nba/player/{id}?grouping=week`) as of a
date, using only completed games before that date:

- **L82, the lock-in signal (primary).**
  - Window: his last 82 team-game rows, DNPs included, from that season and the one before.
  - Model: the lock engine's `reservationValues` on the played scores in that window, at his
    play rate. The play rate is shrunk the way `MODEL` shrinks it (8 played added per 10
    prior rows, floor 0.3).
  - Output: the expected banked score of an empty slot over k games (policy.js `slotWeight`,
    the Numbers tab's `fresh`), averaged over the league's mix of weekly game counts from the
    prior season. In 2024 that mix was 1 game 2%, 2 games 15%, 3 games 37%, 4 games 46%.
- **engine.** Same as L82, but the distribution comes from the live next-game model
  (`playerModel`: EWMA half-life 5, a 30-game shape, play rate over the last 40 rows).
- **P82, plain production (the comparator).** Mean points per team game over the same
  window, with DNPs counted as 0. It answers a narrower question: is it the lock-in math
  that adds anything, or just the mean?
- **Eligibility.** A player needs at least 10 played games in the window. Anyone below that
  keeps the market rank, as unmatched players do under production (D121).

### Blend
- The blend is lib/valuation's percentile permutation, the production term's mechanism
  (`effectiveRanks`, generalised in `blendRanks`).
- Within the pool, it averages market percentile and signal percentile at weight w,
  re-ranks the pool, and hands back the pool's own market ranks in the new order.
- Values are therefore a permutation of the market's values. Price levels cannot move, only
  who sits where.

### Outcome
- The outcome is realized banked points per week over the season's 25 weeks, with zeros
  included, so missed weeks count.
- Each week is replayed under the lock engine's per-player rule:
  - The model is taken as of that week's first game.
  - The first played score at or above his availability-weighted hold value
    (`holdValue(m, k, null)`) is locked.
  - If nothing is locked, the last game's score stands (0 on a DNP).
- A second outcome, the best single score each week (perfect hindsight), is reported as a
  robustness check.
- Scoring is the current league's `scoring_settings` for every season.

### Out-of-sample tests
- **H1 (primary).** Fit w on the 2022, 2023 and 2024 seasons pooled (n = 776 player-seasons,
  clustered by player). Test on 2025 (n = 256). The signal is computed as of October 1,
  before each season.
- **H2.** Two-season target: (season S + 0.9 x season S+1) / 1.9. Fit on 2022, test on 2024.
  This is strict, with no outcome season shared between fit and test.
- **2026 forward weeks.**
  - Signal as of 2026-11-09, the first game of week 4.
  - Outcome: banked points per week over weeks 4-6, the last complete week on 2026-12-06.
  - Market: the 2026 snapshot as fetched today.
  - The weight and calibration are the ones fitted for H1, with no refit.

### Fitting and intervals
- **Weight.** w is chosen on a grid from 0 to 1 in steps of 0.01 to minimise training RMSE.
  Each candidate is calibrated with an OLS map from value to banked points. The interval on
  w comes from a player-cluster bootstrap.
- **Test intervals.** Players are resampled with every row they own (2,000 draws). Every
  test set holds one row per player, so the cluster is the player. In the pooled training
  set, a player's seasons are resampled together.
- **Error.** RMSE uses the calibration fitted on training, held fixed on test.

### The gate
The gate was set before the first test run and is recorded here after it.
- **Pass** requires the H1 test to show lower RMSE with a 95% CI below zero, and higher rho.
- H2 and the 2026 forward weeks must not show the blend significantly worse.
- The weight to ship would have been the smaller of the H1 and H2 fits.
- **Variant choice.** L82 was chosen on a selection fold (train 2022-2023, test 2024). It had
  the better RMSE gain of the two lock-in variants there (-0.071 against -0.040 for
  engine). P82 did better still (-0.124), but it is not a lock-in signal.

### Coverage
| Snapshot | Market top 300 | Under 10 played games | Used |
|---|---|---|---|
| 2022 | 300 | 40 | 260 |
| 2023 | 300 | 42 | 258 |
| 2024 | 300 | 42 | 258 |
| 2025 | 300 | 44 | 256 |
| 2026 (week 4) | 300 | 46 | 254 |

No player in any pool was missing a log.

## Results

### Fitted weights
| Signal | w, H1 fit (2022-24, n = 776) | w, H2 fit (2022, n = 260) |
|---|---|---|
| L82 | 0.33 [0.08, 0.61] | 0.32 [0.01, 0.74] |
| engine | 0.16 [0.03, 0.52] | 0.16 [0.03, 0.38] |
| P82 | 0.23 [0.10, 0.51] | 0.21 [0.00, 0.55] |

In-sample, the blend helps a little. L82's training RMSE runs 6.505 at w = 0 and 6.434 at
w = 0.3, which is about 1%. That in-sample gain does not survive the test.

### Out of sample, L82 (the lock-in signal)
| Test | n | Market rho | Blend rho | Δrho [95% CI] | Market RMSE | Blend RMSE | ΔRMSE [95% CI] |
|---|---|---|---|---|---|---|---|
| **H1: 2025 season** | 256 | 0.559 [0.457, 0.647] | 0.566 | **+0.007 [-0.014, 0.028]** | 6.389 | 6.483 | **+0.094 [-0.010, 0.205]** |
| H2: 2024-25, two seasons | 258 | 0.687 | 0.692 | +0.005 [-0.009, 0.020] | 5.779 | 5.765 | -0.014 [-0.323, 0.207] |
| 2026, weeks 4-6 | 254 | 0.498 | 0.533 | +0.036 [0.011, 0.061] | 9.043 | 8.973 | -0.069 [-0.256, 0.116] |
| 2025, best-score-of-week outcome | 256 | 0.564 | 0.571 | +0.007 | 6.979 | 7.066 | +0.087 [-0.020, 0.199] |

Pearson r on H1 went from 0.549 to 0.536 (-0.013 [-0.032, 0.004]).

### The other two signals, same tests
| Test | engine ΔRMSE [CI] | engine Δrho [CI] | P82 ΔRMSE [CI] | P82 Δrho [CI] |
|---|---|---|---|---|
| H1: 2025 | +0.082 [-0.022, 0.197] | +0.015 [0.002, 0.029] | +0.222 [0.030, 0.449] | +0.009 [-0.010, 0.029] |
| H2: 2024-25 | -0.006 [-0.148, 0.111] | +0.006 [-0.005, 0.018] | -0.068 [-0.383, 0.181] | +0.006 [-0.006, 0.018] |
| 2026, weeks 4-6 | **-0.157 [-0.272, -0.043]** | +0.043 [0.026, 0.059] | -0.088 [-0.315, 0.139] | +0.036 [0.014, 0.059] |

**Sensitivity: pool = market top 200** (H1 test n = 182). The result is unchanged in kind.
L82's H1 ΔRMSE is +0.100 [-0.003, 0.220] and its Δrho -0.005. The 2026 Δrho stays positive
(+0.034).

### Does the lock-in part add anything over the mean?
These are partial Spearman correlations with the outcome. The approximate SE is 0.036 on the
training set and 0.063 on each test set.

| Sample | ρ(L82, P82) | L given market | P given market | **L given market and P** | spread edge (r₃ − mean) given market and P |
|---|---|---|---|---|---|
| Train 2022-24 (n = 776) | 0.962 | 0.239 | 0.246 | **0.037** | -0.020 |
| Test 2025 (n = 256) | 0.937 | 0.117 | 0.133 | **-0.003** | 0.146 |
| Test 2024-25 (n = 258) | 0.962 | 0.148 | 0.169 | **-0.010** | 0.053 |
| 2026 weeks 4-6 (n = 254) | 0.922 | 0.265 | 0.286 | **0.019** | 0.057 |

- The lock-in signal is about 94-96% the same ranking as plain points per team game.
- Once the market and the mean are known, the lock-in signal adds nothing measurable on any
  sample.
- The spread term on its own is mixed:
  - 0.146 on the 2025 test, which is about 2.3 SE.
  - -0.020 on the training set, which is the largest sample.
  - About 0.05 elsewhere.
- One significant result among four samples, with the largest one negative, is not a signal
  to price on.

## Where the two signals disagree most: current rosters

Signal as of 2026-12-06 over each player's last 82 rows. The pool is the 2026 market top
300 plus every rostered player, 294 eligible, of whom 246 are rostered. "Lock-in #" is the
player's rank on L82 within that pool. "Would-be value effect" is what the blend at the
fitted w = 0.33 would have done to his base value. **It was not shipped.**

| Player | Team | Market # | Lock-in # | Would-be value effect | L82 | Mean | SD | p90 | Play rate | Spread edge | Played (of window) | Age |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Zach Edey | zachgoldy | 71 | 276 | -68% | 9.4 | 13.3 | 5.2 | 22.5 | 0.30 | 0.7 | 18 | 24 |
| Precious Achiuwa | Giddler on the Roof | 343 | 89 | +516% | 21.4 | 16.1 | 8.7 | 28.0 | 0.92 | 5.2 | 77 | 27 |
| Ja Morant | Flick the Clint | 60 | 231 | -59% | 14.0 | 19.9 | 6.2 | 25.0 | 0.30 | 0.9 | 16 | 27 |
| Brook Lopez | mjrooney20 | 333 | 122 | +331% | 19.6 | 14.7 | 7.5 | 25.5 | 0.95 | 4.8 | 79 | 38 |
| Jalen Williams | Jalen Squadron | 22 | 170 | -68% | 17.0 | 19.3 | 4.9 | 24.5 | 0.45 | 1.1 | 33 | 25 |
| Keegan Murray | mjrooney20 | 98 | 241 | -55% | 13.5 | 15.4 | 5.7 | 22.0 | 0.42 | 1.3 | 31 | 26 |
| Morez Johnson Jr. | Flick the Clint | 115 | 249 | -52% | 12.9 | 9.6 | 6.0 | 16.0 | 0.91 | 3.3 | 21 | 20 |
| Brice Sensabaugh | Flick the Clint | 329 | 145 | +216% | 18.2 | 14.3 | 7.1 | 21.0 | 0.91 | 3.9 | 76 | 23 |
| Jimmy Butler III | The Terror Twins | 95 | 218 | -45% | 14.8 | 21.3 | 5.5 | 28.5 | 0.30 | 0.7 | 19 | 37 |
| Jarace Walker | Jalen Squadron | 311 | 146 | +165% | 18.2 | 14.1 | 7.3 | 23.0 | 0.88 | 4.2 | 73 | 23 |

What the list shows:

- **The market's down-movers are mostly availability.** Six of the seven players the
  lock-in signal ranks below the market have played 16-33 of their last 82 team games. Four
  of them sit at the engine's play-rate floor of 0.3.
  - A trailing play rate reads a current or recent injury as permanent.
  - That is the same double-count with `lib/valuation/injury.js` that took production
    offline (D121).
  - The seventh, Morez Johnson Jr., is a 20-year-old rookie whom the market prices on youth.
- **The up-movers are the boom-or-bust, always-available bench players.** All four play 88%
  or more of games, carry a large spread edge (3.9-5.2 points a week from spread alone, as
  the lock format rewards), and sit at market #311-343.
  - Their percentage effects look large (+165% to +516%) only because their base values are
    tiny that deep. In base points they would move from 8-13 to 30-47. The down-movers lose
    real value: Jalen Williams would go from 2,474 to 803, and Edey from 787 to 249.
  - The study says the market's ordering of exactly these players is not beaten out of
    sample.
- **"High-games" players cannot be separated over a season.** Every NBA team plays 82
  games, so the weekly game-count mix is the league's for everyone. A player-level games
  edge only exists in a given week, which is the lock engine's job.

## Decision
- Nothing is switched.
  - `productionWeight` stays 0.
  - No lock-in term is added to `lib/valuation`.
  - Trade, trade finder, values, plan and roster all keep pricing on the market (D116/D117).
- **Picks** stay on the market curve. A pick has no game log, so the study has nothing to
  say about it.

## Caveats and what would change the answer
- **One test season.** H1 tests one season, 2025, and its interval on ΔRMSE nearly touches
  zero from the bad side (-0.010). One more completed season, 2026, can be added as a second
  test without refitting.
- **The market may know more than it should.** The historical snapshots are what Sleeper
  serves today for each season. D116 found them frozen and point-in-time, but if a snapshot
  froze later than preseason, the market saw part of the season it is scored on, which tilts
  the test against the signal. The 2026 snapshot was fetched today, after weeks 4-6, so the
  same tilt applies to the forward test, and the signal still gained there.
- **The outcome policy is a model choice.** The weekly replay uses the per-player rule, not
  a manager's actual locks or the lineup-aware policy. The best-score-of-week outcome gives
  the same answer.
- **The target is one or two seasons.** A dynasty price is a several-season claim, and only
  two seasons were testable without overlap. Production, the mean-only comparator, earned
  its old weight on a three-season target (D121's history). The lock-in signal here is
  near-term information.
- **Multipliers are left out.** Age, injury, role and position multipliers are not in either
  arm of the comparison. Both arms are base values on the same curve.
- **The window counts DNPs.** This is deliberate, because availability is part of lock-in
  value. It is also the source of the injury double-count above. A version that conditions
  on a current injury flag was not tested.

## What the in-season result supports
Over the next few weeks, a player's recent lock-in profile predicts banked points better
than the preseason market. The engine variant gives -0.157 RMSE [-0.272, -0.043] and
+0.043 rho over weeks 4-6 (n = 254, three weeks, one season). That belongs on the weekly
surfaces the lock engine already drives (`/lockin`, Numbers), not in a dynasty price that
trades on a multi-season horizon.
