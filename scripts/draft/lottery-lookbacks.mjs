// Lottery odds at every week of each finished season (D210): writes lib/draft/lotteryOdds.data.js.
// Banked points come from the true max record (lib/maxpf/trueMaxPf.data.js); Sleeper's matchups
// endpoint is read for pairings only (D190), never scores. Usage: node scripts/draft/lottery-lookbacks.mjs [--check]
import { writeFileSync } from "node:fs";
import { TRUE_MAX_PF } from "../../lib/maxpf/trueMaxPf.data.js";
import { oddsAfter, recordThrough, worstFirst } from "../../lib/draft/odds.js";
import {
  firstPickOdds,
  LOTTERY_TEAMS,
  MAXPF_SEEDED,
} from "../../lib/draft/lottery.js";

const API = "https://api.sleeper.app/v1";
const get = async (p) => {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(`${API}${p}`, {
        signal: AbortSignal.timeout(20_000),
      });
      if (r.ok) return r.json();
    } catch {}
    await new Promise((res) => setTimeout(res, 1000 * (i + 1)));
  }
  throw new Error(`fetch failed: ${p}`);
};
const r3 = (x) => Math.round(x * 1000) / 1000;

const seasons = {};
for (const [season, s] of Object.entries(TRUE_MAX_PF.seasons)) {
  const R = s.regularWeeks;
  const complete = Array.from({ length: R }, (_, i) => String(i + 1)).every(
    (w) => s.weeks[w]?.every((row) => row[3] != null),
  );
  if (!complete) continue; // a season in progress, or one whose banked weeks are not all known
  const [league, rosters] = await Promise.all([
    get(`/league/${s.leagueId}`),
    get(`/league/${s.leagueId}/rosters`),
  ]);
  if (Number(league.settings.playoff_teams) !== 8)
    throw new Error(
      `${season}: ${league.settings.playoff_teams} playoff teams`,
    );
  const rids = rosters.map((r) => r.roster_id).sort((a, b) => a - b);
  const scores = new Map();
  const pairs = new Map();
  for (let w = 1; w <= R; w++) {
    scores.set(w, new Map(s.weeks[String(w)].map((row) => [row[0], row[3]])));
    const m = await get(`/league/${s.leagueId}/matchups/${w}`);
    const by = new Map();
    for (const x of m)
      if (x.matchup_id != null)
        by.set(x.matchup_id, [...(by.get(x.matchup_id) || []), x.roster_id]);
    pairs.set(
      w,
      [...by.values()].filter((p) => p.length === 2),
    );
  }
  // the rebuilt record must match Sleeper's final one, or the banked column can't stand in for it
  const rec = recordThrough(
    rids,
    scores,
    pairs,
    Array.from({ length: R }, (_, i) => i + 1),
  );
  const off = rosters.filter(
    (r) =>
      rec.get(r.roster_id).wins !==
      r.settings.wins + 0.5 * (r.settings.ties || 0),
  );
  // the final standings are Sleeper's own record (wins, then points), not the rebuilt one
  const official = worstFirst(
    new Map(
      rosters.map((r) => [
        r.roster_id,
        {
          wins: r.settings.wins + 0.5 * (r.settings.ties || 0),
          pf: r.settings.fpts + (r.settings.fpts_decimal || 0) / 100,
        },
      ]),
    ),
  );
  const rebuilt = worstFirst(rec);
  const lotteryChanged = official.slice(0, 6).some((r, i) => rebuilt[i] !== r);
  // D215: a max-PF season keeps the same six lottery teams but seeds them by true max PF, lowest first
  if (MAXPF_SEEDED.has(season)) {
    const max = new Map(rids.map((r) => [r, 0]));
    for (let w = 1; w <= R; w++)
      for (const row of s.weeks[String(w)])
        max.set(row[0], max.get(row[0]) + row[1]);
    const six = official
      .slice(0, LOTTERY_TEAMS)
      .sort((a, b) => max.get(a) - max.get(b));
    official.splice(0, LOTTERY_TEAMS, ...six);
  }
  seasons[season] = {
    R,
    rids,
    scores,
    pairs,
    official,
    lotteryChanged,
    off: off.map(
      (r) =>
        `${r.roster_id}: ${rec.get(r.roster_id).wins} vs ${r.settings.wins}`,
    ),
  };
}

// a week's spread around a team's own level, measured on the other seasons (leave one season out)
const resid = (season) => {
  const v = [];
  for (const [s, x] of Object.entries(seasons)) {
    if (s === season) continue;
    for (const r of x.rids) {
      const ys = [...x.scores.values()].map((m) => m.get(r));
      const mean = ys.reduce((a, b) => a + b, 0) / ys.length;
      for (const y of ys) v.push(y - mean);
    }
  }
  return Math.sqrt(v.reduce((a, b) => a + b * b, 0) / v.length);
};

const out = {};
const brier = { model: 0, base: 0, n: 0 };
for (const [season, x] of Object.entries(seasons)) {
  const sigma = resid(season);
  const final = new Map(
    x.rids.map((r) => [r, { lottery: x.official.indexOf(r) < 6 ? 1 : 0 }]),
  );
  const weeks = [];
  for (let k = 0; k <= x.R; k++) {
    const o =
      k === x.R
        ? new Map(
            x.rids.map((r) => {
              const i = x.official.indexOf(r);
              return [
                r,
                i < 6
                  ? { lottery: 1, first: firstPickOdds(i) }
                  : { lottery: 0, first: 0 },
              ];
            }),
          )
        : oddsAfter({
            ...x,
            regularWeeks: x.R,
            k,
            sigma,
            seed: Number(season) * 100 + k,
          });
    weeks.push(
      x.rids.map((r) => [r, r3(o.get(r).lottery), r3(o.get(r).first)]),
    );
    if (k >= 1 && k < x.R) {
      for (const r of x.rids) {
        const y = final.get(r).lottery;
        brier.model += (o.get(r).lottery - y) ** 2;
        brier.base += (6 / 14 - y) ** 2;
        brier.n++;
      }
    }
  }
  out[season] = {
    regularWeeks: x.R,
    sigma: Math.round(sigma * 10) / 10,
    weeks,
  };
  console.log(
    season,
    `sigma ${sigma.toFixed(1)}`,
    x.off.length
      ? `record differs from Sleeper: ${x.off.join(", ")}`
      : "record matches Sleeper",
    x.lotteryChanged ? "LOTTERY ORDER DIFFERS" : "lottery order matches",
  );
}
console.log(
  `Brier (lottery, weeks 1..R-1): model ${(brier.model / brier.n).toFixed(4)}, base rate ${(brier.base / brier.n).toFixed(4)}, n ${brier.n}`,
);

if (!process.argv.includes("--check")) {
  const head = `// Lottery odds by week (D210): written by scripts/draft/lottery-lookbacks.mjs on ${new Date().toISOString().slice(0, 10)}. Re-run it; do not edit.
// seasons[s].weeks[k]: after k finished regular-season weeks, rows [rosterId, chance of a lottery pick (missing the playoffs), chance of the No. 1 slot].
// k = 0 is the plain base rate (6/14, 1/14); k = regularWeeks is the final standings, exact. Points-only model, sigma fitted leave-one-season-out.\n`;
  writeFileSync(
    "lib/draft/lotteryOdds.data.js",
    `${head}export const LOTTERY_ODDS = ${JSON.stringify({ seasons: out })};\n`,
  );
  console.log("wrote lib/draft/lotteryOdds.data.js");
}
