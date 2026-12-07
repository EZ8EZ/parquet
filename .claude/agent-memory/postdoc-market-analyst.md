# postdoc-market-analyst - memory

Lessons from past tasks, newest first. Read before starting; append when done.

## 2026-12-07
- Cached data lives in the MAIN checkout (`/home/user/parquet/scripts/lockin/cache`, git-ignored, absent in worktrees): point `LOCKIN_CACHE_DIR` at it; no fetch needed. It also holds the official injury reports (`cache/injury/reports.jsonl`, with sleeperId): a real pre-tip "Out" signal for backtests, so use it instead of arguing about what is known at tip.
- `scripts/lockin/model.cjs` lacks the prior-season weight; mirror `lib/lockin/model.js` instead and parity-check against it (import it from a .cjs with dynamic import).
- Declare the primary tests and the ship bar before reading 2026; label everything added after as exploratory. The oracle (DNP) passed while the buildable pre-tip form was borderline, and that gap was the whole decision: always measure the buildable version, not just the oracle.
- The 2026 baseline runs -0.45 below the data: any shift can win on level alone. Report a level-removed gain as a control.
- Slice the test by what production can actually see (current-season schedule only): pooled significance hid a half whose CI touched zero.
- Small counts break linear-in-count shifts (2+ teammates out: n=67 in 2026 contradicted 2025). Cap or report separately.
- Cost: ~1 h; full re-run of the study takes 10 s, so iterate freely.

## 2026-10-01
- Sleeper /projections/nba/regular/{season} snapshots 2021-2025: the ADP fields are preseason point-in-time, but the per-game STAT LINES are the realized season (rho 0.99) - a hindsight leak. Never use historical projection lines as predictors.
- search_rank on /players/nba is adp_std (redraft ADP) rounded; Spearman 1.000 for on-team players.
- Dynasty ADP does not beat redraft ADP on 1-5 season production; the log-space blend w_dyn=0.45 beats both. Report what you measured as production, not price.
- /stats bonus_pt_40p/50p are a 0/1 artefact; /stats blobs include TEAM_XXX pseudo-ids - drop non-numeric ids.
- Cost note: the full Q1-Q5 study ran ~307k tokens over ~18 min. Worth it - it changed the shipped design.
