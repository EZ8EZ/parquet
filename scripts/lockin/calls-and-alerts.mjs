#!/usr/bin/env node
/**
 * THE CALL LOG AND THE DEADLINE ALERTS (D171). Run every 10 minutes by
 * .github/workflows/snapshot-lineups.yml, beside the lineup snapshot.
 *
 *   node scripts/lockin/calls-and-alerts.mjs
 *
 * 1. Reads one roster's current calls from production (app/api/lockin/calls) and appends them to
 *    {dir}/<season>/week-NN/roster-<id>.jsonl when they differ from the last line
 *    (lib/lockin/callLog.js grades them later).
 * 2. When NTFY_TOPIC is set, sends the sticky lock alerts lib/lockin/alerts.js picks to
 *    https://ntfy.sh/<topic>, and keeps what it sent in {dir}/alerts-sent.json so a new run of the
 *    job never repeats one.
 *
 * Env: APP_URL (the app's address, from the repository variable; unset = skip the call log), CALLS_URL (default APP_URL/api/lockin/calls), CALLS_ROSTER (default 6), SNAPSHOT_CALLS_DIR (default
 * snapshots/calls), NTFY_TOPIC (secret; unset = no alerts), NTFY_SERVER (default https://ntfy.sh),
 * BOARD_URL (the alert's tap target, default APP_URL/lockin). Exit 0 on every soft failure: the loop must go on.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { sameCalls } from "../../lib/lockin/callLog.js";
import { pickAlerts } from "../../lib/lockin/alerts.js";

const ROSTER = Number(process.env.CALLS_ROSTER || 6);
const APP_URL = (process.env.APP_URL || "").replace(/\/$/, "");
const CALLS_URL = process.env.CALLS_URL || (APP_URL ? `${APP_URL}/api/lockin/calls` : "");
const DIR = process.env.SNAPSHOT_CALLS_DIR || "snapshots/calls";
const NTFY_SERVER = (process.env.NTFY_SERVER || "https://ntfy.sh").replace(/\/$/, "");
const TOPIC = process.env.NTFY_TOPIC || "";
const BOARD_URL = process.env.BOARD_URL || (APP_URL ? `${APP_URL}/lockin` : "");

/** The last JSON line of a file, or null. */
export function lastLine(file) {
  if (!existsSync(file)) return null;
  const lines = readFileSync(file, "utf8").trim().split("\n").filter(Boolean);
  try {
    return lines.length ? JSON.parse(lines.at(-1)) : null;
  } catch {
    return null;
  }
}

async function main() {
  if (!CALLS_URL) return console.log("calls: APP_URL is not set (repository variable); skipped");
  let snap;
  try {
    const res = await fetch(`${CALLS_URL}?roster=${ROSTER}`, { signal: AbortSignal.timeout(45_000), headers: { Cookie: `parquet_roster=${ROSTER}` } });
    if (!res.ok) return console.log(`calls: HTTP ${res.status}; skipped`);
    snap = await res.json();
  } catch (e) {
    return console.log(`calls: ${e.message}; skipped`);
  }
  if (!snap?.calls || snap.season == null || snap.week == null) return console.log("calls: no board in season; skipped");
  const file = join(DIR, String(snap.season), `week-${String(snap.week).padStart(2, "0")}`, `roster-${ROSTER}.jsonl`);
  mkdirSync(dirname(file), { recursive: true });
  if (!sameCalls(lastLine(file), snap)) {
    appendFileSync(file, `${JSON.stringify(snap)}\n`);
    console.log(`calls: ${snap.calls.length} recorded for week ${snap.week}`);
  }
  if (!TOPIC) return;
  const ledgerFile = join(DIR, "alerts-sent.json");
  let sent = {};
  try {
    if (existsSync(ledgerFile)) sent = JSON.parse(readFileSync(ledgerFile, "utf8"));
  } catch {
    sent = {};
  }
  const { send, sent: next } = pickAlerts(snap, sent, Date.now());
  const delivered = { ...next };
  for (const a of send) {
    try {
      const res = await fetch(`${NTFY_SERVER}/${encodeURIComponent(TOPIC)}`, { method: "POST", body: a.message, signal: AbortSignal.timeout(15_000), headers: { Title: a.title, Priority: String(a.priority), Tags: "basketball", Click: BOARD_URL } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      console.log(`alert sent: ${a.title}`);
    } catch (e) {
      // not delivered: forget it so the next round tries again
      delete delivered[a.key];
      console.log(`alert failed (${e.message}); will retry`);
    }
  }
  writeFileSync(ledgerFile, `${JSON.stringify(delivered, null, 1)}\n`);
}

main().catch((e) => console.log(`calls-and-alerts: ${e.message}`));
