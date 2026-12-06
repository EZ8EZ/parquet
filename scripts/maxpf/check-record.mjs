#!/usr/bin/env node
/**
 * The weekly job's gate (D182): a new true max PF record must be well formed and must keep every
 * frozen week of the copy it replaces (only appended weeks and filled null banked values, unless a
 * rebuild moved the epoch). Exit 1 on any problem, so nothing reaches the data branch.
 *
 *   node scripts/maxpf/check-record.mjs <new.json> [<kept.json>]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { recordProblem, frozenChanges } = await import(path.join(ROOT, "lib/maxpf/record.js"));
const { TRUE_MAX_PF } = await import(path.join(ROOT, "lib/maxpf/trueMaxPf.data.js"));

const [next, prevFile] = process.argv.slice(2);
if (!next) {
  console.error("usage: check-record.mjs <new.json> [<kept.json>]");
  process.exit(2);
}
const rec = JSON.parse(fs.readFileSync(next, "utf8"));
const why = recordProblem(rec);
if (why) {
  console.error(`malformed record: ${why}`);
  process.exit(1);
}
const problems = [];
for (const [label, prev] of [["bundled", TRUE_MAX_PF], ["kept", prevFile && fs.existsSync(prevFile) ? JSON.parse(fs.readFileSync(prevFile, "utf8")) : null]]) {
  if (!prev || recordProblem(prev)) continue;
  for (const p of frozenChanges(prev, rec)) problems.push(`${label}: ${p}`);
}
if (problems.length) {
  console.error(`frozen weeks changed:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
const weeks = Object.values(rec.seasons).reduce((t, d) => t + Object.keys(d.weeks).length, 0);
console.log(`record ok: ${Object.keys(rec.seasons).length} seasons from ${rec.genesis}, ${weeks} weeks, built ${rec.builtAt}`);
