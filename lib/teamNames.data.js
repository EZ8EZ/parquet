/**
 * EVERY TEAM NAME THE LEAGUE HAS USED, WITH ITS SHORTHAND AND ITS MANAGER (D207).
 * Supplied by the league's owner on 7 Dec 2026, one name at a time. `name` is the name as
 * Sleeper shows it that season (a team with no name is "Team <handle>"); `short` is what
 * a story calls the team after its first mention (equal to `name` when there is no
 * shorthand); `manager` is what the league calls the person running it.
 */
export const TEAM_NAMES = [
  { rosterId: 1, seasons: ["2022", "2023", "2024", "2025", "2026"], name: "Team mjrooney20", short: "mjrooney20", manager: "Roon" },
  { rosterId: 2, seasons: ["2022", "2023", "2024", "2025"], name: "Team yagevlevi", short: "yagevlevi", manager: "Yag" },
  { rosterId: 2, seasons: ["2026"], name: "Team yagev", short: "yagev", manager: "Yag" },
  { rosterId: 3, seasons: ["2022", "2023"], name: "Lowry Expectations", short: "Lowry Expectations", manager: "Maxito" },
  { rosterId: 3, seasons: ["2024"], name: "ChetGPT", short: "ChetGPT", manager: "Maxito" },
  { rosterId: 3, seasons: ["2025", "2026"], name: "6-Month Plan", short: "6-Month Plan", manager: "Maxito" },
  { rosterId: 4, seasons: ["2022", "2023", "2024", "2025", "2026"], name: "Flick the Clint", short: "Flick the Clint", manager: "Kapur" },
  { rosterId: 5, seasons: ["2022"], name: "Sharpe Objects", short: "Sharpe Objects", manager: "Vood" },
  { rosterId: 5, seasons: ["2023", "2024", "2025", "2026"], name: "Jalen Squadron", short: "Jalen Squadron", manager: "Vood" },
  { rosterId: 6, seasons: ["2022", "2023", "2024", "2025", "2026"], name: "5-Year Plan", short: "5-Year Plan", manager: "EZ" },
  { rosterId: 7, seasons: ["2022", "2023"], name: "Big ole Giddies", short: "Big ole Giddies", manager: "Aids" },
  { rosterId: 7, seasons: ["2024", "2025", "2026"], name: "The Terror Twins", short: "Terror Twins", manager: "Aids" },
  { rosterId: 8, seasons: ["2022", "2023", "2024", "2025"], name: "Team nathang21", short: "nathang21", manager: "Natey" },
  { rosterId: 8, seasons: ["2026"], name: "Boozer Cruise", short: "Boozer Cruise", manager: "Natey" },
  { rosterId: 9, seasons: ["2022", "2023", "2024", "2025", "2026"], name: "Team zachgoldy", short: "zachgoldy", manager: "Zach" },
  { rosterId: 10, seasons: ["2022"], name: "Team jcooke001", short: "jcooke001", manager: "Cooke" },
  { rosterId: 10, seasons: ["2023", "2024"], name: "AD2 Games Played", short: "AD 2 GP", manager: "Cooke" },
  { rosterId: 10, seasons: ["2025", "2026"], name: "Giddler on the Roof", short: "Giddler", manager: "Cooke" },
  { rosterId: 11, seasons: ["2022", "2023", "2024"], name: "Team NSLKB", short: "NSLKB", manager: "DTKB" },
  { rosterId: 11, seasons: ["2025"], name: "Team kdewitt4", short: "kdewitt4", manager: "DeWitt" },
  { rosterId: 11, seasons: ["2026"], name: "The Jeroman Empire", short: "Jeroman Empire", manager: "DeWitt" },
  { rosterId: 12, seasons: ["2022", "2023"], name: "Team hrou", short: "hrou", manager: "Hen" },
  { rosterId: 12, seasons: ["2024", "2025"], name: "Old Man Ball", short: "Old Man Ball", manager: "Hen" },
  { rosterId: 12, seasons: ["2026"], name: "Nate Ament Truther", short: "Nate Ament Truther", manager: "Hen" },
  { rosterId: 13, seasons: ["2022"], name: "Team lucito34", short: "lucito34", manager: "Lucas" },
  { rosterId: 13, seasons: ["2023", "2024", "2025"], name: "eddie house", short: "eddie house", manager: "Lucas" },
  { rosterId: 13, seasons: ["2026"], name: "PF / C", short: "PF / C", manager: "Lucas" },
  { rosterId: 14, seasons: ["2022"], name: "Wembanyama Dreamin’", short: "Wemby Dreamin’", manager: "JWay" },
  { rosterId: 14, seasons: ["2023", "2024", "2025", "2026"], name: "Sweet Home Wembanyama", short: "Sweet Home", manager: "JWay" },
];

/**
 * The manager of a roster in a season, or null when the directory has no entry. Pass the
 * team name the app resolved for that season to require that it matches too, so another
 * league (the test fixture, a future league) never borrows these managers.
 */
export function managerAt(season, rosterId, expectName, names = TEAM_NAMES) {
  const t = names.find((x) => x.rosterId === rosterId && x.seasons.includes(String(season)));
  if (!t || (expectName != null && t.name !== expectName)) return null;
  return t.manager;
}
