#!/usr/bin/env node
// The weekly job's gate (D166): the Numbers file must pass the page's own check or nothing is kept.
import fs from "node:fs";
import { numbersProblem } from "../../lib/numbers/load.js";

const file = process.argv[2];
const problem = numbersProblem(JSON.parse(fs.readFileSync(file, "utf8")));
if (problem) {
  console.error(`numbers file rejected: ${problem}`);
  process.exit(1);
}
console.log("numbers file ok");
