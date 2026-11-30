/**
 * Next-game availability from the injury listing: the official NBA report's status for that
 * game when there is one (D151, OFFICIAL_LISTING), else Sleeper's. Sleeper's NBA feed uses Out, IR, GTD
 * (game-time decision) and DTD (day-to-day); in this league's snapshots of 2026-11-16 no
 * player was listed Questionable or Doubtful (n=105 listed at 23:16 UTC, n=103 at 01:04 UTC),
 * so those words are handled only for completeness.
 * Uncertain listings replace the player's own play history for his NEXT game with the
 * share of uncertain-listed players who played (LISTED_PLAY_RATE, measured).
 */
export const OUT_RE = /^(out|ir|suspension|suspended|inactive)$/i;
export const UNCERTAIN_RE = /^(gtd|dtd|questionable|doubtful|day[- ]to[- ]day|game[- ]time decision)$/i;

// scratchpad lockin-sequence/injury_outcomes.mjs: listed players whose team's next game started
// after the snapshot and is final; the latest listing before the game counts once.
export const LISTED_PLAY_RATE = Object.freeze({
  value: null,
  n: 0,
  source: "not yet measured",
});

/**
 * lockin-opponent: play probability per team game, logistic on (logit of the 40-row rate,
 * logit of a 3-season recency rate, second night of a back-to-back, missed his last game,
 * missed 3+ of his last 5). Fit on 2025 team games (n=33,023), tested on 2026 (n=6,724):
 * Brier 0.1816 (40-row rate) -> 0.1265. Missed-last-game carries most of it.
 * (scripts/lockin/opponent_avail.mjs, 2026-11-24.) Listings override the next game on top.
 */
export const PLAY_MODEL = Object.freeze({
  beta: [1.589, 0.384, 0.03, -0.164, -2.115, -1.056],
  trainN: 33023,
  testN: 6724,
  brierOld: 0.1816,
  brierNew: 0.1265,
});

const lg = (p) => {
  const q = Math.min(0.995, Math.max(0.005, p));
  return Math.log(q / (1 - q));
};

/**
 * P(plays) for each of `dates` (his remaining team games, ascending), from his completed rows
 * before asOf and his 40-row rate q. Back-to-back from the previous team game (completed or
 * remaining). Recent misses are today's state, applied to every remaining game.
 */
export function playProbabilities({ log, asOf, q, dates }) {
  const prev = log.filter((g) => g.complete === true && g.date < asOf);
  let w = 0;
  let t = 0;
  for (let j = prev.length - 1, k = 0; j >= 0 && k < 250; j--, k++) {
    const ww = Math.pow(0.5, k / 82);
    w += ww;
    t += ww * (prev[j].sp > 0 ? 1 : 0);
  }
  const long = (t + 0.8 * 20) / (w + 20);
  const last = prev[prev.length - 1] || null;
  const missed1 = last && last.sp === 0 ? 1 : 0;
  const missed3of5 = prev.slice(-5).filter((x) => x.sp === 0).length >= 3 ? 1 : 0;
  const b = PLAY_MODEL.beta;
  let before = last ? last.date : null;
  return dates.map((date) => {
    const b2b = before && Date.parse(date) - Date.parse(before) <= 86400000 ? 1 : 0;
    before = date;
    const z = b[0] + b[1] * lg(q) + b[2] * lg(long) + b[3] * b2b + b[4] * missed1 + b[5] * missed3of5;
    return 1 / (1 + Math.exp(-z));
  });
}

/**
 * D151: the official NBA injury report (the 5 PM ET report, 2022-23 to 2024-25, n=70,483 team games
 * of rostered players; scripts/injury/eval-availability.mjs). Share who played by the status for
 * that day's game; a player not listed on a report that covers his team's game plays a little
 * more often than his history says (logistic on logit of PLAY_MODEL). Tested on 2025-26
 * (n=26,577) and 2026-27 (n=4,330): next-game Brier 0.1159 -> 0.0577 and 0.1026 -> 0.0406.
 */
export const OFFICIAL_LISTING = Object.freeze({
  rate: Object.freeze({ out: { value: 0, n: 11878 }, doubtful: { value: 0.025, n: 404 }, questionable: { value: 0.552, n: 3460 }, probable: { value: 0.946, n: 1439 }, available: { value: 0.941, n: 1509 } }),
  unlisted: Object.freeze({ a: 1.125, b: 0.897 }),
  test: Object.freeze({ "2025-26": { n: 26577, brierBefore: 0.1159, brierAfter: 0.0577 }, "2026-27": { n: 4330, brierBefore: 0.1026, brierAfter: 0.0406 } }),
  source: "scripts/injury/eval-availability.mjs, 2026-11-30 (D151)",
});
/** The status string for a player not listed on an official report that covers his game. */
export const OFFICIAL_UNLISTED = "Not on the injury report";
const OFFICIAL_RE = /^(doubtful|questionable|probable|available)$/i;

/** PLAY_MODEL's chance for a player the official report leaves off (D151). */
export function unlistedPlayChance(p) {
  const { a, b } = OFFICIAL_LISTING.unlisted;
  return 1 / (1 + Math.exp(-(a + b * lg(p))));
}

/**
 * -> { assumed, playsNext, rate, adjust } for a listing; rate for a listing with a measured share
 * who played (the official report's statuses, `official: true`); adjust(p) for an official "not listed".
 */
export function availabilityOf(status, rate = LISTED_PLAY_RATE, { official = false } = {}) {
  const s = (status || "").trim();
  if (OUT_RE.test(s)) return { assumed: "listed_out", playsNext: false, rate: null };
  // the measured shares belong to the official report's statuses, not to the same word from Sleeper
  if (official && OFFICIAL_RE.test(s)) {
    const r = OFFICIAL_LISTING.rate[s.toLowerCase()];
    // Probable and Available play about as often as not listed: treated as playing, at their share
    const likely = r.value >= 0.5 && !/questionable/i.test(s);
    return { assumed: likely ? "not_listed_out" : "listed_uncertain", playsNext: likely ? true : null, rate: { value: r.value, n: r.n, official: true } };
  }
  if (s === OFFICIAL_UNLISTED) return { assumed: "not_listed_out", playsNext: true, rate: null, adjust: unlistedPlayChance };
  if (UNCERTAIN_RE.test(s)) return { assumed: "listed_uncertain", playsNext: null, rate: rate.value != null ? { value: rate.value, n: rate.n } : null };
  return { assumed: "not_listed_out", playsNext: true, rate: null };
}

/**
 * Expected value if held under the listing. Uncertain with a measured rate: rate x plays +
 * (1 - rate) x ruled out. Uncertain without one: the plays branch, flagged by `assumed`.
 */
export function heldValueFor(expectedIfHeldPlays, expectedIfHeldOut, av) {
  if (expectedIfHeldPlays == null) return null;
  if (av.assumed === "listed_out") return expectedIfHeldOut;
  if (av.rate) return av.rate.value * expectedIfHeldPlays + (1 - av.rate.value) * expectedIfHeldOut;
  return expectedIfHeldPlays;
}

/**
 * D151: the official report's word on one player's game: his status if listed for `date`, the
 * unlisted marker if the report covers his team's game that day with its list submitted, else
 * null (Sleeper's listing stands). `report` is load.js's officialReport.
 */
export function officialStatusFor(report, { pid, team, date }) {
  if (!report || !date) return null;
  const row = report.rows?.find((r) => r.sleeperId === pid && r.gameDate === date);
  if (row) return row.status;
  if (team && report.teams?.some((t) => t.gameDate === date && t.teamAbbr === team && t.submitted)) return OFFICIAL_UNLISTED;
  return null;
}
