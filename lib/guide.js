/**
 * THE HOW-TO GUIDE (D191, D258): three cards. One practice call to make yourself, how to lock (in
 * Sleeper, then tell Parquet), and a key to the board. Opens once after a visitor picks a team and
 * again from the menu or the header's "?". Concise by rule (docs/DESIGN.md principle 6).
 */
/** Set once the guide has opened by itself; while it is set the guide opens only when asked. */
export const GUIDE_COOKIE = "parquet_guide";

/** The event the header's "?" sends; the guide (in the menu) listens. */
export const GUIDE_EVENT = "parquet:guide";

/**
 * The cards. Locking happens in the Sleeper app; Parquet only advises, and Sleeper's API does not
 * show locks (D168), so the second says how to tell Parquet (D141).
 */
const STEPS = Object.freeze([
  { id: "try", title: "Lock or hold?", line: "One score a week counts per slot. Cal just scored 31.0. He usually scores 24, with 2 games left." },
  { id: "lock", title: "Lock in Sleeper, then tell Parquet", line: "Parquet cannot lock for you or see your locks. One tap here and every number follows." },
  { id: "key", title: "Your board", line: "Decide 5 minutes before his next tip, or before a bench player worth starting tips." },
]);

/**
 * The practice call: a made-up player whose usual game is well under the score on the table. Both
 * answers are told straight, the lucky side included, so it teaches the odds and not a trick.
 */
export const PRACTICE = Object.freeze({
  name: "Cal",
  score: 31,
  usual: 24,
  later: Object.freeze([22.5, 26]),
  beats: "1 in 4",
});

/** What a choice in the practice call led to: { counts, text }. A score never locked is lost; the last game stands. */
export function practiceResult(choice) {
  const { score, later, beats } = PRACTICE;
  const f = (n) => n.toFixed(1);
  if (choice === "lock") return { counts: score, text: `${f(score)} is safe. He then scored ${later.map(f).join(" and ")}. Lock when the score beats what his games left are worth.` };
  if (choice === "hold") return { counts: later.at(-1), text: `${f(score)} is gone; his last game counts. Holding would have beaten it only about ${beats}.` };
  return null;
}

/** Paths the guide never opens on by itself (no team picked yet there). */
const NO_AUTO = ["/teams", "/claim"];

/** The cards in order; the same three for every visitor. */
export function guideSteps() {
  return STEPS;
}

/** Whether the guide opens by itself here: a team is picked, it never opened before, not on the picker. */
export function shouldAutoOpen({ hasTeam, seen, pathname }) {
  if (!hasTeam || seen) return false;
  const path = String(pathname ?? "/").split(/[?#]/)[0] || "/";
  return !NO_AUTO.some((p) => path === p || path.startsWith(`${p}/`));
}

/** Read the guide cookie from a document.cookie string. */
export function guideSeen(cookieString) {
  return String(cookieString ?? "")
    .split(";")
    .some((c) => c.trim().startsWith(`${GUIDE_COOKIE}=`));
}
