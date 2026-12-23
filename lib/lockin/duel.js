/**
 * The matchup, slot against slot (D260): what one side of a row prints. Pure and client-safe.
 * Tiles come from withChoices (assumeView.js), either side.
 */
import { fmt } from "./view.js";

const SUFFIX = /^(jr|sr|ii|iii|iv|v)\.?$/i;

/** The name a row has room for: the surname, without Jr. or III. One-word names stay whole. */
export function surname(name) {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  while (parts.length > 2 && SUFFIX.test(parts.at(-1))) parts.pop();
  return parts.length > 1 ? parts.slice(1).join(" ") : parts[0] ?? "";
}

/**
 * One side of a row -> { name, score, left, mark, faint, words }.
 * score: what the slot holds, or when he plays; left: his games to come; mark: "locked" | "marked"
 * (you said it is locked in Sleeper) | "maybe" (theirs: Sleeper does not show whether it is locked; yours you know) | "whatif" | "reset" |
 * "ineligible" (it counts until his next game but cannot be locked) | "live" | null; typed: the score is one you are trying.
 */
export function duelSide(t) {
  if (!t?.playerId || t.key === "empty") return { name: "Empty", score: "\u2014", left: null, mark: null, faint: true, words: "no player" };
  const held = t.value ?? t.banked ?? null;
  const yet = t.key === "yet" && t.assumedScore == null;
  const score = t.assumedScore != null ? fmt(t.assumedScore) : yet ? (t.side === "mine" && t.text ? t.text : "\u2014") : held == null ? "\u2014" : fmt(held);
  const n = t.gamesLeft;
  const left = n == null ? null : n === 0 ? "done" : `${n} left`;
  // a lock you said is real is a fact; everything else assumed is a what-if
  const marked = !!t.said;
  const mark = marked ? "marked" : t.assumed ? "whatif" : t.key === "locked" ? "locked" : t.key === "unknown" && t.side === "theirs" ? "maybe" : t.key === "reset" ? "reset" : t.key === "benched" ? "ineligible" : t.key === "live" ? "live" : null;
  const state = marked
    ? "locked (you marked it)"
    : t.assumed
      ? `you assumed ${t.assumed === "locked" ? "locked" : "playing on"}`
      : t.aside
        ? t.aside.split(", ").slice(1).join(", ")
        : t.stateLong ?? "";
  return { name: surname(t.name ?? t.playerId), score, left, mark, faint: mark === "reset", typed: t.assumedScore != null, yet, words: state };
}

/** Both sides by slot, in lineup order; a slot only one side has still gets its row. */
export function duelRows(mine, theirs) {
  const by = (l) => new Map((l || []).map((t) => [t.index, t]));
  const a = by(mine);
  const b = by(theirs);
  return [...new Set([...a.keys(), ...b.keys()])].sort((x, y) => x - y).map((i) => ({ index: i, label: a.get(i)?.label ?? b.get(i)?.label ?? "", mine: a.get(i) ?? null, theirs: b.get(i) ?? null }));
}
