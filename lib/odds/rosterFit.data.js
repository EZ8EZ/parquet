// Roster-strength fit for the odds board (D150): written by scripts/odds/roster_backtest.mjs. Re-run it; do not edit.
// byK[K].both.coef = [points-so-far slope, roster-strength slope] on season-centred values; rmse is leave-one-season-out.
export const ROSTER_FIT = {
 "builtAt": "2026-11-30",
 "availability": "injury",
 "seasons": [
  "2022",
  "2023",
  "2024",
  "2025"
 ],
 "sigma": 33.5,
 "streakAvailability": [
  {
   "from": 0,
   "share": 0.777,
   "n": 3330
  },
  {
   "from": 1,
   "share": 0.641,
   "n": 284
  },
  {
   "from": 2,
   "share": 0.594,
   "n": 144
  },
  {
   "from": 3,
   "share": 0.566,
   "n": 238
  },
  {
   "from": 6,
   "share": 0.54,
   "n": 192
  },
  {
   "from": 11,
   "share": 0.421,
   "n": 173
  },
  {
   "from": 21,
   "share": 0.367,
   "n": 63
  },
  {
   "from": 41,
   "share": 0.41,
   "n": 53
  }
 ],
 "byK": {
  "4": {
   "n": 56,
   "points": {
    "rmse": 25.82,
    "coef": [
     1.02
    ],
    "strengthSd": 22.4
   },
   "roster": {
    "rmse": 26.26,
    "coef": [
     1.575
    ],
    "strengthSd": 24.3
   },
   "both": {
    "rmse": 24.91,
    "coef": [
     0.722,
     0.659
    ],
    "strengthSd": 21.5
   }
  },
  "6": {
   "n": 56,
   "points": {
    "rmse": 22.48,
    "coef": [
     1.1
    ],
    "strengthSd": 18.7
   },
   "roster": {
    "rmse": 27.09,
    "coef": [
     1.672
    ],
    "strengthSd": 24.8
   },
   "both": {
    "rmse": 22.22,
    "coef": [
     0.968,
     0.326
    ],
    "strengthSd": 18.4
   }
  },
  "8": {
   "n": 56,
   "points": {
    "rmse": 22.23,
    "coef": [
     1.197
    ],
    "strengthSd": 17.9
   },
   "roster": {
    "rmse": 26.38,
    "coef": [
     1.733
    ],
    "strengthSd": 23.6
   },
   "both": {
    "rmse": 21.16,
    "coef": [
     0.936,
     0.601
    ],
    "strengthSd": 16.7
   }
  },
  "10": {
   "n": 56,
   "points": {
    "rmse": 24.71,
    "coef": [
     1.035
    ],
    "strengthSd": 19.7
   },
   "roster": {
    "rmse": 26.48,
    "coef": [
     1.835
    ],
    "strengthSd": 23.4
   },
   "both": {
    "rmse": 23.55,
    "coef": [
     0.753,
     0.749
    ],
    "strengthSd": 18.3
   }
  },
  "12": {
   "n": 56,
   "points": {
    "rmse": 24.38,
    "coef": [
     1.035
    ],
    "strengthSd": 19.5
   },
   "roster": {
    "rmse": 29.77,
    "coef": [
     1.647
    ],
    "strengthSd": 26
   },
   "both": {
    "rmse": 24.9,
    "coef": [
     0.891,
     0.368
    ],
    "strengthSd": 19.1
   }
  }
 }
};
