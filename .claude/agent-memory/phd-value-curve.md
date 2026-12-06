# phd-value-curve - memory

Lessons from past tasks, newest first. Read before starting; append when done.

## 2026-12-06
- A gate written before the run made a negative easy to call; write it into the doc as "set before the run".
- Always run the mean-only comparator beside a fancy signal: lock-in value was 0.94-0.96 rank-correlated with plain
  points per team game and added nothing given it (partial ~0). The fancy part was the mean wearing a costume.
- Trailing play rates over a fixed window read a current injury as permanent; the biggest "disagreements" were
  injured players. Check the disagreement list for that before believing it.
- Percent value effects at deep ranks are huge on tiny bases (+500% = 8 -> 47); quote base points too.
- In-sample weight gains of ~1% RMSE vanished out of sample; the in-season (3-week) gain was real but belongs to
  weekly surfaces, not a dynasty price.
- The lock-in study cache (/home/user/parquet/scripts/lockin/cache, LOCKIN_CACHE_DIR) saves ~1,600 requests.

## 2026-10-01
- The replacement level drives the curve shape (N=98 vs 140 halves k). Fix N with a stated rationale (14 teams x 7 starters + lock-in bench cover ~ 110-125).
- Hybrid r^-0.35 e^(-0.015(r-1)) shipped as D117; rankPower is the soft number (head rests on ~9 player-snapshots).
- Report consolidation tests (#10 vs two #30s) - that is what managers feel.
