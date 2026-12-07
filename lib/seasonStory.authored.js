/**
 * THE SEASON STORIES, NARRATED (D207). One chapter per finished season, written from the
 * league's own record: standings, the bracket, banked weekly scores, every trade and the
 * rookie draft. The generated story (seasonStory.js) states facts; these tell them, and
 * choose what to leave out.
 *
 * A story is shown only while the record still agrees with it: `leagueId` is the season's
 * league, and `champion` and `runnerUp` are the roster ids it was written against, and
 * `loadSeasonStories` falls back to the generated story if the bracket ever says otherwise.
 *
 * Team names are the ones each team carried THAT season, from Sleeper's own snapshot of
 * that season's league (a team with no team name goes by its owner's handle then), so
 * Boozer Cruise is still nathang21 in 2022-2025 and NSLKB's old roster is kdewitt4 in 2025.
 *
 * One detail is not in the record: the 2024 No. 1 pick (Clingan) was an autopick because
 * yagevlevi was hiking in Yosemite without signal. The league's owner supplied it.
 *
 * Length: no limit is enforced. Each chapter was written to four paragraphs, about
 * 200-270 words; the generated fallback runs about 100.
 */
export const AUTHORED_STORIES = {
  2022: {
    leagueId: "882658029521240064",
    champion: 4,
    runnerUp: 8,
    title: "The Curry Gambit",
    paragraphs: [
      "Every dynasty has a first day. This one began in October 2022 with fourteen empty rosters and a startup draft, and zachgoldy wasted no time: Nikola Jokić, first overall. Flick the Clint answered at No. 2 with Luka Dončić, and the race was on.",
      "Flick never looked back. Eleven wins in the first twelve weeks. Twelve in a row at one stretch. While the league chased, Flick the Clint ran away with the regular season at 13-4, finishing 2.5 points ahead of nathang21 in total scoring. And still it wasn't enough. On February 5, with the deadline closing in, Flick shipped out Tyrese Maxey, Trey Murphy III, Jalen Williams and a future first for one man: Stephen Curry. All in.",
      "At the other end, Wembanyama Dreamin’ and the 5-Year Plan each limped home at 2-15. Wembanyama Dreamin’ dropped eleven straight, finished last, and set up a draft-night date with the very player it had been dreaming of.",
      "The playoffs went to script. Flick handled zachgoldy, then NSLKB, 196.5 to 176.5. nathang21 survived jcooke001 by three and a half points to reach the final. There, Flick put up 222 to 197. The first champion in league history was the one who had bet the house in February. The Curry gambit paid.",
    ],
  },
  2023: {
    leagueId: "939559419015180288",
    champion: 10,
    runnerUp: 5,
    title: "The Fire Sale and the Fourth Seed",
    paragraphs: [
      "The summer opened with a deal Sleeper couldn't even process. On July 3, NSLKB, the 5-Year Plan and Big ole Giddies built a three-team trade by hand. Devin Booker went to the 5-Year Plan, Klay Thompson to Big ole Giddies, and NSLKB walked away with Jordan Poole, Deandre Ayton and four first-round picks. In October, the team that had spent a year as Wembanyama Dreamin’, now Sweet Home Wembanyama, got its wish: Victor Wembanyama, first overall. The Thompson twins went third and fifth, Amen to Big ole Giddies and Ausar to the 5-Year Plan.",
      "Then NSLKB tore it all down. Jrue Holiday, Jimmy Butler and finally Kevin Durant, gone by mid-January, and sixteen straight losses on the way to 2-18. Big ole Giddies weren't far behind at 3-16-1, a record that includes one of the strangest nights the league has seen: a 4–4 tie with the 5-Year Plan in week 12.",
      "Up top it was a two-horse race. nathang21 reached 14-1, Flick the Clint caught up, and both finished 16-4, Flick first on points. But two buyers were circling. AD2 Games Played, 6-0 out of the gate, took Butler off NSLKB's hands in December. Jalen Squadron went bigger on January 3, sending Karl-Anthony Towns and Tyrese Maxey to zachgoldy for Jokić.",
      "Both bets cashed. Jalen Squadron, only the sixth seed, beat mjrooney20 and nathang21 to reach the final. AD2 Games Played, seeded fourth, knocked out top-seeded Flick 204 to 195. The final was a shootout: AD2 Games Played 248, Jalen Squadron 222.5. The fourth seed was champion. The regular season's two 16-win teams went home without the title.",
    ],
  },
  2024: {
    leagueId: "1120065345508716544",
    champion: 5,
    runnerUp: 13,
    title: "Eighteen and Two",
    paragraphs: [
      "No season ever moved like this one. Thirty-four trades, the busiest year in league history, and one of them came minutes into the rookie draft. As the picks began on September 6, the Terror Twins bought back NSLKB's own first-rounder and turned it into Ron Holland at No. 4. yagevlevi had opened the draft with Donovan Clingan, an autopick: its manager was hiking in Yosemite with no cell service. Six weeks later, the 5-Year Plan cashed out the Booker experiment, sending Devin Booker and Alex Caruso to eddie house for Tre Jones and two first-round picks.",
      "Then Jalen Squadron and eddie house left everyone behind. Both stood at 14-1 after fifteen weeks. Twelve straight wins still left eddie house second: Jalen Squadron went 18-2, eddie house 17-3, and nobody else won more than twelve. The Jokić trade from last January was now paying out every week. In week 20, Jalen Squadron put up 263.5, the highest score the league has ever seen.",
      "The basement had its own story. yagevlevi lost twelve straight on the way to 2-18. The 5-Year Plan started 0-9 and finished 4-16, clearing the decks for a future it was busy collecting.",
      "The bracket delivered the final everyone expected. Jalen Squadron edged AD2 Games Played 205.5 to 196.5. Booker's new team, eddie house, beat Flick the Clint 220 to 187. In the final, the best team all season finished the job, 209.5 to 179. Eighteen and two, and a title to go with it.",
    ],
  },
  2025: {
    leagueId: "1240499656799039488",
    champion: 1,
    runnerUp: 5,
    title: "The Commissioner Takes the Crown",
    paragraphs: [
      "A new face arrived: kdewitt4 took over NSLKB's old roster. And a two-year-old trade came due. The first-round pick the 5-Year Plan had pried loose from that roster back in January 2024 landed at No. 1, and the 5-Year Plan took Cooper Flagg. yagevlevi took Dylan Harper second, then traded him, Brandon Miller and a first in October for Jayson Tatum. yagevlevi was done waiting.",
      "Jalen Squadron picked up right where it left off: fourteen straight wins and another 18-2. But this time the chasers were real. mjrooney20 went 15-5. Flick the Clint and yagevlevi went 14-6, a season after yagevlevi's 2-18. The Terror Twins, 3-16-1 two years earlier as Big ole Giddies, made the playoffs at 12-8. At the bottom, the 5-Year Plan scored the fewest points in the league while it waited for Flagg to grow, and nathang21 lost thirteen straight to finish 3-17.",
      "The semifinals gave the league its closest knockout game ever. mjrooney20 211, Flick the Clint 210. One point.",
      "That set up the final: Jalen Squadron against the commissioner. Two seasons, thirty-six wins, a title already in hand. And on the biggest night of the year, Jalen Squadron managed just 152.5, its lowest score of the playoffs. mjrooney20 scored 212. The machine finally broke down, and the commissioner took the crown.",
    ],
  },
};
