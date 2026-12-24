# Mathematician's notebook (lock-in model)

Working notes for the PhD-mathematician reviewer of the lock-in model. Read this first, append to it, and keep each finding tied to a file and line and to the decision that acted on it. Confidence tags: [certain] = checked in code or by simulation; [likely] = strong inference; [guessing] = untested.

## Review 1, 2026-12-15

### Fixed (D234)
- **diffReal judged on unrounded numbers** [certain]. `lib/lockin/matchup.js`: the gap now uses the whole percentages the card shows, plus the existing 2·SE test.
- **"A later game beats it" ignored the next-game listing** [certain]. `probLaterBeats(sample, x, k, q, qFirst)` in `lib/lockin/model.js`:
  - OUT → qFirst = 0.
  - Questionable / Doubtful → the measured listed play rate.
  - Not listed → season q, because `recalibrate.js` was fitted on that.
- **Form trend** (with the NBA analyst) [certain]. The label is named only when z = (L5 − Ln) / (sd·√(1/5 − 1/n)) ≥ 2.

### Open: the lock/hold win-chance pair
Rule:
```
show = |L − H| ≥ 5 && |lock − hold| > 2·se
```
where L and H are the rounded percentages. Use a flat 5 points; don't use log-odds, because P(win) is what the user values. Sim SE ≈ √(f/4000), so 2·SE ≤ 1 point. The binding error is the model itself: up to about 11 points off in the middle deciles.

Known bias: 764 of 812 disagreements with the points lean were "lock", because the hold branch undervalues holding (`matchup.js:176-183`). Consider a 7-point bar when lock > hold, but only after measuring it [guessing].

### Open: "a later game beats it" overstates the payoff from holding [likely]
"A later game beats x" is not the same as "holding ends above x": under the rule he can pass up scores between x and the reservation value.

Simulation, normal(18, 7), x = 20, k = 3, q = 0.8:
- raw pLaterBeats = 0.686
- P(banked > x | hold) = 0.542

This probably explains the measured overstatement of up to 13 points in the 0.6–0.8 bin (`index.js:185`). Fix: show P(banked > x | hold) from `walkPlayer`, or relabel it literally. Do this together with calibration.

### Open: tails and shrinkage [certain]
- The "thin" basis uses a 10-point Z-grid (`model.js:88`). It gives exactly 0 where a normal tail gives about 7.6% (mean 12, x = 25, k = 3).
- `recalibrateBeat(0)` returns a hard 0.
- The "own" basis gives 0 for any x above his 30-game maximum.
- A thin EWMA mean isn't shrunk. One 38-point game gives a 96% chance to beat 25.

### Open: contradictory calibration notes [certain]
`index.js:184-185` says the raw figure runs high; `recalibrate.js:4` says it runs 3–7 points low. They come from different populations. Reconcile them before trusting either.

### Open: rivals' "any of them" [certain]
`pAny` (`rivals.js:82`) counts a bench player's Wednesday and the starter's Wednesday as two chances, but the slot gets one game per night. It also recalibrates each player before combining, which drifts the result up about 2 points.

### Acceptable approximations
- Independent game scores given the forecast (autocorrelation 0.02).
- q shrunk toward 0.8 with a 0.3 floor.
- k ≤ 6.
- The reservation recursion (`model.js:112-117`).
- Independent play events, which understate injury persistence: P(plays none of 3) = 2.7% at q = 0.7. Stratify the recalibration by k.

### Spec: consensus dynasty rankings (for the Beta trade tool)
Our value score is source 0, ranked over the full universe.

- **Censoring:** never rescale by list length. A player missing from source s is censored: y > c_s = log(N_s + 1).
- **Model:** y_is = log(r_is + 2) = θ_i + b_s + ε.
- **Source weights:** w_s = q_s·exp(−Δt/τ), with τ = 30 days in season and 60 off season. w_0 = the median weight.
- **EM, about 10 rounds:**
  - Impute censored cells with the truncated-normal mean.
  - θ_i = weighted median of (y − b_s).
  - b_s = median over shared players (b_0 = 0).
  - σ = MAD.
- **Output:** consensus rank = sort by θ, with at least 2 observed sources (fewer → flagged "thin").
- **Disagreement:** D_i = √(Σ w e² / Σ w), with the range exp(θ ± D) − 2.
- **Signal:** Δ_ours = y_i0 − θ_i(−0), the leave-one-out gap between our score and the market. That is the buy/sell signal.

### Spec: calibration report
**Blocker:** `callSnapshot` (`lib/lockin/callLog.js:43-62`) logs no probabilities. Add these fields, rounded to 0.01 so `sameCalls` doesn't churn:
- pBeat, pBeatRaw, k, q, basis
- winNow, winLock, winHold, diffReal

| Figure | Unit | Bins | Minimum n |
|---|---|---|---|
| Later game beats it | one record per (pid, tip), the last snapshot before tip | 5 fixed bins | 30 per bin |
| Win chance | one record per team-week per night, every roster | folded to the favourite: 50–60, 60–75, 75–90, 90–100 | 20 per bin |

- Show a bootstrap interval clustered by team-week, plus Brier and Brier skill scores.
- Grey out bins with too little data.
- Fix the bins and the start date in advance. Don't refit on fewer than 100 decisions.
- The lock/hold gap itself can't be calibrated: only one branch is ever observed.

## Review 2, 2026-12-24: trades (D269, D272)

What replaying 2022 to 2025 settled, so nobody has to run it again. Setup: real rosters after weeks 4, 8 and 12, made-up swaps, each season scored on figures fitted without it, intervals resampled by team-season (never by swap: one roster's swaps share its luck).

- **Price does not predict lineup points** on price-even swaps (R² 0.01). The best seven before and after does (0.18). [certain]
- **Picking the best forecasts did not backfire this season.** 1,335 finder picks said 6.0 points a week and brought 6.8, ratio 1.13 [1.01, 1.25]. Those that said 1 to 3 went up 71 times in 100; 8 or more, 92. [certain]
- **It did for later seasons.** The same search one season on: −0.5 for a stated 1.2, ratio −0.43 [−1.20, 0.25]. Two on 0.54 [−0.11, 1.10]. Three on rests on one starting year. Show a later-season figure for a deal someone brings; never search on one. [certain]
- **The gain is mostly the other side's loss** (−6.1 against +6.8). There are few deals that lift both lineups now; what is on offer is time. [certain]
- **A search exploits whatever the model leaves flat.** Picks are averaged by round whoever owes them, but priced by owner, so the finder first proposed buying the cheapest late firsts. Check any new field for this before a search may use it. [certain]
- **A first by who owes it: done (D275).** Early (1 to 6) against late beats the round's average on held-out classes, RMSE 7.2 against 8.0 in year one. The finder still leaves picks out: they only score in later seasons, where searching failed.
- **Open: whether a deal gets accepted.** Only accepted offers are public, so no acceptance rate can be fitted. The offer log (D274, `TradeOffer` in Neon) starts the data; never commit it, and do not fit anything on one side's answers alone.
