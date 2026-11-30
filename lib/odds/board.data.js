// The odds board: written by scripts/odds/make-board.mjs (D145, D148). Do not edit by hand; re-run it.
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
      "rows": [
        {
          "rosterId": 6,
          "team": "5-Year Plan",
          "manager": "EZ8",
          "fair": 0.1853,
          "odds": "+450",
          "implied": 0.182
        },
        {
          "rosterId": 7,
          "team": "The Terror Twins",
          "manager": "aidsnuge",
          "fair": 0.1775,
          "odds": "+475",
          "implied": 0.174
        },
        {
          "rosterId": 13,
          "team": "PF / C",
          "manager": "lucito34",
          "fair": 0.1495,
          "odds": "+550",
          "implied": 0.154
        },
        {
          "rosterId": 4,
          "team": "Flick the Clint",
          "manager": "smayan",
          "fair": 0.105,
          "odds": "+900",
          "implied": 0.1
        },
        {
          "rosterId": 14,
          "team": "Sweet Home Wembanyama",
          "manager": "jway27",
          "fair": 0.0767,
          "odds": "+1200",
          "implied": 0.077
        },
        {
          "rosterId": 2,
          "team": "yagev",
          "manager": "yagev",
          "fair": 0.0767,
          "odds": "+1200",
          "implied": 0.077
        },
        {
          "rosterId": 10,
          "team": "Giddler on the Roof",
          "manager": "jcooke001",
          "fair": 0.0688,
          "odds": "+1400",
          "implied": 0.067
        },
        {
          "rosterId": 11,
          "team": "The Jeroman Empire",
          "manager": "kdewitt4",
          "fair": 0.0655,
          "odds": "+1400",
          "implied": 0.067
        },
        {
          "rosterId": 1,
          "team": "mjrooney20",
          "manager": "mjrooney20",
          "fair": 0.0365,
          "odds": "+2500",
          "implied": 0.038
        },
        {
          "rosterId": 5,
          "team": "Jalen Squadron",
          "manager": "vood12",
          "fair": 0.0344,
          "odds": "+2800",
          "implied": 0.034
        },
        {
          "rosterId": 12,
          "team": "Nate Ament Truther",
          "manager": "hrou",
          "fair": 0.0242,
          "odds": "+4000",
          "implied": 0.024
        },
        {
          "rosterId": 8,
          "team": "Boozer Cruise",
          "manager": "nathang21",
          "fair": 0.0001,
          "odds": "+50000",
          "implied": 0.002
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
      "rows": [
        {
          "rosterId": 8,
          "team": "Boozer Cruise",
          "manager": "nathang21",
          "fair": 0.1293,
          "odds": "+650",
          "implied": 0.133
        },
        {
          "rosterId": 3,
          "team": "6-Month Plan",
          "manager": "Maxito1",
          "fair": 0.1242,
          "odds": "+700",
          "implied": 0.125
        },
        {
          "rosterId": 9,
          "team": "zachgoldy",
          "manager": "zachgoldy",
          "fair": 0.1233,
          "odds": "+700",
          "implied": 0.125
        },
        {
          "rosterId": 12,
          "team": "Nate Ament Truther",
          "manager": "hrou",
          "fair": 0.121,
          "odds": "+750",
          "implied": 0.118
        },
        {
          "rosterId": 11,
          "team": "The Jeroman Empire",
          "manager": "kdewitt4",
          "fair": 0.1056,
          "odds": "+800",
          "implied": 0.111
        },
        {
          "rosterId": 2,
          "team": "yagev",
          "manager": "yagev",
          "fair": 0.0945,
          "odds": "+1000",
          "implied": 0.091
        },
        {
          "rosterId": 14,
          "team": "Sweet Home Wembanyama",
          "manager": "jway27",
          "fair": 0.085,
          "odds": "+1100",
          "implied": 0.083
        },
        {
          "rosterId": 13,
          "team": "PF / C",
          "manager": "lucito34",
          "fair": 0.0844,
          "odds": "+1100",
          "implied": 0.083
        },
        {
          "rosterId": 7,
          "team": "The Terror Twins",
          "manager": "aidsnuge",
          "fair": 0.0737,
          "odds": "+1200",
          "implied": 0.077
        },
        {
          "rosterId": 6,
          "team": "5-Year Plan",
          "manager": "EZ8",
          "fair": 0.0593,
          "odds": "+1600",
          "implied": 0.059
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
    "carrySlope": 1.1,
    "strengthSd": 19.1,
    "carryN": 56,
    "weeksPlayed": 6,
    "playoffOdds": {
      "1": 0.458,
      "2": 0.703,
      "3": 0.001,
      "4": 0.938,
      "5": 0.422,
      "6": 0.968,
      "7": 0.937,
      "8": 0.008,
      "9": 0,
      "10": 0.813,
      "11": 0.746,
      "12": 0.326,
      "13": 0.951,
      "14": 0.727
    },
    "unresolvedRuns": 59,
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
    "maxSeasons": 120,
    "pricing": "fair"
  }
};
