/**
 * THE FILM ROOM, THE WORDS (D181, D261). Pure: the loaded week in, what the page prints out. It
 * states figures and names calls; no letters and no verdict words.
 */
import { MISSING } from "./week.js";
import { weekMoments } from "./film.js";
import { dayLabel } from "../lockin/calendar.js";

export const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
/** "+6.2", "−3.1", "even" (under 0.05). */
export const signedPts = (x) => (Math.abs(x) < 0.05 ? "even" : `${x < 0 ? "−" : "+"}${f1(Math.abs(x))}`);

/** "1st", "2nd", "3rd", "11th". */
export function ordinal(n) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${s}`;
}

/** Competition ranks, higher first: equal values share the better rank (1, 2, 2, 4); null stays null. */
export function ranksOf(values) {
  const ks = values.map((v) => (Number.isFinite(v) ? Math.round(v * 100) : null));
  return ks.map((k) => (k == null ? null : 1 + ks.filter((o) => o != null && o > k).length));
}

/**
 * The result and whether the rule would have changed it, the other side's score as it was.
 * -> { text, tone: "won" | "lost" | "tied", flip: "Following the rule wins it" | ... | null } or null.
 */
export function resultLine(mine, theirs, rule) {
  if (!Number.isFinite(mine) || !Number.isFinite(theirs)) return null;
  const tone = mine > theirs ? "won" : mine < theirs ? "lost" : "tied";
  const word = { won: "Won", lost: "Lost", tied: "Tied" }[tone];
  const flip = !Number.isFinite(rule) ? null : tone !== "won" && rule > theirs ? "The rule's locks would have won it" : tone === "won" && rule < theirs ? "The rule's locks would have lost it" : null;
  return { text: `${word} ${f1(mine)} to ${f1(theirs)}`, tone, flip };
}

/** One slot's sheet, in sentences. whose: "You" or the team's name. */
export function slotStory(s, whose = "You") {
  const out = [];
  if (s.split) {
    const { date, x, k, hold, model, you } = s.split;
    out.push(`${dayLabel(date)}: ${f1(x)} on the table, ${k} game${k === 1 ? "" : "s"} left worth ${f1(hold)} if held. The rule ${model === "lock" ? "locks" : "holds"}; ${whose === "You" ? "you" : whose} ${you === "lock" ? "locked" : "held"}.`);
  }
  if (s.you) out.push(`${whose} banked ${f1(s.you.score)}, the rule ${f1(s.rule.score)}.`);
  else out.push(`Sleeper hides which game was locked, and more than one fits the week. The rule banked ${f1(s.rule.score)}.`);
  return out;
}

/**
 * data: loadReportCard's result (status "ok"); teamId: the roster whose film is shown, or null;
 * meRosterId: the viewer's. -> { week, n, film | null, rows, moments, live } (names are the page's job)
 */
export function reportView(data, { teamId = null, meRosterId = null } = {}) {
  const list = data.components || [];
  const comp = new Map(list.map((c) => [c.rosterId, c]));
  // too few teams have a figure to rank anyone
  const ranked = data.ranked !== false;
  const ranks = ranksOf(list.map((c) => (ranked ? (c.lock?.edge ?? null) : null)));
  const rankOf = new Map(list.map((c, i) => [c.rosterId, ranks[i]]));
  const n = list.filter((c) => c.lock).length;
  const widest = Math.max(1, ...list.map((c) => Math.abs(c.lock?.edge ?? 0)));
  const rows = list
    .map((c) => ({
      rosterId: c.rosterId,
      mine: meRosterId != null && Number(meRosterId) === c.rosterId,
      open: teamId != null && Number(teamId) === c.rosterId,
      rank: rankOf.get(c.rosterId),
      edge: c.lock?.edge ?? null,
      text: c.lock ? signedPts(c.lock.edge) : "—",
      // half the track each way from the middle
      width: c.lock ? Math.round((50 * Math.abs(c.lock.edge)) / widest) : 0,
      why: c.lock ? null : MISSING[c.lockMissing] ?? "no data",
      // the rest of the week has an official total and this roster has none
      fallback: data.officialWeek && c.lock?.source === "live",
    }))
    .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || a.rosterId - b.rosterId);
  const c = teamId != null ? comp.get(Number(teamId)) : null;
  const foe = c?.matchupId != null ? list.find((x) => x.matchupId === c.matchupId && x.rosterId !== c.rosterId) : null;
  const film = c
    ? {
        rosterId: c.rosterId,
        foeId: foe?.rosterId ?? null,
        edge: c.lock?.edge ?? null,
        edgeText: c.lock ? signedPts(c.lock.edge) : "—",
        why: c.lock ? null : MISSING[c.lockMissing] ?? "no data",
        place: rankOf.get(c.rosterId) ? `${ordinal(rankOf.get(c.rosterId))} of ${n}` : null,
        result: resultLine(c.ladder.banked, foe?.ladder.banked, c.ladder.rule),
        ladder: [
          { id: "banked", label: "Banked", value: c.ladder.banked },
          { id: "rule", label: "The lock rule", value: c.ladder.rule },
          { id: "starters", label: "Every lock perfect", value: c.ladder.starterMax },
          { id: "lineup", label: "Perfect lineup too", value: c.ladder.trueMax },
        ].filter((x) => Number.isFinite(x.value)),
        slots: c.film,
        hidden: c.film.filter((s) => !s.you).length,
      }
    : null;
  return {
    week: data.week,
    n,
    ranked,
    film,
    rows,
    moments: weekMoments(list.map((x) => ({ rosterId: x.rosterId, slots: x.film }))),
    // no official total for this film's team: only the slots that were final when the copy was taken count
    live: (c?.lock ? c.lock.source === "official" : data.officialWeek) ? null : { slots: list.reduce((t, x) => t + (x.slots?.counted ?? 0), 0), played: list.reduce((t, x) => t + (x.slots?.played ?? 0), 0) },
  };
}
