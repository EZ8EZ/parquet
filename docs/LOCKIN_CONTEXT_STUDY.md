# Lock-in context study (D194)

**Question.** Do two game-context signals improve the next-game fantasy-point forecast beyond the production
EWMA (`lib/lockin/model.js`)? (A) Teammate availability: a usual teammate is out tonight, or returns tonight after
missing the games the EWMA is built from. (B) Opponent strength: the opponent's rolling fantasy points allowed.

**Answer: no forecast change.** Nothing in `lib/` moved.
- **A is real in the data.** A usual teammate being out lifts a player by roughly +1.3 to +1.5 points, and the EWMA
  over-forecasts games where nobody is out. The pre-declared version, which counts the top-3-minutes teammates who
  did not play, improved 2026 RMSE by 0.042 [0.014, 0.071] on n=3,913. That meets the ship rule, but only as an
  oracle: it needs every teammate's game log and knowledge of who did not play.
- **What a forecast could know before tip fell short.** The version production could build (usual starters from the
  schedule, "out" from the same-day official injury report) gains 0.035 [0.013, 0.058] on the full test. On the slice a
  current-season-only schedule can see (n=1,797) it gains 0.035 [-0.001, 0.072], and the declared pre-tip version of
  the top-3 definition gains 0.030 [0.007, 0.052], 0.0003 under the 0.03 bar. The usual-starter variants were also
  added after 2026 numbers were seen. Not shipped; the close call is stated below so it can be overruled.
- **The return-from-absence effect is real but adds nothing measurable out of sample.** Returners' games run
  -1.0 to -1.2 below the forecast, but most of that is already carried by "nobody is out tonight".
- **B is a null on the pre-declared test.** 2026 RMSE gain 0.010 [-0.012, 0.033], n=4,166.

## Data

- Cached public Sleeper responses only (`scripts/lockin/cache`, built by `fetch_all.cjs`); no new fetches, no token,
  no GraphQL, no league matchups endpoint. Per-player game logs (rows for DNPs included), the 2025 and 2026 schedules
  (starting fives), the players list (`fantasy_positions`).
- Pre-tip information (A, secondary): the official NBA injury report rows already cached by `scripts/injury`
  (`cache/injury/reports.jsonl`, the same-day report, status Out). Matinee games may tip before that report; not separable here.
- **Targets.** Same rule as `model_study.cjs`: rostered players' played games in seasons 2025 and 2026 with at least 10
  prior played games. n=22,833 (2025: 18,667, fit; 2026 through 2026-11-24: 4,166, test), 361 players. (`model_study.cjs`
  reports 21,757 from an earlier cache.)
- **Baseline.** The production forecast: EWMA half-life 5, prior-season weight 0.5. The script's mean matches
  `nextGameDistribution` to 0 on 577 games. (`scripts/lockin/model.cjs` lacks the prior-season weight, so it was not used.)
  Baseline test RMSE 6.903, MAE 5.450. Baseline mean error: +0.04 (2025), -0.45 (2026).

## Method

- **Hypotheses, set before reading any 2026 number.**
  - A: shift = b * (o - xbar), o = number of the player's team's top-3-minutes teammates (by average minutes of their
    last 10 played games, 8 or more prior games, played within 40 days) who did not play tonight. A': overlapping positions only.
  - B: shift = b * x, x = the opponent's shrunken rolling points allowed over expectation.
  - Ship rule: 2026 RMSE gain with the player-clustered 95% CI above 0 and at least 0.03 points.
  - Everything else below (usual starters, pre-tip, same-season, cap, splits, controls) was added after the first 2026 numbers. It is exploratory.
- **Fit and test.** OLS of the residual (y - mu) on the feature, fitted on 2025 target games only; applied to 2026 as
  a pure shift b * (x - xbar) of the forecast (xbar from 2025, so the fitted intercept is not applied). b's CI is a 2,000-draw
  bootstrap by player (refit each draw); RMSE and MAE differences are bootstrapped by player, 2,000 draws, seed 20261207.
- **No leakage.** Every feature uses games strictly before the target date, except tonight's availability in A.
  "Usual" status, the window average and the opponent's rolling figures are all computed as of the target date.
- **Tonight's availability is information from tip time (the oracle).** The task allows treating it as known when a lock is decided.
  How much survives with only pre-tip information is measured separately (below).
- **B features.** Opponent window: the opponent's last 15 games of the same season; contribution per row = the opposing
  player's fp minus his own forecast (needs 5 prior games); shrunk by n / (n + 60). Variants: raw fp allowed minus the
  league mean (also shrunk), and points over expectation allowed to the player's position group (k=20).
- **Window feature for the return effect.** The same weights as the EWMA applied to "how many top-3 teammates were out"
  in each of the player's past games; games without the feature drop out; if under half the weight has it, the 2025 mean is used.

## Results

All intervals 95%, bootstrapped by player. Gain = baseline minus augmented (positive is better). 2026 test unless stated.

### A. Teammate availability

The residual of the baseline forecast (y - mu) by the number of top-3-minutes teammates out tonight:

| Out tonight | 2025 n | 2025 mean residual | 2026 n | 2026 mean residual |
|---|---|---|---|---|
| 0 | 9,862 | -0.72 [-0.83, -0.60] | 2,288 | -0.89 [-1.16, -0.63] |
| 1 | 6,614 | +0.64 [+0.48, +0.80] | 1,267 | +0.16 [-0.22, +0.55] |
| 2 | 1,716 | +1.58 [+1.22, +1.96] | 347 | +1.28 [+0.60, +1.95] |
| 3 | 245 | +4.30 [+3.10, +5.51] | 11 | +4.04 [-0.97, +10.31] |

The EWMA includes games played without the teammate, so it over-forecasts the games where nobody is out as well as
under-forecasting the others. This reproduces D133's +1.7 (2025, one or more out against none: +0.93 against -0.72 = +1.65, n=8,575 / 9,862).

| Variant | b fitted on 2025 (n) | 2026 RMSE | gain | 2026 MAE gain |
|---|---|---|---|---|
| **A**: top-3-minutes teammates out (DNP), any position (pre-declared) | 1.309 [1.143, 1.473] (18,437) | 6.881 -> 6.839 | **+0.042 [+0.014, +0.071]** | +0.028 [+0.001, +0.058] |
| A': same, position-overlapping teammates only (pre-declared) | 1.309 [1.119, 1.498] | 6.881 -> 6.847 | +0.034 [+0.013, +0.057] | +0.036 [+0.013, +0.059] |
| non-overlapping teammates only | 1.033 [0.757, 1.300] | 6.881 -> 6.875 | +0.006 [-0.009, +0.020] | -0.006 [-0.021, +0.008] |
| fresh absences only (he played his previous game) | 1.567 [1.272, 1.859] | 6.881 -> 6.855 | +0.027 [+0.002, +0.051] | +0.023 [0.000, +0.044] |
| ongoing absences only (also missed the previous game) | 1.017 [0.824, 1.205] | 6.881 -> 6.868 | +0.014 [-0.002, +0.031] | +0.008 [-0.009, +0.025] |
| usual starters (started 8 of last 10) out (DNP) | 1.479 [1.259, 1.705] (16,449) | 6.881 -> 6.819 | +0.062 [+0.032, +0.092] | +0.052 [+0.024, +0.078] |
| time split inside 2025 (fit before 2026-01-01, test after, n=11,097) | 1.233 | 6.926 -> 6.850 | +0.077 [+0.056, +0.099] | +0.052 [+0.034, +0.071] |

- **Position overlap helps a little and does not decide anything.** Overlapping teammates carry b 1.31 and
  non-overlapping 1.03 (intervals overlap). The any-teammate count has the larger gain (0.042 against 0.034), and
  positions come from a current snapshot of the players list, not the position each man played.
- **Fresh absences lift more per player than ongoing ones** (1.57 against 1.02), and the per-unit effect holds in 2026. Ongoing absences
  are the part known well before tip.
- **Not a level artefact.** The 2026 baseline error is -0.45 points, so a shift could win on level alone. With each
  forecast's own 2026 mean error removed, A still gains 0.038 [0.010, 0.065] and the usual-starter version 0.057 [0.029, 0.086].
- **Stability.** b before and after 2026-02-01 within 2025 was 1.20 and 1.43. Training only on dates from 2025-11-15 gave b 1.29 and a 2026 gain of 0.044 [0.015, 0.070].

#### How much survives with pre-tip information only

Using the same-day official report (status Out) instead of the DNP, fitted on 2025, tested on 2026 (n=3,913 each):

| Variant | b (n) | RMSE gain | MAE gain |
|---|---|---|---|
| top-3-minutes teammates, DNP (oracle) | 1.309 | +0.042 [+0.014, +0.071] | +0.028 [+0.001, +0.058] |
| top-3-minutes teammates, listed Out | 1.208 [1.032, 1.378] (18,422) | +0.030 [+0.007, +0.052] | +0.023 [+0.002, +0.044] |
| usual starters, DNP (oracle) | 1.479 | +0.062 [+0.032, +0.092] | +0.052 [+0.024, +0.078] |
| usual starters, listed Out | 1.415 [1.178, 1.661] (16,449) | +0.035 [+0.014, +0.057] | +0.032 [+0.011, +0.052] |
| usual starters, listed Out, count capped at 2 | 1.457 [1.190, 1.713] | +0.035 [+0.013, +0.058] | +0.031 [+0.012, +0.052] |

About 57 to 71% of the oracle gain survives. The report lists 0.178 usual starters Out per game against 0.267 who did not play, so
it misses about a third of the absences. The capped version, the nearest thing to a ship candidate, is b=1.457, xbar=0.254, n=16,449.

**What a production build could see.** `lib/lockin/context.js` finds usual starters from the current season's schedule and needs 10 completed team games.
Splitting the 2026 test for the capped variant:

| 2026 slice | n | RMSE | gain |
|---|---|---|---|
| usual starters available from this season's schedule | 1,797 | 6.814 -> 6.779 | +0.035 [-0.001, +0.072] |
| first ~10 team games (history reaches into last season) | 2,116 | 6.938 -> 6.902 | +0.035 [+0.011, +0.060] |

Same point estimate in both. The slice a build could use today is the one whose interval touches zero.

#### Inside the affected games (capped usual-starter variant, b from 2025)

| | n | residual before | residual after |
|---|---|---|---|
| 2026, none listed Out | 3,282 | -0.67 [-0.90, -0.45] | -0.30 [-0.51, -0.07] |
| 2026, one listed Out | 564 | +1.51 [+0.91, +2.12] | +0.42 [-0.17, +0.97] |
| 2026, two or more | 67 | -0.06 [-1.82, +1.76] | -2.61 [-4.37, -0.76] |
| 2025, none | 12,854 | -0.27 [-0.37, -0.17] | +0.10 [+0.01, +0.20] |
| 2025, one | 3,019 | +1.16 [+0.89, +1.42] | +0.07 [-0.21, +0.32] |
| 2025, two or more | 576 | +2.71 [+2.08, +3.35] | +0.17 [-0.48, +0.84] |

Two or more out did not repeat in 2026 (n=67, mean residual -0.06 against +2.71 in 2025), so the shift over-corrects there.
For the pre-declared top-3 version: games with one or more out had a 2026 residual of +0.43 [+0.08, +0.77] before and -0.41 [-0.77, -0.09] after (n=1,625);
games with none -0.89 before and -0.12 after (n=2,288).

#### Return from absence

- **Returner:** a top-3 teammate plays tonight and missed 2 or more of the team's last 5 games. With nobody out tonight, returner games ran
  -1.03 [-1.28, -0.76] (2025, n=2,594) and -1.19 [-1.67, -0.68] (2026, n=693) against the forecast.
- **The extra beyond "nobody is out":** returners against other no-one-out games differ by -0.42 in both seasons
  (2025 [-0.69, -0.12], n=7,268 others; 2026 [-0.99, +0.18], n=1,595 others).
- **As a forecast term:** the returner count alone has b=-0.637 [-0.834, -0.439] and a 2026 gain of 0.012 [-0.003, 0.025]. The EWMA-weighted
  out-exposure on its own gains -0.001 [-0.004, 0.002]. A joint model of tonight-out and window exposure (b1=1.537 [1.327, 1.736], b2=-1.014 [-1.265, -0.734]) gains
  0.051 [0.019, 0.085]; its increment over tonight-out alone is 0.010 [-0.002, 0.023]. So the return effect shows up in 2025 as a nonzero coefficient
  and shows no separate gain in 2026.
- The motivating case, a guard falling when a teammate returns, is in the data (-1.0 to -1.3 on average against the forecast) but is mostly the
  "nobody is out" level, and a per-player version is not estimable (D133).

#### Calibration of the forecast spread

The spread was left alone. On 2026 test games, z = (y - mean) / forecast sd:

| 2026, capped usual-starter variant | n | z mean | z sd | below p10 | above p90 |
|---|---|---|---|---|---|
| affected, baseline | 631 | +0.19 | 0.973 | 0.062 | 0.149 |
| affected, shifted | 631 | +0.02 | 0.976 | 0.116 | 0.114 |
| unaffected, baseline | 3,282 | -0.08 | 0.932 | 0.110 | 0.085 |
| unaffected, shifted | 3,282 | -0.03 | 0.933 | 0.098 | 0.095 |

The shift fixes the tails' asymmetry and leaves the z sd where it was. Games with a starter out are more dispersed in the realised
residual (SD 7.16, against 6.78 without), about 6%, while the forecast sd is within 2% of each (7.39 and 7.50). That difference is not large enough to act on at these n.
The 0.93 z sd for unaffected games is the baseline's existing mild over-width (the x1.12 widening), unchanged by this study.

### B. Opponent strength

The 2026 opponent window has a median of 82 opposing player-rows (2025: 145) because the season is five weeks old, and 255 of 4,166 games have no opponent rows yet.

| Variant | b fitted on 2025 (n=18,667) | Spearman(x, residual) 2025 / 2026 | 2026 RMSE | gain | MAE gain |
|---|---|---|---|---|---|
| **B** points allowed over expectation (pre-declared) | 1.021 [0.880, 1.160] | 0.094 / 0.025 | 6.903 -> 6.893 | **+0.010 [-0.012, +0.033]** | +0.032 [+0.007, +0.060] |
| raw fp allowed minus league mean | 0.892 [0.764, 1.025] | 0.090 / 0.032 | 6.903 -> 6.889 | +0.014 [-0.007, +0.034] | +0.031 [+0.008, +0.054] |
| over expectation, player's position group | 0.685 [0.566, 0.796] | 0.081 / 0.028 | 6.903 -> 6.890 | +0.013 [-0.007, +0.033] | +0.030 [+0.007, +0.050] |

- **The pre-declared test is a null.** Gain 0.010 is a third of the 0.03 bar and its interval includes zero. The position-specific version does not beat the overall one.
- **The tails behave as the signal would predict.** Against the weakest-defence decile in 2026 (n=421) the residual is +0.71 [+0.07, +1.35]; against the strongest (n=418) -0.67 [-1.30, -0.05]. The MAE gains
  (0.03, interval above 0) come from there. They are not the squared-error gain the rule asks for.
- **Inside 2025 it does gain:** fit before 2026-01-01, test after (n=11,097): RMSE gain 0.046 [0.036, 0.056], b=0.81. In-sample by slice (b=1.02):
  dates before 2025-11-25 (the comparable early window) 0.006 [-0.014, 0.024], median 67 opponent rows; 2025-11-25 to 12-31 0.029 [0.005, 0.053]; from 2026-01-01 0.049 [0.036, 0.062]. The signal
  grows as the opponent window fills, so a five-week-old 2026 test is a hard setting for it. This is a finding about when it could work, not a reason to ship it now.
- Combined with A (each b fitted separately): gain 0.042 [0.000, 0.080], no better than A alone.

## Decision

**No forecast change.** `lib/lockin/model.js` and its callers are untouched, and the existing opponent-history rejection (D133) stands.

- **A, pre-declared form:** passes the ship rule as an oracle (0.042 [0.014, 0.071]). It cannot be built: it needs the logs of every teammate
  (production loads only roster and opponent players) and who did not play.
- **A, pre-tip forms:** the top-3 listed-Out version gains 0.030 [0.007, 0.052], at the bar's edge. The usual-starter version production could build gains 0.035 [0.013, 0.058] pooled, and on the slice
  a current-season schedule alone supports it is 0.035 [-0.001, 0.072]. The usual-starter variants were chosen after the 2026 numbers were seen. The 2026 two-or-more-out games contradicted 2025's pattern (n=67). Wiring it would touch
  three forecast sites (`lib/lockin/index.js` modelFor, two in `lib/lockin/matchup.js`) for a 0.5% RMSE change, and past-week replays would have no matching report.
- **Judgement call.** The pooled pre-tip result clears the stated rule. The ship was declined because the version that could be built today does not clear it on its own slice, and because the variant was selected after seeing 2026. If the owner wants it shipped,
  the inputs are: usual starters from `usualStarters` (context.js), "out" from the same-day official report, count capped at 2, shift b=1.457 * (n - 0.254), the mean floored at 0.
- **B:** not shipped (2026 gain 0.010 [-0.012, 0.033]).
- **Spread:** unchanged.

## Caveats and what would change the answer

- **2026 is five weeks** (n=4,166 targets, 1,797 for the same-season slice). The A gain's interval touches zero on the slice a build could use; that slice grows with every week played. Re-run after about 10 weeks: `REFRESH_CURRENT=1 node scripts/lockin/fetch_all.cjs`, refresh the injury reports (`scripts/injury/fetch-reports.mjs`, then `build-dataset.mjs`), then `node scripts/lockin/availability_opponent_study.cjs`. A ship needs
  the same-season slice to clear zero and the 2-or-more-out games to behave.
- **Teammate "usual" status** is built from the logs of rostered and rotation players only (about 15 rows per team game, the whole rotation). Early 2025 games have thinner histories;
  restricting training to dates from 2025-11-15 changed b from 1.31 to 1.29.
- **Out means no minutes** in the oracle. The report's Out is a subset of that (0.178 against 0.267 per game among usual starters). Matinee games may tip before the same-day report.
- **Positions** come from the players list's `fantasy_positions` now, not as of each game.
- **Selection.** Conditioning on the player having played removes games a lost starter would have missed anyway; the lift is for players who play.
- **The study has no power for per-player effects** (D133: split-half 0.15), and none was attempted.
- **Multiplicity.** Roughly 20 variants were looked at. Only A, A' and B were declared in advance; the rest are exploratory.

## Reproduce

`LOCKIN_CACHE_DIR=/path/to/scripts/lockin/cache node scripts/lockin/availability_opponent_study.cjs` (about 10 seconds, no network, seeded). Its output of record is
`scripts/lockin/availability_opponent_study.out.txt`.
