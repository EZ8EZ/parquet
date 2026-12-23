/**
 * Live scenarios (D253): the list arithmetic the scenario controls share. Pure and client-safe; the
 * figures themselves come from the engine (./scenarioDesk.js).
 */
import { parseAssume, serialiseAssume } from "./assume.js";

const fin = (x) => typeof x === "number" && Number.isFinite(x);

/** An order-free key for a list of assumptions: the same picks made in any order are one scenario. */
export function scenarioKey(list) {
  return serialiseAssume(list || []).split(",").filter(Boolean).sort().join(",");
}

const same = (a, t) => a.side === t.side && a.slot === t.index;
const pinOf = (pins, t) => (pins || []).find((a) => same(a, t)) ?? null;

/** Whether the score this slot holds can be locked as it stands (tiles from withChoices). */
export const lockable = (t) => (t.value ?? t.banked ?? 0) > 0 && !!t.choices?.options?.some((o) => o.state === "locked");

/** Whether the app itself reads the slot as locked, whatever the viewer has assumed about it. */
export function modelLocked(t) {
  if (t.assumed) return t.assumed === "open" && !!t.contradiction;
  return t.key === "locked";
}

/** Their scores nobody can see the lock state of, and the viewer has not said (Sleeper hides it). */
export function unknownScores(tiles) {
  return (tiles || []).filter((t) => t.side === "theirs" && lockable(t) && !modelLocked(t));
}

/**
 * The full list for a scenario: the viewer's own picks (pins), then, when `fork` is "locked", every
 * unknown opponent score they have not picked themselves counted as locked. A pick always wins, so
 * flipping the fork never erases one. There is no "all playing on" fork: the model already treats
 * those scores as unlocked, so it changed nothing (D253).
 */
export function withFork(pins, unknown, fork) {
  const list = pins || [];
  if (fork !== "locked") return list;
  return [...list, ...(unknown || []).filter((t) => !pinOf(list, t)).map((t) => ({ side: t.side, slot: t.index, state: "locked" }))];
}

/** What one slot counts as in a scenario: { locked, score (typed, or null), pinned }. */
export function slotIn(t, pins, unknown, fork) {
  const pin = pinOf(pins, t);
  if (pin) return { locked: pin.state === "locked", score: pin.score ?? null, pinned: true };
  const forked = fork === "locked" && (unknown || []).some((u) => same({ side: u.side, slot: u.index }, t));
  return { locked: forked || modelLocked(t), score: null, pinned: false };
}

/** The picks after tapping a slot's lock switch. A tap back to what the app already reads drops the pick. */
export function toggleLock(pins, t, unknown, fork) {
  const rest = (pins || []).filter((a) => !same(a, t));
  const was = slotIn(t, pins, unknown, fork);
  const want = !was.locked;
  // a lock he says is real stays on the record: trying him unlocked is its own pick, not an erased mark (D260)
  const said = pinOf(pins, t)?.said;
  if (!said && slotIn(t, rest, unknown, fork).locked === want) return rest;
  return [...rest, { side: t.side, slot: t.index, state: want ? "locked" : "open" }];
}

/** The picks with a slot locked at a score the viewer chose. */
export function lockAt(pins, t, score) {
  return [...(pins || []).filter((a) => !same(a, t)), { side: t.side, slot: t.index, state: "locked", score }];
}

/** The picks with one slot handed back to the app's own reading. */
export const clearPick = (pins, t) => (pins || []).filter((a) => !same(a, t));

/** The picks with every what-if gone; locks the viewer says are real stay (D260). */
export const onlySaid = (list) => (list || []).filter((a) => a.said);

/** A win chance as a whole number, never "100" or "0" for one that is only close to it. */
export function winText(p) {
  const n = Math.round(p * 100);
  return n === 100 && p < 1 ? ">99" : n === 0 && p > 0 ? "<1" : String(n);
}

/** The query the endpoint takes. */
export function scenarioUrl(rosterId, list) {
  return `/api/lockin/scenario?roster=${rosterId}&assume=${scenarioKey(parseAssume(serialiseAssume(list || [])).list)}`;
}

/** "+6 pts", "−4 pts", or null under one point. */
export function deltaText(to, from) {
  if (!fin(to) || !fin(from)) return null;
  const d = Math.round(to * 100) - Math.round(from * 100);
  return d === 0 ? null : `${d > 0 ? "+" : "\u2212"}${Math.abs(d)}`;
}
