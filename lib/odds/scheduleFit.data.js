// The schedule in the weekly lines (D179): written by scripts/odds/schedule_backtest.mjs on 2026-12-06. Re-run it; do not edit.
// b: banked points per projected point of schedule (that week's projection minus the roster's average week), through the
// origin on values centred within each team-season, n team-weeks; rmse is leave-one-season-out, with no shift (None) and b x (Fit).
export const SCHEDULE_FIT = {
 "builtAt": "2026-12-06",
 "seasons": [
  "2022",
  "2023",
  "2024",
  "2025"
 ],
 "availability": "streak",
 "n": 1078,
 "teamSeasons": 56,
 "b": 0.78,
 "se": 0.13,
 "ci": [
  0.53,
  1.03
 ],
 "sdShift": 7.8,
 "rmseNone": 32.63,
 "rmseFit": 32.09,
 "bySeason": {
  "2022": {
   "n": 238,
   "b": 0.16,
   "rmseNone": 28.68,
   "rmseFit": 28.73
  },
  "2023": {
   "n": 280,
   "b": 1.08,
   "rmseNone": 36,
   "rmseFit": 35.2
  },
  "2024": {
   "n": 280,
   "b": 0.76,
   "rmseNone": 29.08,
   "rmseFit": 28.17
  },
  "2025": {
   "n": 280,
   "b": 0.64,
   "rmseNone": 35.49,
   "rmseFit": 35.08
  }
 },
 "spreadByThird": {
  "light": 32.9,
  "middle": 33.7,
  "heavy": 29.5
 },
 "starterGames": [
  0,
  29
 ],
 "skippedPlayerWeeks": 696
};
