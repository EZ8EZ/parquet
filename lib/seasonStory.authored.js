/**
 * THE SEASON STORIES, NARRATED (D207). One chapter per finished season, written from the
 * league's own record: standings, the bracket, banked weekly scores, every trade, the
 * draft lottery and the rookie draft. The generated story (seasonStory.js) states facts;
 * these tell them, and choose what to leave out.
 *
 * A story is shown only while the record still agrees with it: `leagueId` is the season's
 * league, and `champion` and `runnerUp` are the roster ids it was written against, and
 * `loadSeasonStories` falls back to the generated story if the bracket ever says otherwise.
 *
 * Names. Every team goes by the name it carried THAT season, from Sleeper's own snapshot
 * of that season's league. A team with no name is "Team <handle>", as Sleeper shows it:
 * the full name on its first mention in a chapter, the bare handle after. So Boozer
 * Cruise is Team nathang21 in 2022-2025 and NSLKB's old roster is Team kdewitt4 in 2025.
 *
 * The lottery. The six teams that miss the playoffs enter. The three worst records get
 * 20% each, the next two 15% each, the sixth 10%. One season may have been seeded by
 * true max PF kept by hand instead of record, so a chapter only states odds that come out
 * the same either way (2022's worst team, 2024's fourth-worst); everything else is told
 * by record position, which is a fact.
 *
 * One detail is not in the record: the 2024 No. 1 pick (Clingan) was an autopick because
 * Team yagevlevi's manager, Yag, was hiking in Yosemite without signal. The league's
 * owner supplied it.
 *
 * Shorthands and manager names come from lib/teamNames.data.js (the owner's list).
 *
 * Length: no limit is enforced. Chapters run four or five paragraphs, about 210-330 words;
 * the generated fallback runs about 100.
 */
export const AUTHORED_STORIES = {
  2022: {
    leagueId: "882658029521240064",
    champion: 4,
    runnerUp: 8,
    title: "The Curry Gambit",
    paragraphs: [
      "Every dynasty has a first day. This one began in October 2022 with fourteen empty rosters and a startup draft, and Team zachgoldy wasted no time: Nikola Jokić, first overall. Flick the Clint answered at No. 2 with Luka Dončić, and the race was on.",
      "Flick the Clint never looked back. Eleven wins in the first twelve weeks, twelve in a row at one stretch, and a 13-4 regular season that finished 2.5 points ahead of Team nathang21 in total scoring. And still Kapur wasn't satisfied. On February 5, with the deadline closing in, Flick the Clint shipped out Tyrese Maxey, Trey Murphy III, Jalen Williams and a future first for one man: Stephen Curry. All in.",
      "At the other end, Wembanyama Dreamin’ and the 5-Year Plan each limped home at 2-15. Wemby Dreamin’ dropped eleven straight and finished dead last, and all it bought was a one-in-five shot at the first pick, and at the player its name was dreaming of.",
      "The playoffs went to script. Flick the Clint handled zachgoldy, then Team NSLKB, 196.5 to 176.5. Across the bracket, nathang21 survived Team jcooke001 by three and a half points to reach the final. There, Flick the Clint put up 222 to 197. The first champion in league history was the one who had bet the house in February. Kapur's Curry gambit paid.",
    ],
  },
  2023: {
    leagueId: "939559419015180288",
    champion: 10,
    runnerUp: 5,
    title: "The Fire Sale and the Fourth Seed",
    paragraphs: [
      "The summer opened with a deal Sleeper couldn't even process. On July 3, Team NSLKB, the 5-Year Plan and Big ole Giddies built a three-team trade by hand. Devin Booker went to the 5-Year Plan, Klay Thompson to Big ole Giddies, and NSLKB walked away with Jordan Poole, Deandre Ayton and four first-round picks.",
      "Then the lottery delivered the dream. Wembanyama Dreamin’ turned its one-in-five shot into the first pick, and in October the team, now Sweet Home Wembanyama, got its wish: Victor Wembanyama, first overall. Team lucito34 jumped from the fifth-worst record to No. 2 and took Scoot Henderson. The Thompson twins went third and fifth, Amen to Big ole Giddies and Ausar to the 5-Year Plan.",
      "Once the season began, NSLKB tore it all down. Jrue Holiday, Jimmy Butler and finally Kevin Durant, gone by mid-January, and sixteen straight losses on the way to 2-18. Big ole Giddies weren't far behind at 3-16-1, a record that includes one of the strangest nights the league has seen: a 4–4 tie with the 5-Year Plan in week 12.",
      "Up top it was a two-horse race. Team nathang21 reached 14-1, Flick the Clint caught up, and both finished 16-4, Flick the Clint first on points. But two buyers were circling. AD2 Games Played, 6-0 out of the gate, took Butler off NSLKB's hands in December. Jalen Squadron went bigger on January 3, sending Karl-Anthony Towns and Tyrese Maxey to Team zachgoldy for Jokić.",
      "Both bets cashed. Jalen Squadron, only the sixth seed, beat Team mjrooney20 and nathang21 to reach the final. AD 2 GP, seeded fourth, knocked out top-seeded Flick the Clint 204 to 195. The final was a shootout: AD 2 GP 248, Jalen Squadron 222.5. The fourth seed was champion. The regular season's two 16-win teams went home without the title.",
    ],
  },
  2024: {
    leagueId: "1120065345508716544",
    champion: 5,
    runnerUp: 13,
    title: "Eighteen and Two",
    paragraphs: [
      "No season ever moved like this one. Thirty-four trades, the busiest year in league history, and it started with the lottery. Team yagevlevi, third from the bottom, won the first pick and then wasn't there to make it: Yag was hiking in Yosemite with no cell service, and the autopick took Donovan Clingan. Team NSLKB, the worst team in the league at 2-18, slid all the way to No. 4. Minutes into the draft on September 6, the Terror Twins bought that pick back and turned it into Ron Holland. Six weeks later, the 5-Year Plan cashed out the Booker experiment, sending Devin Booker and Alex Caruso to eddie house for Tre Jones and two first-round picks.",
      "Then Jalen Squadron and eddie house left everyone behind. Both stood at 14-1 after fifteen weeks. Twelve straight wins still left eddie house second: Jalen Squadron went 18-2, eddie house 17-3, and nobody else won more than twelve. The Jokić trade from last January was now paying out every week. In week 20, Jalen Squadron put up 263.5, the highest score the league has ever seen.",
      "The basement had its own story. Down there, yagevlevi lost twelve straight on the way to 2-18. The 5-Year Plan started 0-9 and finished 4-16, clearing the decks for a future it was busy collecting.",
      "The bracket delivered the final everyone expected. Jalen Squadron edged AD2 Games Played 205.5 to 196.5. Booker's new team, eddie house, beat Flick the Clint 220 to 187. In the final, the best team all season finished the job, 209.5 to 179. Eighteen and two, and a title to go with it.",
    ],
  },
  2025: {
    leagueId: "1240499656799039488",
    champion: 1,
    runnerUp: 5,
    title: "The Commissioner Takes the Crown",
    paragraphs: [
      "A new face arrived: Team kdewitt4 took over Team NSLKB's old roster. But NSLKB left one last lottery ticket behind. From the fourth-worst record, a 15% shot, that roster's pick jumped to No. 1, and it hadn't been NSLKB's to keep: the 5-Year Plan had pried it loose back in January 2024. The 5-Year Plan took Cooper Flagg, while its own pick, from the second-worst record, slid to sixth. Team yagevlevi, the worst team of all, took Dylan Harper second, then traded him, Brandon Miller and a first in October for Jayson Tatum. Yag was done waiting.",
      "Jalen Squadron picked up right where it left off: fourteen straight wins and another 18-2. But this time the chasers were real. Team mjrooney20 went 15-5. Flick the Clint and yagevlevi went 14-6, a season after yagevlevi's 2-18. The Terror Twins, 3-16-1 two years earlier as Big ole Giddies, made the playoffs at 12-8. At the bottom, the 5-Year Plan scored the fewest points in the league while it waited for Flagg to grow, and Team nathang21 lost thirteen straight to finish 3-17.",
      "The semifinals gave the league its closest knockout game ever: mjrooney20 211, Flick the Clint 210. One point.",
      "That set up the final: Jalen Squadron against Roon, the commissioner. Two seasons, thirty-six wins, a title already in hand. And on the biggest night of the year, Jalen Squadron managed just 152.5, its lowest score of the playoffs. Roon's team scored 212. The machine finally broke down, and the commissioner took the crown.",
    ],
  },
};

/**
 * THE SEASON IN PROGRESS (D214). A season still being played gets a written opening, its
 * offseason: the lottery, the rookie draft and the summer's trades, which no later week can
 * change. The rest of its story ("seven weeks in...") is generated from the standings on
 * every load, so it never goes stale. When the season finishes, the opening stays and the
 * generated ending follows it, until a full chapter is written into AUTHORED_STORIES.
 *
 * Shown only while the record agrees: the same league, and the same first pick.
 *
 * The lottery odds. 2025's six non-playoff teams order differently by record and by true
 * max PF, so the opening states only what holds both ways: Team nathang21 was the worst
 * either way (20%). PF / C's jump is told by record position, which is a fact.
 */
export const AUTHORED_PRELUDES = {
  2026: {
    leagueId: "1347007735815766016",
    firstPick: "Cameron Boozer",
    title: "Year Five",
    paragraphs: [
      "The lottery went to the bottom. Boozer Cruise, 3-17 a year ago as Team nathang21 and the worst team in the league, turned its one-in-five shot into the first pick and took Cameron Boozer in September. PF / C, last season's eddie house, jumped from the sixth-worst record to No. 2 and took AJ Dybantsa. Nate Ament Truther took Nate Ament sixth.",
      "Then the 5-Year Plan, in its fifth season, made four of the first eight picks: Caleb Wilson at 3, Darryn Peterson at 4, Keaton Wagler at 7 and Mikel Brown Jr. at 8. Only No. 4 was its own. No. 7 was Team NSLKB's old pick, part of the same January 2024 deal that had already brought Cooper Flagg. No. 3 came from Sweet Home Wembanyama for Michael Porter Jr., and No. 8 from Team zachgoldy in the Jonathan Kuminga trade.",
      "The 6-Month Plan, 4-16 last season, was the offseason's busiest trader: four deals between August and the end of September, and three first-round picks, Darius Acuff Jr. at 5, Kingston Flemings at 9 and Allen Graves at 13. The first of those deals sent Ja Morant and Team yagevlevi's first to Flick the Clint for Collin Murray-Boyles.",
    ],
  },
};
