import { describe, expect, it } from "vitest";
import { narrated, prelude, seasonFacts, seasonLabel, tellSeason, tradeWeight } from "./seasonStory.js";
import { AUTHORED_PRELUDES, AUTHORED_STORIES } from "./seasonStory.authored.js";

const roster = (rosterId, wins, losses, fpts) => ({ rosterId, settings: { wins, losses, ties: 0, fpts } });
const names = { 1: "Alpha", 2: "Bravo", 3: "Charlie", 4: "Delta" };
const base = {
  season: "2023",
  status: "complete",
  settings: { playoff_week_start: 21, playoff_round_type: 0 },
  rosters: [roster(1, 16, 4, 4100), roster(2, 12, 8, 4200), roster(3, 10, 10, 3900), roster(4, 2, 18, 3000)],
  // semis then final; Charlie beats Bravo in the final, Alpha loses the 3rd-place game
  bracket: [
    { round: 1, team1: 1, team2: 3, winner: 3, loser: 1 },
    { round: 1, team1: 2, team2: 4, winner: 2, loser: 4 },
    { round: 2, placement: 1, team1: 3, team2: 2, winner: 3, loser: 2 },
    { round: 2, placement: 3, team1: 1, team2: 4, winner: 1, loser: 4 },
  ],
  draftBoard: { type: "linear", picks: [{ usedByName: "Delta", playerName: "Victor Wembanyama", wasTraded: false }] },
  maxpf: { regularWeeks: 20, weeks: { 3: [[1, 0, 0, 240], [2, 0, 0, 251]], 22: [[3, 0, 0, 248], [2, 0, 0, 222.5]], 21: [[4, 0, 0, 300]] } },
  trades: [],
  prevSeason: "2022",
  nameAt: (s, rid) => names[rid],
  ownerAt: (s, rid) => (s === "2022" && rid === 4 ? "old" : `o${rid}`),
  playerName: (pid) => ({ 10: "Devin Booker", 11: "Jordan Poole", 12: "Klay Thompson" })[pid] ?? null,
};

describe("seasonLabel", () => {
  it("names the NBA season", () => {
    expect(seasonLabel("2024")).toBe("2024-25");
    expect(seasonLabel("2099")).toBe("2099-00");
  });
});

describe("tellSeason (D203)", () => {
  it("tells a finished season from its facts, in order: arrival, draft, regular season, trades, title, last place", () => {
    const [opening, middle, ending] = tellSeason(seasonFacts(base));
    expect(opening).toBe("Delta arrived, taking over the team Delta had run. The rookie draft opened with Delta taking Victor Wembanyama first overall.");
    expect(middle).toBe("Alpha owned the regular season at 16-4. Bravo scored the most points (4200), 2nd in the standings. The best week belonged to Bravo: 251 in week 3. Nobody made a trade.");
    expect(ending).toBe("Charlie won the title from 3rd place, beating Bravo in the final 248 to 222.5. Alpha, the regular season's best, went out in the semifinals. Delta finished last at 2-18.");
  });

  it("names the headline deal and a multi-team deal, the hand-made one saying so", () => {
    const small = { adds: { 11: 2 }, drops: { 11: 1 }, draftPicks: [], created: 1 };
    const three = {
      adds: { 10: 1, 11: 3, 12: 2 },
      drops: { 10: 3, 11: 1, 12: 3 },
      draftPicks: [{ season: "2023", round: 1, rosterId: 1, previousOwnerId: 1, ownerId: 2 }],
      created: 2,
      recorded: {},
    };
    const big = { adds: { 10: 2, 12: 2, 13: 2, 14: 2, 15: 2, 16: 1 }, drops: { 10: 1, 12: 1, 13: 1, 14: 1, 15: 1, 16: 2 }, draftPicks: [], created: 3 };
    expect(tradeWeight(three)).toBe(2 * 3 + 1.5 + 3);
    const f = seasonFacts({ ...base, trades: [small, three, big] });
    const middle = tellSeason(f)[1];
    expect(middle).toContain("Of 3 trades, the biggest was Alpha sending Devin Booker, Klay Thompson and three more pieces to Bravo for a player.");
    expect(middle).toContain(
      "There was also a three-team deal, made by hand because Sleeper couldn't run trades between three teams yet, that sent Devin Booker to Alpha; Jordan Poole to Charlie; and Klay Thompson and a 2023 1st to Bravo.",
    );
  });

  it("tells the season still being played in the present tense, with no title or final place", () => {
    const paragraphs = tellSeason(seasonFacts({ ...base, status: "in_season", bracket: [] }));
    expect(paragraphs.join(" ")).toContain("So far, the lead belongs to Alpha at 16-4.");
    expect(paragraphs.join(" ")).toContain("The most points so far belong to Bravo (4200), and so does the best week, 251 in week 3.");
    expect(paragraphs.join(" ")).not.toMatch(/title|finished last|Nobody made a trade/);
  });

  it("counts the weeks played, names last season's finalists as they stand, and the team in last (D214)", () => {
    const f = seasonFacts({
      ...base,
      status: "in_season",
      bracket: [],
      settings: { last_scored_leg: 7 },
      rosters: [roster(1, 6, 1, 1400), roster(2, 6, 1, 1300), roster(3, 2, 5, 1450), roster(4, 1, 6, 900)],
      maxpf: { regularWeeks: 20, weeks: { 7: [[3, 0, 0, 223], [1, 0, 0, 200]] } },
      prevResult: { championRosterId: 2, runnerUpRosterId: 3 },
    });
    const [opening, live] = tellSeason(f);
    expect(opening).toMatch(/^Delta arrived/);
    expect(live).toBe(
      "Seven weeks in, Alpha and Bravo share the best record at 6-1, Alpha ahead on points. The most points so far belong to Charlie (1450), and so does the best week, 223 in week 7. Last season's champion, Bravo, is 6-1, 2nd. Last season's runner-up, Charlie, is 2-5, 3rd. Last place belongs to Delta at 1-6.",
    );
    // a written opening tells the draft and the summer, so the generated one steps aside
    expect(tellSeason(f, { opening: false })).toEqual([live]);
    const both = seasonFacts({ ...base, status: "in_season", bracket: [], settings: { last_scored_leg: 1 }, rosters: [roster(1, 1, 0, 200), roster(2, 0, 1, 150), roster(3, 0, 1, 140), roster(4, 0, 1, 100)], maxpf: null, prevResult: { championRosterId: 2, runnerUpRosterId: 3 } });
    expect(tellSeason(both).at(-1)).toBe("One week in, the lead belongs to Alpha at 1-0, with the most points too (200). Last season's finalists are both 0-1: Bravo, the champion, and Charlie.");
  });

  it("says a startup draft and a top seed that won it all", () => {
    const f = seasonFacts({
      ...base,
      prevSeason: null,
      draftBoard: { type: "snake", picks: [{ usedByName: "Bravo", playerName: "Nikola Jokić" }] },
      bracket: [{ round: 2, placement: 1, team1: 1, team2: 2, winner: 1, loser: 2 }],
    });
    const story = tellSeason(f);
    expect(story[0]).toBe("The league began with a startup draft, and Bravo opened it by taking Nikola Jokić.");
    expect(story.at(-1)).toMatch(/^Alpha turned the best regular season into the title, beating Bravo in the final\./);
  });
});

describe("narrated stories (D207)", () => {
  const stories = { 2024: { leagueId: "L24", champion: 5, runnerUp: 13, title: "Eighteen and Two", paragraphs: ["One.", "Two."] } };
  const facts = { season: "2024", finished: true, champion: { rosterId: 5 }, runnerUpRosterId: 13 };
  it("tells the written chapter while the record agrees with it", () => {
    expect(narrated(facts, "L24", stories)).toEqual({ title: "Eighteen and Two", narrated: true, paragraphs: ["One.", "Two."] });
  });
  it("falls back when the league, champion or runner-up differ, or the season is live", () => {
    expect(narrated(facts, "other", stories)).toBeNull();
    expect(narrated({ ...facts, champion: { rosterId: 6 } }, "L24", stories)).toBeNull();
    expect(narrated({ ...facts, runnerUpRosterId: 1 }, "L24", stories)).toBeNull();
    expect(narrated({ ...facts, finished: false }, "L24", stories)).toBeNull();
  });
  it("every written chapter names a title and has three to five paragraphs", () => {
    for (const s of Object.values(AUTHORED_STORIES)) {
      expect(s.title).toBeTruthy();
      expect(s.paragraphs.length).toBeGreaterThanOrEqual(3);
      expect(s.paragraphs.length).toBeLessThanOrEqual(5);
      expect(s.leagueId).toMatch(/^\d+$/);
    }
  });
});

describe("written openings of a season in progress (D214)", () => {
  const preludes = { 2026: { leagueId: "L26", firstPick: "Cameron Boozer", title: "Year Five", paragraphs: ["One."] } };
  const facts = { season: "2026", finished: false, firstPick: { player: "Cameron Boozer" } };
  it("tells the opening while the league and the first pick agree", () => {
    expect(prelude(facts, "L26", preludes)).toEqual({ title: "Year Five", paragraphs: ["One."] });
    expect(prelude(facts, "other", preludes)).toBeNull();
    expect(prelude({ ...facts, firstPick: { player: "AJ Dybantsa" } }, "L26", preludes)).toBeNull();
    expect(prelude({ ...facts, season: "2027" }, "L26", preludes)).toBeNull();
  });
  it("every written opening names its league, first pick and title", () => {
    for (const p of Object.values(AUTHORED_PRELUDES)) {
      expect(p.leagueId).toMatch(/^\d+$/);
      expect(p.firstPick).toBeTruthy();
      expect(p.title).toBeTruthy();
      expect(p.paragraphs.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("seasonScene (D211)", async () => {
  const { seasonScene } = await import("./seasonStory.js");
  const team = (rid, at = "2025") => ({ rosterId: rid, name: `T${rid}@${at}` });
  const facts = { season: "2025", finished: true, champion: { rosterId: 1 }, runnerUpRosterId: 5, finalScore: { winner: 212, loser: 152.5 }, firstPick: { player: "Cooper Flagg", usedByRoster: 6, originalRoster: 11 } };
  const odds = { seasons: { 2024: { regularWeeks: 2, weeks: [[], [], [[11, 1, 0.15]]] } } };
  it("draws the final, and the first pick with its odds and its first owner as of the season before", () => {
    const s = seasonScene(facts, { move: { kind: "first-pick", caption: "The jump" } }, { team }, odds);
    expect(s.final).toMatchObject({ winner: { name: "T1@2025" }, loser: { name: "T5@2025" }, score: { winner: 212 } });
    expect(s.move).toMatchObject({ player: "Cooper Flagg", team: { name: "T6@2025" }, from: { name: "T11@2024" }, chance: 0.15 });
  });
  it("draws a trade from the record, and nothing for an unfinished season or a missing transaction", () => {
    const trades = [{ transactionId: "t1", adds: { p1: 4 }, draftPicks: [{ season: "2024", round: 1, ownerId: 5, previousOwnerId: 4 }] }];
    const s = seasonScene({ ...facts, finalScore: null }, { move: { kind: "trade", transactionId: "t1", caption: "All in" } }, { team, trades, playerName: () => "Stephen Curry" }, odds);
    expect(s.final).toBeNull();
    expect(s.move.sides.map((x) => [x.name, x.assets])).toEqual([["T4@2025", ["Stephen Curry"]], ["T5@2025", ["a 2024 1st"]]]);
    expect(seasonScene({ ...facts, finalScore: null }, { move: { kind: "trade", transactionId: "zz" } }, { team, trades }, odds)).toBeNull();
    expect(seasonScene({ ...facts, finished: false }, null, { team }, odds)).toBeNull();
  });
});
