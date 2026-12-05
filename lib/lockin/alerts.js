/**
 * Lock-deadline alerts to the owner's phone (D171), sent by the snapshot job through ntfy.
 *
 * Every lock-in tool that alerts uses a chat or push channel, not web push, and the trap they
 * name is advice that flips right before tip-off. So the rule is sticky: one "lock" alert per
 * player and tip-off, inside ALERT_WINDOW_MIN of the tip; a reversal is sent once, and only when
 * the new call is not marginal and there are more than FLIP_MIN_LEAD_MIN minutes to act. A hold
 * call never alerts on its own: doing nothing needs no reminder.
 *
 * Pure: snapshot (callLog.callSnapshot), the sent ledger ({ key: { at, call } }) and the time in,
 * the messages to send and the new ledger out. The script (scripts/lockin/calls-and-alerts.mjs)
 * does the network and the file.
 */
import { callOf } from "./callLog.js";
import { DECIDE_BUFFER_MIN, DEFAULT_TZ, clockText } from "./time.js";

export const ALERT_WINDOW_MIN = 90;
export const FLIP_MIN_LEAD_MIN = 15;
const KEEP_MS = 2 * 24 * 60 * 60_000;

const one = (x) => (Math.round(x * 10) / 10).toFixed(1);
const first = (name) => String(name || "").split(" ")[0] || "him";

/** -> { send: [{ key, title, message, priority }], sent } */
export function pickAlerts(snapshot, sent = {}, nowMs = Date.now(), { windowMin = ALERT_WINDOW_MIN, flipLeadMin = FLIP_MIN_LEAD_MIN } = {}) {
  const ledger = Object.fromEntries(Object.entries(sent || {}).filter(([, v]) => v?.deadline && Date.parse(v.deadline) > nowMs - KEEP_MS));
  const send = [];
  const tz = snapshot?.tz || DEFAULT_TZ;
  for (const c of snapshot?.calls || []) {
    const tip = Date.parse(c?.deadline);
    if (!Number.isFinite(tip) || tip <= nowMs) continue;
    const lead = (tip - nowMs) / 60_000;
    const call = callOf(c);
    const key = `${c.pid}|${c.deadline}`;
    const by = clockText(new Date(tip - DECIDE_BUFFER_MIN * 60_000).toISOString(), tz);
    const tipText = clockText(c.deadline, tz);
    if (call === "lock" && !ledger[key] && lead <= windowMin && typeof c.x === "number" && c.x > 0) {
      const close = c.conf === "marginal" ? " Close call." : "";
      send.push({ key, title: `Lock ${first(c.name)} at ${one(c.x)}`, message: `Lock ${c.name} at ${one(c.x)} by ${by} (tips ${tipText}).${close}`, priority: c.conf === "marginal" ? 3 : 4 });
      ledger[key] = { at: new Date(nowMs).toISOString(), call, deadline: c.deadline };
    } else if (call === "hold" && ledger[key]?.call === "lock" && !ledger[`${key}|flip`] && c.conf !== "marginal" && lead > flipLeadMin) {
      send.push({ key: `${key}|flip`, title: `Changed: hold ${first(c.name)}`, message: `Changed: hold ${c.name}'s ${one(c.x)} tonight. The board now says holding is worth more (tips ${tipText}).`, priority: 4 });
      ledger[`${key}|flip`] = { at: new Date(nowMs).toISOString(), call, deadline: c.deadline };
    }
  }
  return { send, sent: ledger };
}
