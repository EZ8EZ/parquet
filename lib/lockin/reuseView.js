/**
 * "Lock it, or use the spot" for display (card.reuse, from the engine). When a bench player worth starting
 * tips before this player's own next game, the choice is lock now or give the score up, by that tip.
 * Pure: every figure is the engine's, only formatted.
 */
import { fmt, lastName, pct } from "./view.js";
import { DEFAULT_TZ, clockText, dateIn, decideBy, deadlineText } from "./time.js";
import { dayLabel } from "./calendar.js";

const fin = (n) => typeof n === "number" && Number.isFinite(n);
const share = (p) => (fin(p) && p >= 0 && p <= 1 ? p : null);

/** A chance as a figure: 0% or 100% only when it is exactly that, like the marks beside it. */
const chance = (p) => (p > 0 && p < 1 ? `${Math.min(99, Math.max(1, Math.round(p * 100)))}%` : pct(p));

const PASSED = { needed: "used elsewhere", low: "adds little", out: "out" };

/**
 * The card once the tip that set its deadline has gone: back to an ordinary call at the player's own next
 * game, so a board read a minute late never prints a passed clock as the one to beat.
 */
export function afterTip(card, nowMs) {
  const r = card?.reuse;
  const at = Date.parse(r?.by?.at ?? r?.deadline ?? "");
  if (!r || r.verdict === "wait" || !(at <= nowMs) || !(Date.parse(card.decision?.deadline ?? "") <= nowMs)) return card;
  return { ...card, reuse: null, decision: { ...card.decision, deadline: r.ownDeadline ?? null, deadlineBy: null, deadlineReason: null } };
}

/** One quiet line for who was looked at and left out: "Not options: Okongwu +1 (used elsewhere), Brazile (out)". */
export function passedLine(passed) {
  const groups = Object.keys(PASSED).map((k) => [k, (passed || []).filter((p) => p?.name && p.reason === k).map((p) => lastName(p.name))]).filter(([, names]) => names.length).slice(0, 2);
  if (!groups.length) return null;
  const most = groups.length > 1 ? 1 : 2;
  return `Not options: ${groups.map(([k, names]) => `${names.slice(0, most).join(", ")}${names.length > most ? ` +${names.length - most}` : ""} (${PASSED[k]})`).join(", ")}`;
}

const spot = (s) => (!s || /^(bn|bench)$/i.test(s) ? "bench" : s);

/**
 * -> null when there is nothing earlier to decide (no `reuse`, "wait", a lock clear enough that nobody's tip
 * matters, or the tip has gone), and then the card reads as an ordinary lock-or-hold. Else what the row and the panel print.
 */
export function reuseView(card, { tz = DEFAULT_TZ, today = null, nowMs = Date.now() } = {}) {
  const r = card?.reuse;
  if (!r || (r.verdict !== "lock" && r.verdict !== "reuse") || !fin(r.x) || !fin(r.value)) return null;
  const takers = (r.takers || []).filter((t) => t?.playerId && t.name);
  // only `by` sets an earlier deadline. The best odds can be another player's: name and time are always `by`'s
  const setter = r.by?.playerId && r.by.name ? r.by : null;
  if (!takers.length || !setter) return null;
  const at = setter.at ?? null;
  const by = at ? decideBy(at, tz, { today, nowMs }) : null;
  if (!by || by.tipPassed) return null;
  const lead = lastName(setter.name);
  const lock = r.verdict === "lock";
  const close = r.confidence === "marginal";
  const when = by.passed ? "now" : `by ${by.byText}`;
  const say = (iso) => (iso ? deadlineText(iso, tz, today) : null);
  const tonight = (iso) => !!iso && !!today && dateIn(iso, tz) === today;
  // the player the call names comes first, then best odds first
  const options = [...takers].sort((a, b) => (b.playerId === setter.playerId) - (a.playerId === setter.playerId)).map((t) => ({
    playerId: t.playerId,
    name: t.name,
    last: lastName(t.name),
    status: t.status ?? null,
    when: say(t.at),
    // under each face: whose tip comes first is why the best odds are not always the one named
    tip: say(t.at)?.replace(/:00(?= [AP]M)/, "") ?? null,
    first: tonight(t.at) ? "Tonight" : t.at ? dayLabel(dateIn(t.at, tz)) : "Next game",
    games: t.gamesLeft ?? null,
    beat: share(t.pBeat),
    beatPct: share(t.pBeat) == null ? null : chance(t.pBeat),
    lock: share(t.pLock),
    lockPct: share(t.pLock) == null ? null : chance(t.pLock),
    moves: (t.moves || []).filter((m) => m?.name && m.playerId !== card.playerId).map((m) => ({ playerId: m.playerId, last: lastName(m.name), from: spot(m.from), to: spot(m.to) })),
    self: false,
  }));
  // the player's own games left, where the engine says a way back to the spot exists
  const own = r.returns ? card.rivals?.options?.find((o) => o.role === "self") : null;
  if (own && share(own.pBeat) != null)
    options.push({ playerId: card.playerId, name: card.name, last: lastName(card.name), status: card.injury?.status ?? null, when: say(r.ownDeadline), first: null, games: card.gamesLeft ?? null, beat: own.pBeat, beatPct: chance(own.pBeat), tip: null, lock: null, lockPct: null, moves: [], self: true });
  const gap = Math.abs(Math.round((r.value - r.x) * 10) / 10);
  return {
    pick: lock ? "lock" : "sub",
    close,
    confidence: r.confidence ?? null,
    lead,
    leadId: setter.playerId,
    xText: fmt(r.x),
    valueText: fmt(r.value),
    gapText: gap < 0.05 ? "even" : fmt(gap),
    at,
    urgent: by.passed,
    // the panel's heading: a marginal call names the time, not the answer
    title: close ? `Decide ${when}` : lock ? `Lock ${when}` : `Start ${lead} ${when}`,
    // the whole call in one line: "Lock by 6:55 PM, or start Okongwu"
    headline: lock ? `Lock ${when}, or start ${lead}` : `Start ${lead} ${when}, or lock ${fmt(r.x)}`,
    // beside the chip that already says lock or sub out
    line: lock ? `${by.passed ? "Lock now" : `By ${by.byText}`}, or start ${lead}` : `Start ${lead} ${when}`,
    tipLine: `${lead} tips ${clockText(at, tz)}`,
    options,
    passed: passedLine(r.passed),
    win: share(r.winIfLock) == null || share(r.winIfReuse) == null ? null : { lock: r.winIfLock, hold: r.winIfReuse, real: r.winReal !== false },
  };
}
