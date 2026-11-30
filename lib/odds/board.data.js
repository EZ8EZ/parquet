// The odds board: written by scripts/odds/make-board.mjs (D145). Do not edit by hand; re-run it.
export const ODDS_BOARD = {
  "asOf": "2026-11-30",
  "season": "2026",
  "league": "NSL Fantasy Hoops",
  "afterWeek": 6,
  "sims": 20000,
  "markets": [
    {
      "id": "champion",
      "title": "2026 champion",
      "subtitle": "Who wins the league this season",
      "overround": 1.331,
      "rows": [
        {
          "rosterId": 7,
          "team": "The Terror Twins",
          "manager": "aidsnuge",
          "fair": 0.1971,
          "odds": "+300",
          "implied": 0.25
        },
        {
          "rosterId": 6,
          "team": "5-Year Plan",
          "manager": "EZ8",
          "fair": 0.1924,
          "odds": "+300",
          "implied": 0.25
        },
        {
          "rosterId": 13,
          "team": "PF / C",
          "manager": "lucito34",
          "fair": 0.1684,
          "odds": "+350",
          "implied": 0.222
        },
        {
          "rosterId": 4,
          "team": "Flick the Clint",
          "manager": "smayan",
          "fair": 0.1188,
          "odds": "+550",
          "implied": 0.154
        },
        {
          "rosterId": 14,
          "team": "Sweet Home Wembanyama",
          "manager": "jway27",
          "fair": 0.0752,
          "odds": "+900",
          "implied": 0.1
        },
        {
          "rosterId": 2,
          "team": "yagev",
          "manager": "yagev",
          "fair": 0.0687,
          "odds": "+1000",
          "implied": 0.091
        },
        {
          "rosterId": 10,
          "team": "Giddler on the Roof",
          "manager": "jcooke001",
          "fair": 0.0673,
          "odds": "+1000",
          "implied": 0.091
        },
        {
          "rosterId": 11,
          "team": "The Jeroman Empire",
          "manager": "kdewitt4",
          "fair": 0.0637,
          "odds": "+1000",
          "implied": 0.091
        },
        {
          "rosterId": 1,
          "team": "mjrooney20",
          "manager": "mjrooney20",
          "fair": 0.0207,
          "odds": "+3000",
          "implied": 0.032
        },
        {
          "rosterId": 5,
          "team": "Jalen Squadron",
          "manager": "vood12",
          "fair": 0.0177,
          "odds": "+3500",
          "implied": 0.028
        },
        {
          "rosterId": 12,
          "team": "Nate Ament Truther",
          "manager": "hrou",
          "fair": 0.0103,
          "odds": "+6000",
          "implied": 0.016
        },
        {
          "rosterId": 3,
          "team": "6-Month Plan",
          "manager": "Maxito1",
          "fair": 0,
          "odds": "+50000",
          "implied": 0.002
        },
        {
          "rosterId": 8,
          "team": "Boozer Cruise",
          "manager": "nathang21",
          "fair": 0,
          "odds": "+50000",
          "implied": 0.002
        },
        {
          "rosterId": 9,
          "team": "zachgoldy",
          "manager": "zachgoldy",
          "fair": 0,
          "odds": "+50000",
          "implied": 0.002
        }
      ]
    },
    {
      "id": "last-to-win",
      "title": "Last to win a title",
      "subtitle": "Of the managers who have never won the league, who is the last to win one",
      "overround": 1.299,
      "rows": [
        {
          "rosterId": 9,
          "team": "zachgoldy",
          "manager": "zachgoldy",
          "fair": 0.1286,
          "odds": "+500",
          "implied": 0.167
        },
        {
          "rosterId": 3,
          "team": "6-Month Plan",
          "manager": "Maxito1",
          "fair": 0.127,
          "odds": "+500",
          "implied": 0.167
        },
        {
          "rosterId": 8,
          "team": "Boozer Cruise",
          "manager": "nathang21",
          "fair": 0.1242,
          "odds": "+550",
          "implied": 0.154
        },
        {
          "rosterId": 12,
          "team": "Nate Ament Truther",
          "manager": "hrou",
          "fair": 0.1233,
          "odds": "+550",
          "implied": 0.154
        },
        {
          "rosterId": 11,
          "team": "The Jeroman Empire",
          "manager": "kdewitt4",
          "fair": 0.1048,
          "odds": "+650",
          "implied": 0.133
        },
        {
          "rosterId": 2,
          "team": "yagev",
          "manager": "yagev",
          "fair": 0.0944,
          "odds": "+700",
          "implied": 0.125
        },
        {
          "rosterId": 13,
          "team": "PF / C",
          "manager": "lucito34",
          "fair": 0.0841,
          "odds": "+800",
          "implied": 0.111
        },
        {
          "rosterId": 14,
          "team": "Sweet Home Wembanyama",
          "manager": "jway27",
          "fair": 0.0824,
          "odds": "+800",
          "implied": 0.111
        },
        {
          "rosterId": 7,
          "team": "The Terror Twins",
          "manager": "aidsnuge",
          "fair": 0.0732,
          "odds": "+900",
          "implied": 0.1
        },
        {
          "rosterId": 6,
          "team": "5-Year Plan",
          "manager": "EZ8",
          "fair": 0.0584,
          "odds": "+1200",
          "implied": 0.077
        }
      ]
    }
  ],
  "pastChampions": [
    {
      "season": "2022",
      "team": "Flick the Clint"
    },
    {
      "season": "2023",
      "team": "Giddler on the Roof"
    },
    {
      "season": "2024",
      "team": "Jalen Squadron"
    },
    {
      "season": "2025",
      "team": "mjrooney20"
    }
  ],
  "method": {
    "weeklySigma": 29.8,
    "shrinkToMean": 0.195,
    "weeksPlayed": 6,
    "playoffOdds": {
      "1": 0.348,
      "2": 0.743,
      "3": 0,
      "4": 0.983,
      "5": 0.303,
      "6": 0.995,
      "7": 0.982,
      "8": 0,
      "9": 0,
      "10": 0.872,
      "11": 0.812,
      "12": 0.196,
      "13": 0.989,
      "14": 0.778
    },
    "unresolvedRuns": 64,
    "bracket": [
      [
        1,
        8
      ],
      [
        4,
        5
      ],
      [
        2,
        7
      ],
      [
        3,
        6
      ]
    ],
    "rho": 0.6,
    "alpha": 1.1,
    "blendNow": 0.5,
    "overround": {
      "champion": 1.24,
      "lastToWin": 1.24
    },
    "maxSeasons": 120
  }
};
