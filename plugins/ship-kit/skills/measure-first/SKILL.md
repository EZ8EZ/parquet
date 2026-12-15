---
name: measure-first
description: Use before changing anything that produces a number people act on - a pricing or scoring model, a ranking, a grade, a projection, a threshold - or when a number "looks wrong". Also use when tempted to fill a missing value with a default. Measure on real data, state who moves, never invent a number.
---

# Measure first

A model change is a claim about the world. Back it with a measurement, or don't ship it.

## Before the change
- **Measure the failure on real data, not a fixture.** Count it: "1,154 of 2,177 priced on a placeholder; 206 real players sorted below them." Name one concrete example a person would recognize.
- **Say who moves.** Run the change against production data and count the records whose output changes. "0 of 260 rostered players changed" is what lets the owner approve the change without fear.
- **Tag each claim:** [certain] means you ran it, [likely] means a strong inference, [guessing] means you're filling a gap. If you didn't run it, don't report it as run.

## Rules
- **No placeholder numbers.** A missing input becomes "unknown/unranked" (null plus a flag), never a stand-in value that sorts, sums or displays like a real one. Then check every consumer renders the null (no "#null", no NaN).
- **Ship every measurement with its n, method and caveats** (window, sample, confounds, what would change the answer).
- **Fits run offline.** Derive constants in a script and commit the output with the script name, date and n. Nothing is fitted at request time.
- **When the rules change, re-grade the past.** Version the rules in a ledger, so old results can be replayed under each version and shown next to what was decided.
- **Lead with the uncomfortable number.** If the data says the owner's own decisions underperform the rule, that is the first line of the report.

## After the change
- Add a regression test that pins the measured failure: the unknown item is null and sorts below a real one.
- Write a short decision entry: why, what changed, what did not, and how it was checked.
- Before merge, hand the diff to a read-only reviewer (the `red-team-reviewer` agent), not the author. A separate context finds what the author can't.

## Gotchas
- A "leave-one-out" check matters when your own score is one of the inputs to a consensus. Otherwise you are grading yourself.
- Production caches lag the data. A stale number minutes after a data refresh is usually the cache, not the model. Re-request before you debug.
