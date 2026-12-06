/**
 * WEEKLY REPORT CARD, THE WORDS (D181). Pure: the loaded week in, the strings and rows the page
 * prints out. Grades are allowed on this page only (D181 overrides D6 here); the copy states what
 * happened and leaves out verdict words.
 */
import { BANDS, letterForRank } from "./grade.js";
import { MISSING } from "./week.js";

const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
/** "+6.2", "−3.1", "even" (under 0.05). */
export const signedPts = (x) => (Math.abs(x) < 0.05 ? "even" : `${x < 0 ? "−" : "+"}${f1(Math.abs(x))}`);
/** 0.843 -> "84%" (floored at 0). */
export const pctText = (share) => `${Math.max(0, Math.round(share * 100))}%`;
const DASH = "—";

/** "1st", "2nd", "3rd", "11th". */
export function ordinal(n) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${s}`;
}

/** How many rosters each letter covers in a field of n: "A 2 · B 3 · C 4 · D 3 · F 2". */
export function bandCounts(n) {
  const counts = new Map(BANDS.map((b) => [b.letter, 0]));
  for (let r = 1; r <= n; r++) counts.set(letterForRank(r, n), counts.get(letterForRank(r, n)) + 1);
  return BANDS.map((b) => `${b.letter} ${counts.get(b.letter)}`).join(" · ");
}

const lockShort = (c) => (c?.lock ? `${signedPts(c.lock.edge)} vs the rule` : `lock calls ${DASH}`);
const benchShort = (c) => (c?.bench ? `kept ${pctText(c.bench.share)}` : `bench ${DASH}`);
const basisNote = (basis) => (basis === "lock" ? "Graded on lock calls only" : basis === "bench" ? "Graded on bench left only" : null);

/** The gap between the lineup copy the replay read and the official week total, as a chip label (|gap| >= 0.5). */
export function copyGapLabel(gap) {
  if (gap == null || Math.abs(gap) < 0.5) return null;
  return `Copy ${gap < 0 ? "short of" : "over"} final by ${f1(Math.abs(gap))}`;
}

/**
 * data: loadReportCard's result (status "ok"); meRosterId: the viewer's roster or null;
 * nameOf(rosterId) -> team name. -> { week, n, hero | null, rows, counts }
 */
export function reportView(data, { meRosterId = null, nameOf = (id) => `Roster ${id}` } = {}) {
  const comp = new Map((data.components || []).map((c) => [c.rosterId, c]));
  const g = data.graded;
  const rows = g.rows.map((r) => {
    const c = comp.get(r.rosterId);
    return {
      rosterId: r.rosterId,
      name: nameOf(r.rosterId),
      mine: meRosterId != null && Number(meRosterId) === r.rosterId,
      rank: r.overall?.rank ?? null,
      letter: r.overall?.letter ?? DASH,
      lockLetter: r.lock?.letter ?? DASH,
      benchLetter: r.bench?.letter ?? DASH,
      meta: `${lockShort(c)} · ${benchShort(c)}`,
      basis: basisNote(r.overall?.basis),
      copyGap: copyGapLabel(c?.copyGap),
    };
  });
  const mine = rows.find((r) => r.mine) ?? null;
  let hero = null;
  if (mine) {
    const r = g.rows.find((x) => x.rosterId === mine.rosterId);
    const c = comp.get(mine.rosterId);
    hero = {
      ...mine,
      place: r.overall ? `${ordinal(r.overall.rank)} of ${r.overall.n}` : null,
      lock: c?.lock ? { letter: r.lock.letter, text: `${signedPts(c.lock.edge)} vs rule`, sub: `Banked ${f1(c.lock.banked)}, the rule ${f1(c.lock.modelBanked)}` } : { letter: DASH, text: "No grade", sub: MISSING[c?.lockMissing] ?? "no data" },
      bench: c?.bench ? { letter: r.bench.letter, text: `Kept ${pctText(c.bench.share)}`, sub: `${f1(c.bench.banked)} of ${f1(c.bench.trueMax)} true max` } : { letter: DASH, text: "No grade", sub: MISSING[c?.benchMissing] ?? "no data" },
      line: [c?.lock ? `${signedPts(c.lock.edge)} vs the lock rule` : null, c?.bench ? `kept ${pctText(c.bench.share)} of true max` : null].filter(Boolean).join(" · ") || "No component could be graded this week",
    };
  }
  const withLock = (data.components || []).filter((c) => c.lock).length;
  const withBench = (data.components || []).filter((c) => c.bench).length;
  const gaps = (data.components || []).filter((c) => c.copyGap != null);
  return {
    week: data.week,
    n: g.n,
    hero,
    rows,
    counts: {
      rosters: rows.length,
      withLock,
      withBench,
      copyChecked: gaps.length,
      copyExact: gaps.filter((c) => Math.abs(c.copyGap) < 0.5).length,
      copyMaxGap: gaps.length ? Math.max(...gaps.map((c) => Math.abs(c.copyGap))) : null,
      benchOfficial: (data.components || []).some((c) => c.bench?.source === "official"),
    },
  };
}
