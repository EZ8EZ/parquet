/**
 * Does a finished board contradict itself about its unlocked scores? One line per problem, empty when
 * it holds together. Used by the tests and by hand on live boards; the app never calls it.
 */
import { REUSE } from "./reuse.js";

const ms = (iso) => (iso ? Date.parse(iso) : null);

export function reuseProblems(desk) {
  const out = [];
  const actions = desk.whatIf?.plan?.actions || [];
  const timeline = desk.tonight?.timeline || [];
  // every start the page names without an "if", wherever it says it
  const starts = [
    ...timeline.filter((t) => t.kind === "start").map((t) => ({ from: "tonight", id: t.playerId, over: t.replacesPlayerId ?? null, slot: t.slotIndex, at: ms(t.at) })),
    ...actions.filter((a) => a.kind === "start" || (a.kind === "then_start" && !a.conditional)).map((a) => ({ from: `plan ${a.kind}`, id: a.playerId, over: a.replacesPlayerId ?? null, slot: a.slotIndex ?? null, at: ms(a.deadline) })),
  ];
  const cards = (desk.cards || []).filter((c) => c.decision?.kind === "lock_or_hold");
  const nameOf = (id) => desk.cards.find((c) => c.playerId === id)?.name ?? id;
  const usedBy = new Map();
  for (const c of cards) {
    const r = c.reuse;
    const say = (text) => out.push(`${c.name} ${r?.x ?? ""} ${r?.verdict ?? ""}: ${text}`);
    if (!r) {
      say("no reuse on a lock-or-hold card");
      continue;
    }
    if (c.decision.deadline !== r.deadline) say(`card deadline ${c.decision.deadline}, reuse ${r.deadline}`);
    if (r.verdict === "wait") {
      if (r.by || r.takers.length) say("nobody to decide for, but takers are named");
      if (r.deadline !== r.ownDeadline) say("deadline is not the player's own next tip");
    } else {
      if (!r.takers.some((t) => t.playerId === r.by?.playerId)) say("whoever sets the deadline is not a taker");
      if (r.deadline !== r.by?.at) say("deadline is not that player's tip");
      if (r.verdict === "lock" && r.confidence !== "marginal") say("a clear lock has an early deadline");
    }
    const locks = c.lean?.value === "lock";
    if (r.verdict === "lock" && !locks) say(`lean ${c.lean?.value}`);
    if (r.verdict === "reuse" && (locks || c.decision.action !== "hold")) say(`lean ${c.lean?.value}, action ${c.decision.action}`);
    const act = actions.find((a) => a.playerId === c.playerId && ["lock", "hold", "out"].includes(a.kind))?.kind;
    if (act && act !== (locks ? "lock" : "hold")) say(`the plan says ${act}, the card ${c.lean?.value}`);
    if (locks) {
      for (const s of starts) if (s.over === c.playerId) say(`${s.from} starts ${nameOf(s.id)} over them`);
      for (const s of starts) if (s.id === c.playerId) say(`${s.from} starts them elsewhere`);
      for (const t of timeline) if (t.kind === "swap_check" && (t.playerId === c.playerId || t.forPlayerId === c.playerId)) say(`tonight swaps ${nameOf(t.playerId)} for ${nameOf(t.forPlayerId)}`);
      for (const a of actions) if (a.kind === "then_start" && a.replacesPlayerId === c.playerId) say(`the plan later starts ${nameOf(a.playerId)} over them`);
    }
    for (const t of r.takers) {
      if (t.pBeat < REUSE.minBeat || t.pLock < REUSE.minLock) say(`${t.name} has no real shot (${t.pBeat}, ${t.pLock})`);
      const other = starts.find((s) => s.id === t.playerId && !(s.over === c.playerId || s.slot === c.slotIndex) && s.at != null && s.at <= ms(t.at));
      if (other) say(`${t.name} is a taker but ${other.from} starts them elsewhere`);
    }
    if (r.verdict === "reuse") {
      if (usedBy.has(r.by.playerId)) say(`${r.by.name} is also started for ${usedBy.get(r.by.playerId)}`);
      usedBy.set(r.by.playerId, c.name);
    }
  }
  return out;
}
