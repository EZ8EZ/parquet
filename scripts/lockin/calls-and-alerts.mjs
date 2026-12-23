#!/usr/bin/env node
/**
 * THE CALL LOG AND THE DEADLINE ALERTS (D171). Run every 10 minutes by
 * .github/workflows/snapshot-lineups.yml, beside the lineup snapshot.
 *
 *   node --import ./scripts/odds/next-loader.mjs scripts/lockin/calls-and-alerts.mjs
 *
 * 1. Builds one roster's board here, with the app's own engine, and appends its calls to
 *    {dir}/<season>/week-NN/roster-<id>.jsonl when they differ from the last line
 *    (lib/lockin/callLog.js grades them later). D254: it used to ask production for them, which
 *    with the keep-warm requests spent most of the free plan's monthly CPU on nobody.
 * 2. When NTFY_TOPIC is set, sends the sticky lock alerts lib/lockin/alerts.js picks to
 *    https://ntfy.sh/<topic>, and keeps what it sent in {dir}/alerts-sent.json so a new run of the
 *    job never repeats one. A lock shared in the app (D195) since the last read is checked first.
 *
 * Env: CALLS_ROSTER (default 6), SNAPSHOT_CALLS_DIR (default snapshots/calls), ENGINE_CACHE_DIR
 * (Sleeper responses kept between rounds; default a temp folder), PARQUET_SHARED_LOCKS_URL (default
 * APP_URL/api/lockin/shared), NTFY_TOPIC (secret; unset = no alerts), NTFY_SERVER (default
 * https://ntfy.sh), APP_URL (default production), BOARD_URL (the alert's tap target, default
 * APP_URL/lockin). Exit 0 on every soft failure: the loop must go on.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { callSnapshot, sameCalls } from "../../lib/lockin/callLog.js";
import { pickAlerts } from "../../lib/lockin/alerts.js";
import { diskCachedFetch } from "./disk-cache.mjs";

const ROSTER = Number(process.env.CALLS_ROSTER || 6);
const APP_URL = (process.env.APP_URL || "https://parquet-ez.vercel.app").replace(/\/$/, "");
const SHARED_URL = (process.env.PARQUET_SHARED_LOCKS_URL ||= `${APP_URL}/api/lockin/shared`);
const CACHE_DIR = process.env.ENGINE_CACHE_DIR || join(tmpdir(), "parquet-engine-cache");
const DIR = process.env.SNAPSHOT_CALLS_DIR || "snapshots/calls";
const NTFY_SERVER = (process.env.NTFY_SERVER || "https://ntfy.sh").replace(/\/$/, "");
const TOPIC = process.env.NTFY_TOPIC || "";
const BOARD_URL = process.env.BOARD_URL || `${APP_URL}/lockin`;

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

/** Alerts minus those for a player whose lock was shared in the app since the board was built. */
export function withoutShared(alerts, entries, rosterId) {
  const locked = new Set((entries || []).filter((e) => Number(e?.rosterId) === Number(rosterId)).map((e) => String(e.playerId)));
  return alerts.filter((a) => !locked.has(a.key.split("|")[0]));
}

async function sharedNow(snap) {
  try {
    const res = await fetch(`${SHARED_URL}?season=${snap.season}&week=${snap.week}&t=${Date.now()}`, { signal: AbortSignal.timeout(10_000) });
    return res.ok ? (await res.json()).entries : [];
  } catch {
    return [];
  }
}

async function main() {
  let snap;
  try {
    // the players list is large and changes slowly; the app keeps it an hour too
    globalThis.fetch = diskCachedFetch(CACHE_DIR, { extra: { "/v1/players/nba": 3600 } });
    const { loadLockDesk } = await import("../../lib/lockin/source.js");
    snap = callSnapshot(await loadLockDesk({ rosterId: ROSTER }));
  } catch (e) {
    // the loop goes on, but the run page says so: a missing package once stopped the log unseen
    return console.log(`::warning title=Call log::board not built, no calls or alerts this round: ${String(e.message).replace(/\s+/g, " ")}`);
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
  const { send: due, sent: next } = pickAlerts(snap, sent, Date.now());
  const delivered = { ...next };
  const send = due.length ? withoutShared(due, await sharedNow(snap), ROSTER) : [];
  // held back, not sent: forget it, so an unshared lock can still alert
  for (const a of due) if (!send.includes(a)) delete delivered[a.key];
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

// imported by its test: run only as a script
if (process.argv[1]?.endsWith("calls-and-alerts.mjs")) {
  main()
    .catch((e) => console.log(`calls-and-alerts: ${e.message}`))
    .finally(() => process.exit(0));
}
