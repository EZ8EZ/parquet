/**
 * Deadline alerts to the owner's phone (D171), sent by the snapshot job through ntfy.
 *
 * Every lock-in tool that alerts uses a chat or push channel, not web push, and the trap they
 * name is advice that flips right before tip-off. So the rule is sticky: one alert per DECISION, a
 * player's score up to that player's own next game, however many bench players tip before it. It goes
 * out inside ALERT_WINDOW_MIN of the deadline, for a lock and for giving the spot to someone else (both
 * need a move before a tip). A reversal is sent once, and only when the new call is not marginal and
 * there are more than FLIP_MIN_LEAD_MIN minutes to act. A hold never alerts on its own: doing nothing
 * needs no reminder.
 *
 * When a bench player's tip sets the deadline, a call carries `reuse: { v: "lock"|"reuse", own, by: { id, name },
 * takers }` (callLog.callSnapshot): the verdict, the player's own next tip, and whose tip the deadline is.
 *
 * Pure: snapshot, the sent ledger ({ key: { at, call, deadline, until } }) and the time in,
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
const last = (name) => String(name || "").trim().split(/\s+/).slice(1).join(" ") || String(name || "");

/** The text for one call. `changed`: it replaces an alert that said something else. */
function wording(c, call, tz, changed) {
  const tip = Date.parse(c.deadline);
  const by = clockText(new Date(tip - DECIDE_BUFFER_MIN * 60_000).toISOString(), tz);
  const setter = c.reuse?.by?.name ?? null;
  const tips = `${setter ? `${last(setter)} ` : ""}tips ${clockText(c.deadline, tz)}`;
  const pre = changed ? "Changed: " : "";
  const close = c.conf === "marginal" ? " Close call." : "";
  if (call === "hold") return { title: `${pre}hold ${first(c.name)}`, message: `${pre}hold ${c.name}'s ${one(c.x)} tonight. The board now says holding is worth more (${tips}).` };
  if (call === "sub") return { title: `${pre}${changed ? "start" : "Start"} ${last(setter)} for ${last(c.name)}`, message: `${pre}${changed ? "start" : "Start"} ${setter} in place of ${c.name}'s ${one(c.x)} by ${by} (${tips}).${close}` };
  return { title: `${pre}${changed ? "lock" : "Lock"} ${first(c.name)} at ${one(c.x)}`, message: `${pre}${changed ? "lock" : "Lock"} ${c.name} at ${one(c.x)} by ${by}${setter ? `, or start ${last(setter)}` : ""} (${tips}).${close}` };
}

/** -> { send: [{ key, title, message, priority }], sent } */
export function pickAlerts(snapshot, sent = {}, nowMs = Date.now(), { windowMin = ALERT_WINDOW_MIN, flipLeadMin = FLIP_MIN_LEAD_MIN } = {}) {
  const ledger = Object.fromEntries(Object.entries(sent || {}).filter(([, v]) => v?.deadline && Date.parse(v.until ?? v.deadline) > nowMs - KEEP_MS));
  const send = [];
  const tz = snapshot?.tz || DEFAULT_TZ;
  for (const c of snapshot?.calls || []) {
    const tip = Date.parse(c?.deadline);
    if (!Number.isFinite(tip) || tip <= nowMs) continue;
    if (!(typeof c.x === "number" && c.x > 0)) continue;
    const lead = (tip - nowMs) / 60_000;
    // giving the spot up is logged as a hold; it is an act, so it is told apart here
    const call = c.reuse?.v === "reuse" && c.reuse.by?.name ? "sub" : callOf(c);
    if (!call) continue;
    const until = c.reuse?.own ?? c.deadline;
    // by the moment, not its spelling: the same tip can be written with another offset
    const key = Object.keys(ledger).find((k) => { const [pid, iso, flip] = k.split("|"); return !flip && pid === String(c.pid) && Date.parse(iso) === Date.parse(until); }) ?? `${c.pid}|${until}`;
    const was = ledger[key];
    const entry = { at: new Date(nowMs).toISOString(), call, deadline: c.deadline, until };
    if (!was) {
      if (call === "hold" || lead > windowMin) continue;
      send.push({ key, ...wording(c, call, tz, false), priority: c.conf === "marginal" ? 3 : 4 });
      ledger[key] = entry;
    } else if (was.call !== call && !ledger[`${key}|flip`] && c.conf !== "marginal") {
      // a hold only takes back an alert whose deadline is still ahead: after it, doing nothing is done
      const left = call === "hold" ? (Date.parse(was.deadline) - nowMs) / 60_000 : lead;
      if (!(left > flipLeadMin) || (call !== "hold" && lead > windowMin)) continue;
      send.push({ key: `${key}|flip`, ...wording(c, call, tz, true), priority: 4 });
      ledger[`${key}|flip`] = entry;
    }
  }
  return { send, sent: ledger };
}
