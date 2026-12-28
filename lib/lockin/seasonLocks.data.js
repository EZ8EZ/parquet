// The owner's locks and weekly finals for 2026-27, read from the Sleeper app's own team and schedule
// screens on 24 Dec 2026 (D270). Sleeper's API has neither. Every score matches that day's box score, every week
// adds up to its final, and weeks 1-6 add up to the official total after week 6 (1220.5).
// Week 8's Reid, Okongwu, Mobley and Suggs were off the screenshot: they are the only scores that make
// its total. Week 10's first five were on the 26 Dec screenshot; Okongwu and Castle are the only scores that
// make the official 209.5. locks are in lineup order: [player id, name, score, date of the game it came from].
// totals: roster id -> the week's final.
export const SEASON_LOCKS = {
  leagueId: "1347007735815766016",
  season: "2026",
  rosterId: 6,
  weeks: {
    1: {
      opponent: 10,
      totals: { 6: 200.5, 10: 176.5 },
      locks: [
        ["1957", "Shai Gilgeous-Alexander", 37.5, "2026-10-20"],
        ["1713", "Dejounte Murray", 28.5, "2026-10-21"],
        ["4760", "Cooper Flagg", 27.5, "2026-10-21"],
        ["2036", "Naz Reid", 30, "2026-10-21"],
        ["2259", "Evan Mobley", 35, "2026-10-24"],
        ["2305", "Jalen Suggs", 16, "2026-10-25"],
        ["2722", "Stephon Castle", 26, "2026-10-24"],
      ],
    },
    2: {
      opponent: 8,
      totals: { 6: 208.5, 8: 198 },
      locks: [
        ["1957", "Shai Gilgeous-Alexander", 21.5, "2026-10-31"],
        ["2722", "Stephon Castle", 24.5, "2026-10-28"],
        ["4760", "Cooper Flagg", 44.5, "2026-10-26"],
        ["2445", "Jabari Smith Jr.", 30, "2026-10-26"],
        ["2136", "Onyeka Okongwu", 34.5, "2026-10-29"],
        ["4862", "Caleb Wilson", 28.5, "2026-10-30"],
        ["2259", "Evan Mobley", 25, "2026-10-31"],
      ],
    },
    3: {
      opponent: 14,
      totals: { 6: 215, 14: 206.5 },
      locks: [
        ["1957", "Shai Gilgeous-Alexander", 41.5, "2026-11-02"],
        ["1713", "Dejounte Murray", 26.5, "2026-11-04"],
        ["4760", "Cooper Flagg", 34, "2026-11-06"],
        ["4862", "Caleb Wilson", 31, "2026-11-02"],
        ["2136", "Onyeka Okongwu", 32, "2026-11-04"],
        ["2036", "Naz Reid", 26, "2026-11-04"],
        ["4882", "Darryn Peterson", 24, "2026-11-08"],
      ],
    },
    4: {
      opponent: 3,
      totals: { 6: 218.5, 3: 144 },
      locks: [
        ["2722", "Stephon Castle", 30.5, "2026-11-13"],
        ["4882", "Darryn Peterson", 29, "2026-11-13"],
        ["4760", "Cooper Flagg", 45, "2026-11-09"],
        ["2036", "Naz Reid", 33.5, "2026-11-09"],
        ["2136", "Onyeka Okongwu", 22.5, "2026-11-13"],
        ["1957", "Shai Gilgeous-Alexander", 31, "2026-11-13"],
        ["2457", "Christian Braun", 27, "2026-11-14"],
      ],
    },
    5: {
      opponent: 5,
      totals: { 6: 212.5, 5: 165 },
      locks: [
        ["2305", "Jalen Suggs", 24.5, "2026-11-18"],
        ["2722", "Stephon Castle", 30.5, "2026-11-19"],
        ["4760", "Cooper Flagg", 35, "2026-11-18"],
        ["2036", "Naz Reid", 37.5, "2026-11-17"],
        ["2445", "Jabari Smith Jr.", 17, "2026-11-20"],
        ["1957", "Shai Gilgeous-Alexander", 34, "2026-11-20"],
        ["4882", "Darryn Peterson", 34, "2026-11-20"],
      ],
    },
    6: {
      opponent: 4,
      totals: { 6: 165.5, 4: 213 },
      locks: [
        ["2305", "Jalen Suggs", 25.5, "2026-11-28"],
        ["4760", "Cooper Flagg", 30.5, "2026-11-24"],
        ["2722", "Stephon Castle", 34, "2026-11-23"],
        ["2136", "Onyeka Okongwu", 21.5, "2026-11-29"],
        ["2036", "Naz Reid", 17, "2026-11-28"],
        ["1957", "Shai Gilgeous-Alexander", 22.5, "2026-11-28"],
        ["4882", "Darryn Peterson", 14.5, "2026-11-29"],
      ],
    },
    7: {
      opponent: 12,
      totals: { 6: 217, 12: 165 },
      locks: [
        ["1957", "Shai Gilgeous-Alexander", 38.5, "2026-12-02"],
        ["4760", "Cooper Flagg", 44.5, "2026-12-02"],
        ["2722", "Stephon Castle", 38, "2026-11-30"],
        ["2036", "Naz Reid", 24, "2026-11-30"],
        ["2136", "Onyeka Okongwu", 28, "2026-12-01"],
        ["4882", "Darryn Peterson", 25.5, "2026-12-01"],
        ["2445", "Jabari Smith Jr.", 18.5, "2026-12-06"],
      ],
    },
    8: {
      opponent: 1,
      totals: { 6: 194.5, 1: 190.5 },
      locks: [
        ["1957", "Shai Gilgeous-Alexander", 23, "2026-12-13"],
        ["2722", "Stephon Castle", 23, "2026-12-13"],
        ["4760", "Cooper Flagg", 32.5, "2026-12-10"],
        ["2036", "Naz Reid", 32.5, "2026-12-07"],
        ["2136", "Onyeka Okongwu", 31, "2026-12-08"],
        ["2259", "Evan Mobley", 30, "2026-12-12"],
        ["2305", "Jalen Suggs", 22.5, "2026-12-12"],
      ],
    },
    9: {
      opponent: 9,
      totals: { 6: 226, 9: 130.5 },
      locks: [
        ["2305", "Jalen Suggs", 36.5, "2026-12-14"],
        ["4871", "Mikel Brown Jr.", 26.5, "2026-12-14"],
        ["4760", "Cooper Flagg", 39.5, "2026-12-14"],
        ["2259", "Evan Mobley", 30.5, "2026-12-16"],
        ["2136", "Onyeka Okongwu", 29, "2026-12-17"],
        ["2722", "Stephon Castle", 33, "2026-12-15"],
        ["2036", "Naz Reid", 31, "2026-12-19"],
      ],
    },
    10: {
      opponent: 13,
      totals: { 6: 209.5, 13: 212.5 },
      locks: [
        ["2305", "Jalen Suggs", 27, "2026-12-21"],
        ["1957", "Shai Gilgeous-Alexander", 38, "2026-12-25"],
        ["4760", "Cooper Flagg", 42.5, "2026-12-23"],
        ["2259", "Evan Mobley", 27, "2026-12-21"],
        ["2036", "Naz Reid", 29.5, "2026-12-21"],
        ["2136", "Onyeka Okongwu", 26, "2026-12-26"],
        ["2722", "Stephon Castle", 19.5, "2026-12-27"],
      ],
    },
  },
};
