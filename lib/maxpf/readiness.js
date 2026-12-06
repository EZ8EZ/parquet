/**
 * The readiness read on /max-pf (D185): what the measured study (lib/maxpf/readiness.data.js,
 * written offline by scripts/maxpf/readiness.mjs) says, in plain words. Pure; computes nothing
 * from the record. No verdicts (D6): it reports how closely true max rank has gone with finishes,
 * never whether a team is ready.
 */
import { READINESS } from "./readiness.data.js";
import { seasonLabel } from "./view.js";

/** A plain word for the size of a rank correlation. */
export function strength(rho) {
  if (rho == null) return "unknown";
  const a = Math.abs(rho);
  return a < 0.2 ? "little" : a < 0.4 ? "weak" : a < 0.6 ? "moderate" : "strong";
}

const f2 = (x) => (x == null ? "–" : x.toFixed(2));
const pLabel = (p) => (p == null ? "unknown" : p < 0.001 ? "< 0.001" : `${p.toFixed(3)}`);
const ofN = (g) => `${g.playoffs} of ${g.n}`;

/** The read the page prints: three figures, one sentence, one caveat, and the table behind them. */
export function readinessRead(R = READINESS) {
  const { same, early, prev, prevWins } = R;
  const span = (seasons) => `${seasonLabel(seasons[0])} to ${seasonLabel(seasons.at(-1))}`;
  const vsWins = prev.wins.rho <= prevWins.wins.rho ? "no closer than" : "a little closer than";
  const sentence =
    `Last season's true max rank has been a ${strength(prev.wins.rho)} guide to this season's record ` +
    `(ρ ${f2(prev.wins.rho)}, n = ${prev.n}), ${vsWins} last season's wins (${f2(prevWins.wins.rho)}); ` +
    `the first ${R.earlyWeeks} weeks track it more closely (ρ ${f2(early.wins.rho)}, n = ${early.n}).`;
  return {
    measured: R.measured,
    earlyWeeks: R.earlyWeeks,
    sentence,
    caveat: "Rosters change in the offseason, so this season's partial true max is the more direct signal.",
    figures: [
      { key: "prev", label: "Last season", value: f2(prev.wins.rho), sub: `n = ${prev.n}` },
      { key: "early", label: `First ${R.earlyWeeks} weeks`, value: f2(early.wins.rho), sub: `n = ${early.n}` },
      { key: "same", label: "Full season", value: f2(same.wins.rho), sub: `n = ${same.n}` },
    ],
    // playoff rate by true max rank: top 4 vs ranks 5-14, for each predictor
    table: [
      { key: "prev", label: "Last season", top: ofN(prev.top4), rest: ofN(prev.rest), champs: `${prev.top4.champions} of ${prev.top4.champions + prev.rest.champions}` },
      { key: "early", label: `First ${R.earlyWeeks} weeks`, top: ofN(early.top4), rest: ofN(early.rest), champs: `${early.top4.champions} of ${early.top4.champions + early.rest.champions}` },
      { key: "same", label: "Full season", top: ofN(same.top4), rest: ofN(same.rest), champs: `${same.top4.champions} of ${same.top4.champions + same.rest.champions}` },
    ],
    detail: [
      { key: "prev", label: "Last season → this", n: prev.n, seasons: span(prev.seasons), wins: prev.wins, finish: prev.finish, perSeason: prev.perSeasonWins },
      { key: "prevWins", label: "Last season's wins → this (baseline)", n: prevWins.n, seasons: span(prevWins.seasons), wins: prevWins.wins, finish: prevWins.finish, perSeason: prevWins.perSeasonWins },
      { key: "early", label: `First ${R.earlyWeeks} weeks → that season`, n: early.n, seasons: span(early.seasons), wins: early.wins, finish: early.finish, perSeason: early.perSeasonWins },
      { key: "same", label: "Full season → that season", n: same.n, seasons: span(same.seasons), wins: same.wins, finish: same.finish, perSeason: same.perSeasonWins },
    ].map((d) => ({ ...d, winsLine: `ρ ${f2(d.wins.rho)} (95% ${f2(d.wins.ci?.[0])} to ${f2(d.wins.ci?.[1])}, p ${pLabel(d.wins.p)})`, finishLine: `ρ ${f2(d.finish.rho)} (95% ${f2(d.finish.ci?.[0])} to ${f2(d.finish.ci?.[1])}, p ${pLabel(d.finish.p)})` })),
  };
}
