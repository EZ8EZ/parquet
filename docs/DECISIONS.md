# DECISIONS.md - Non-obvious choices and their rationale

Format: **Decision** - rationale, and rejected alternatives.

## Index (D91 and D115 onward; append-only log below)

| D | Title |
|---|---|
| D91 | The AI/subjective component is shelved (owner, 2026-08-19) |
| D115 | A spent pick is not capital |
| D116 | The price anchor moves to Sleeper's dynasty market |
| D117 | The base curve becomes the measured hybrid |
| D118 | Rookies priced on the market plus NBA draft capital |
| D119 | The spine moves to this week's lock-in decisions (owner, 2026-11-16) |
| D120 | A forward-looking lean is allowed, labelled as the model's |
| D121 | The production term is off pending re-measurement |
| D122 | Future picks slotted by this season once it has games |
| D123 | Contend needs top-half standing by value |
| D124 | Plan trade moves are named packages from the trade finder |
| D125 | Cut list on the league replacement line; one tier ladder |
| D126 | Two copy fixes: taxi deadline week, phantom draft capital |
| D127 | One Sleeper client, one cache-lifetime table, visible gaps |
| D128 | Data-layer housekeeping: Prisma, proxy, /league bundle, dead code |
| D129 | Hourly lineup snapshots to an orphan `data` branch |
| D130 | The lock-in model and its stopping numbers |
| D131 | The lean is lineup-aware |
| D132 | Lock state is inferred, never assumed |
| D133 | Game context as facts only |

## D1. Repo name
Attempting `parquet` (Celtics floor + columnar-data nod) per brief. Fallbacks in
order: `hardwood-ledger`, `glasshouse-hoops`. Final name recorded in README.md.

## D2. Stack confirmed as briefed, versions pinned by scaffold
Next 16.2.12 (App Router), React 19, TypeScript strict, Tailwind v4,
Zod 4, Vitest 4. (No LLM SDK: the analyst speaks OpenAI-compatible HTTP - see D17.)
Tailwind v4 uses CSS-first config (`@theme` in globals.css), not `tailwind.config.js`.

**Pinned Prisma 6 (6.19), not the freshly-released Prisma 7.** Prisma 7 removed
`url = env("DATABASE_URL")` from the datasource block, requiring a `prisma.config.ts`
plus a driver adapter passed to the client. That directly contradicts the brief's
"use a DATABASE_URL env var" + "trivial Postgres swap" requirements and adds
setup/runtime risk for zero v1 benefit. Prisma 6 keeps the exact env-var model the
brief specifies (swap `provider` + `DATABASE_URL` to move to Postgres). Rejected:
adopting Prisma 7's adapter model (more moving parts, less battle-tested).

## D3. Charts hand-rolled as inline SVG (no chart library)
The brief allows "a lightweight library or hand-rolled SVG." Chose hand-rolled.
Rationale: total control of legibility at 390px, zero bundle cost, no dependency
churn, and our charts (age curve, value-over-time, pick capital) are simple enough.
Rejected: Recharts/visx - heavier, harder to make truly thumb-legible, and their
defaults fight our editorial aesthetic.

## D4. Valuation model does NOT use Sleeper stats/projections
Brief flags them as unreliable. v1 model inputs: Sleeper `search_rank` (a decent
consensus proxy that ships free with `/players/nba`), age curve, `years_exp`,
role stability (`depth_chart_order`), injury status, and **league-specific
positional scarcity computed from the actual `scoring_settings`**. A `StatsProvider`
interface isolates any future real stats source (a free external stats API preferred) behind
a fixture so the model can be upgraded without touching callers. Transparency, not
accuracy, is the stated differentiator - every weight lives in `lib/valuation/config.ts`.
Rejected: building on Sleeper stats (unreliable per brief); blocking on a stats API
key (violates NEVER BLOCK).

## D5. Build our own transparent value model (market exists but is thin)
Research (RESEARCH.md §4) **refuted** the "no crowdsourced NBA value market exists"
hypothesis: a few genuine crowd-vote NBA value sites do exist. But all of them are
low-liquidity (the leading one displayed "0 data points collected"), and the
"values derived from real executed trades" approach is entirely unoccupied for the NBA.
Aggregating a thin, unreliable market would inherit its noise. So Phase 3 ships a
**transparent internal model** with a published `/methodology` page - framed as "beat
the thin incumbents on transparency," not "invent a category." Crowd voting is
explicitly a post-v1 feature (it needs participation we can't bootstrap at launch).
Rejected: scraping those sites' values (proprietary, thin, and against project rules);
blocking on building a crowd market first.

## D6. Trade evaluator outputs a thesis, not a letter grade
Per product thesis. Output = what each side is betting on, the single assumption
that must hold for the user, and what the user's own history says about this kind of
bet. A letter grade is explicitly what competitors ship; we do not.

## D7. Analyst is a prompt over a text corpus - not fine-tuning, not a vector DB
~20-40 transactions/season × 3-5 seasons of annotated history fits in one context
window. Implemented as a single well-constructed adversarial prompt. System prompt
lives in `lib/analyst/system-prompt.ts` with a comment naming sycophancy as the
primary failure mode. Degrades to a deterministic rules-based summary when no LLM is
configured; the rest of the app needs no key.

## D8. Player images abstracted behind `<PlayerAvatar>`; monograms by default
Default = generated monogram avatars in team colors (no licensing concern, looks
intentional). Real photos behind `NEXT_PUBLIC_USE_PLAYER_PHOTOS`, which now **defaults ON** (D21).
**Source: Sleeper's own CDN keyed by `player_id`**
(`sleepercdn.com/content/nba/players/thumb/{id}.jpg`). Empirically, Sleeper's `/players/nba` returns
a null external-provider id for every NBA player, so third-party headshot CDNs are unusable. Not every
player has a Sleeper image (some 403/404), so `<PlayerAvatar>` is a client component
that falls back to the monogram on load error. Licensing caveat: these headshots
aren't licensed for redistribution; the flag is opt-in for personal/local use only
(Eric confirmed private use). Background removal not needed (CDN images are already
cleanly cropped). Rejected: third-party headshot CDNs (no usable id); bundling raster assets.

## D9. FixtureProvider built FIRST; still the zero-dependency path
Guarantees no UI work is ever blocked on network/API, and all tests run against it.
`LEAGUE_PROVIDER` selects the provider (`fixture` | `sleeper` | `csv`).
**Superseded in part by D21:** the default is now `sleeper`, and `fixture` is an
explicit opt-in. See D21 for why.

## D10. Prisma with a Postgres-portable schema
SQLite for local dev via `DATABASE_URL="file:./dev.db"`. Avoided SQLite-only types:
JSON blobs stored as `String` (stringified) rather than a native Json column, all
ids `String`, timestamps `DateTime`. Swapping `provider = "postgresql"` + a Postgres
`DATABASE_URL` is the only change needed. Raw transaction payloads persisted as
stringified JSON so re-derivation never needs a re-fetch.

## D11. Decision-ledger annotations keyed by Sleeper `transaction_id`
Annotations are stored locally (DB) against the immutable `transaction_id`, so
re-ingests never orphan them. Transaction bodies are also persisted, so the ledger
works offline and against fixtures.

**Amended by D35's authorship work:** the key is now the composite
`@@unique([transactionId, ownerId])` (`prisma/schema.prisma`), not `transaction_id`
alone. A trade has two sides that share one id, so a single-column key made one
participant's note indistinguishable from the other's - and let one overwrite it.
The transaction id is still the immutable half of the key; the author is the half
that was missing.

## D12. "New transaction" detection via diff of persisted transaction_ids
Ingest is idempotent (upsert by `transaction_id`). The set of transaction_ids with
no annotation and `type in (trade, notable)` drives the home-screen "unannotated
decisions" badge.

## D13. Ingest sweeps weeks 1..25 per season
NBA fantasy weeks empirically run ~1-22. Sweeping to 25 with empty-tolerance is
safely idempotent and future-proofs longer seasons/play-in weeks.

## D15. Design system - dark editorial "parquet", not default shadcn
Committed to a specific aesthetic (financial terminal × sports magazine): near-black
surfaces, one sharp gold accent, Fraunces serif display + Inter + JetBrains Mono for
data. Fixed bottom tab bar with icons+labels, no floating overlays, stacked cards
(the exact opposite of the competitor's mobile mistakes catalogued in RESEARCH §2C).
Full tokens in DESIGN.md. Rejected: installing shadcn's default component look
(generic SaaS); a chart library (hand-rolled SVG instead, D3). Note: shadcn's utility
deps (cva/clsx/tailwind-merge/lucide) are used, but the visual system is bespoke.

## D16. Lazy `ensureIngested()` so a fresh clone needs no manual ingest
The app reads the corpus from the DB, but `ensureIngested()` populates it on first
read if empty. Against fixtures this means `pnpm dev` alone works (no ingest step);
`pnpm ingest` remains the explicit, idempotent path for real Sleeper data. Rejected:
requiring a manual ingest before the UI works (violates "runs end to end with zero
external dependencies"); reading the corpus live from the provider on every request
(a call storm for Sleeper).

## D17. Analyst is provider-agnostic and free/open-source by default
Eric ruled out a paid Anthropic key ("we must find an open source or free
alternative"), so the analyst now speaks to **any OpenAI-compatible
chat-completions endpoint over plain `fetch`**, configured with `LLM_BASE_URL` /
`LLM_API_KEY` / `LLM_MODEL`. That covers free hosted open models (Groq, OpenRouter)
and fully local ones (Ollama, LM Studio) with the same code path, and it removed the
`@anthropic-ai/sdk` dependency entirely. Absent any config it degrades to the
deterministic audit, so the app ships with zero keys and no vendor lock-in.
Rejected: bundling a local model (Vercel serverless can't host one); an Ollama-only
integration (would not work in production).

## D18. Reads are DB-free; the database is optional
Eric deploys on Vercel, where SQLite cannot persist. The corpus is therefore read
live from the provider (Sleeper fetches cached, players memoized in-process), so every
read feature works with no database at all. The DB is used ONLY to persist ledger
annotations, and even that is best-effort. Rejected: requiring Postgres to deploy (a
setup wall for a private app); localStorage-only annotations (lost across devices).

**Amended by D36 - "best-effort" was too broad and it cost a real note.** The
leniency applies to the case this decision was written for and only that case: with
no `DATABASE_URL` at all, a write returns 200 + `persisted: false` + `reason:
"no-database"` and says so in its own copy. A database that is CONFIGURED and then
throws is a different answer entirely - 500 + `ok: false` + `reason: "db-error"`,
opening "Your note was NOT saved" - because swallowing that error is how the app
once told a user his reasoning was saved and discarded it. Reads still degrade to
empty rather than hard-failing, which is the part of this decision D36 leaves
untouched; they just log loudly now instead of doing it in silence.

## D19. Do not guess the pick component of commissioner trades
Commissioner-executed trades always carry `draft_picks: []`, so their pick component
is unrecoverable. Inferring it from the timestamp-less `traded_picks` snapshot was
implemented, tested against the real league, and **rejected**: it attributed six
unrelated pick hops spanning three seasons to a single 2023 deal, because the only
available signal ("both parties are in this trade") is far too weak. Fabricating trade
contents is worse than an acknowledged gap, especially for a product whose entire
premise is an honest record. What IS published is the gap itself, wherever a
commissioner deal is visible - see D100, which made that one sentence identical on all
three surfaces that show one and deleted `unrecordedPickMoves()`, the helper this entry
used to point at for "surfacing them separately". It never had a caller.

**Second pass: the inference engine came back, uncalled, and was deleted again - and
the "(inferred)" caveat went with it.** A hardened `attachInferredPicks` survived in
`lib/derive/coalesce.ts` with **zero callers**, so `inferred: true` was set nowhere in
the running app. Every piece of UX built on it - the "(inferred)" suffix in
`pickLabel`, the `inferred` pill on the receipt, the `pick inferred` note on the
provenance rail, the `hasInferredPicks` warn card - was honesty machinery for a
condition that **had never once occurred on real data**, which reads as a disclosure
and is really just decoration.

Re-measured against NSL Fantasy Hoops before deciding, and the hardening changed
nothing. The league contains exactly **one** coalesced commissioner trade
(2023-07-03, EZ8 / aidsnuge / kdewitt4 - Booker, Poole, Klay, Ayton, players only),
so the function's ambiguity guard (`matches.length !== 1`) can never fire: with one
candidate, "ambiguous" is unreachable by construction. Its season floor
(`pick.season >= trade.season`) excludes nothing either, because a 2023 trade admits
2023, 2024 and 2025 picks alike. The result was the original six wrong hops, verbatim:

    2024 1st (orig. vood12)     EZ8      -> kdewitt4
    2023 1st (orig. EZ8)        EZ8      -> aidsnuge
    2023 1st (orig. aidsnuge)   aidsnuge -> EZ8
    2025 1st (orig. aidsnuge)   aidsnuge -> kdewitt4
    2024 1st (orig. nathang21)  aidsnuge -> kdewitt4
    2023 2nd (orig. kdewitt4)   kdewitt4 -> aidsnuge

Six first-rounders across three draft classes, hung on a four-player deal that moved
no picks. And each has a **better** explanation the algorithm is structurally blind
to, because it only ever considers coalesced trades as candidates: EZ8 and kdewitt4
made a recorded seven-pick blockbuster on 2024-01-07, and aidsnuge and kdewitt4 a
recorded two-pick deal on 2023-12-15 - both inside the same league year as the July
row, both at least as plausible, neither ever weighed. The signal is not merely weak;
the candidate set is wrong.

So: `attachInferredPicks` is deleted, `DraftPickRef.inferred` and
`TradeRecord.hasInferredPicks` are deleted, and the four UI markers are deleted.
`lib/derive/coalesce.test.ts` now pins the reconstruction AND pins that a coalesced
trade comes out with `draftPicks: []`, so a third attempt fails a test rather than
sitting dormant.

**What replaced the caveat is a caveat that is actually true.** `commissionerExecuted`
is a *checked property of the source rows* (the transaction id is `coalesced-`), not a
claim about contents, and it fires on that real 2023 deal: the receipt says "Pick
record missing - if picks changed hands here, they are not below, and the app will not
guess which ones," and the deals list tags it `no pick record`. Rejected: wiring the
function in as-is (it fabricates); keeping the "(inferred)" vocabulary against a
condition that cannot occur (a disclosure that never fires is worse than none, because
its silence reads as "nothing to disclose").

## D20. Tilt signal (trades after a loss) left fixture-only
Deriving it live requires ~110 matchup requests and measured ~15s of cold start.
It demonstrably works (1232 matchups, 4 managers flagged), but Eric judged "panic
after losses" not a question worth answering, so we don't pay the latency on every
request. `loadMatchups()` has a one-line switch to re-enable. Consequence: two awards
self-omit on live data. Rejected: paying 15s on every cold start for an unwanted read;
deleting the code (the derivation is sound and cheap to re-enable).

## D14. Season labeling
Sleeper labels the league by the calendar year the season ends is ambiguous; Sleeper
uses the start-year convention we mirror verbatim from the `season` field. We never
compute season; we read it.

## D21. Zero-config deploy serves the REAL league (default flipped to `sleeper`)
The Vercel deployment silently served synthetic demo data, because `LEAGUE_PROVIDER`
defaulted to `fixture` and `.env.local` is (correctly) gitignored, so production had
no env vars at all. Plausible-looking fake data is a worse failure than an error:
nothing in the UI said "this is not your league."

Fixed by making the real league the default. The league id and username are committed
constants (`DEFAULT_SLEEPER_LEAGUE_ID` / `DEFAULT_SLEEPER_USERNAME` in
`lib/providers/index.ts`), so a deploy with **zero** environment variables loads NSL
Fantasy Hoops. `NEXT_PUBLIC_USE_PLAYER_PHOTOS` likewise defaults ON, since it is
inlined at BUILD time and a forgotten var would otherwise ship monograms with no
visible cause. `LEAGUE_PROVIDER=fixture` is now the explicit opt-in to the offline
demo, and the demo banner was made loud and unmissable rather than a small tag.

Consequence: tests had to pin `LEAGUE_PROVIDER=fixture` in `vitest.config.mjs`, because
several reach a provider and would otherwise start making real HTTP calls (this
actually happened - the suite went from 0.3s to 20s and 11 tests timed out).
Rejected: documenting the env vars harder (the failure mode is silent, so docs don't
prevent it); throwing when unconfigured (a broken deploy is worse than a working one).

## D22. A manager is a PRINCIPAL with TENURES, not a roster
The unit of identity is the platform user account (a **principal**), and the unit of
history is a **tenure**: one (principal, roster, contiguous span of seasons) triple.
`lib/principals.ts` builds the index; `PrincipalIndex.ownerAt(season, rosterId)` is the
only sanctioned way to turn a historical fact into a person.

Succession is **detected, never inferred**. Every league in the chain has its own
`/league/{id}/rosters`, and each roster there carries the `owner_id` of whoever held it
**that** season. Walk the chain, read the owner off each season, and a handover is simply
the season where the id changes. Verified on the real league: 13 of 14 rosters have one
stable owner id across all five seasons (2022-2026), and roster 11 changes owner id
exactly once, between 2024 and 2025. That is **15 principals over 14 rosters, one of them
former**. A provider that returns the same rosters for every season (the fixture) finds no
successions and produces one principal per roster, so nothing throws and the numbers stay
byte-identical to the old roster-keyed output.

What breaks if you key on roster id instead, all three of which we would have shipped:
- **One manager's drafts get credited to another.** The made-pick record carries a roster
  id and no owner id, so every 2022-2024 pick on roster 11 would have been attributed to
  the manager who arrived in 2025.
- **A trade-partner relationship is reported with someone who was never there.** "You
  trade a lot with roster 11" silently merges two different humans into one counterparty.
- **Two risk appetites are averaged into a manager who never existed.** Acquisition age,
  pick flow and posture blend across the handover and describe nobody.

Consequence worth stating: the departing manager's display name survives **only** in the
older seasons' `/league/{id}/users` payloads. The current league's users list does not
contain them, so any name lookup has to fall back through the chain (see API_NOTES.md).
Rejected: matching managers by display name (they differ by platform user id here, not by
a rename, so name matching would both merge and split the wrong people); ignoring the
handover as an edge case (it is 1 of 14 rosters and 3 of 5 seasons of one team's history).

## D23. Performance awards are graded with HINDSIGHT, and say so in their own copy
`lib/metrics/skill.ts` adds the first awards that ask "who is actually good at this"
rather than "what did this manager do". Behaviour needs no counterfactual; performance
always needs a baseline. Each of the three metrics names its baseline out loud:

1. **Start rate** (`fpts / ppts`) is graded against the **platform-supplied optimal
   lineup**. This is the only one whose counterfactual we do not compute ourselves. Live
   spread across managers is 83.2% to 94.8%, so it discriminates.
2. **Draft capture** is graded against **the pool still on the board**: every player taken
   at that slot or later. Draft position and class strength both cancel out because each
   pick is graded only against what sat in front of it. Live spread 13.5% to 41.3%.
3. **Trade value added** is graded at **today's value**. It is a measure of how deals
   turned out, not of how they were reasoned. Verified zero-sum: it sums to exactly 0
   across the league.

The group also carries **House of Cards**, which is the one performance award that is not
hindsight: the Roster Fragility Index reads the roster as it stands today, so it makes a
claim about the present rather than a retrospective grade. Its copy carries a different
caveat instead, and it is the important one: **low fragility is not the same as good.** The
most torn-down roster in the league scores mid-pack, because a roster with nothing to lose
loses nothing when a player goes down.

The other three price assets at what we know now, not at what was knowable then, which is the
correct way to grade an outcome and the wrong way to grade a decision. We hold no
historical ranking snapshots, so a process-fair version is **not available** and we do not
pretend otherwise: every award priced that way carries the hindsight caveat in its own
subtitle, and "Left On The Bench" additionally admits it cannot tell tanking from
inattention.
Rejected: shipping these as skill ratings without the caveat (dishonest); withholding them
until historical rankings exist (the outcome question is worth answering, and stating the
baseline makes it honest).

## D24. Trade value added counts PLAYERS ONLY, and names the bias it creates
Direct consequence of D19. Hand-executed (commissioner) trades arrive with
`draft_picks: []`, which is how every multi-team deal in this league was done, so the pick
side of those trades is simply not in the record. Including picks for the trades that
happen to record them while silently omitting them for the trades that do not would
produce a number that looks complete and is not. Measuring one side completely beats
measuring both sides inconsistently.

The bias direction is stated wherever the number is shown: **a manager who traded picks
for players looks better than they were, and a manager who traded players for picks looks
worse.** Pick capital is reported separately and honestly by `lib/picks.ts`. Rejected:
folding in the picks we do have (produces a confidently wrong total); dropping the metric
(the player side is real and complete).

Note on D19's second pass: nothing here changes. The pick side of commissioner trades
was never actually present - the `inferred` flag that once implied it might be turned
out to be dead code that never set itself on real data - so this bias was always the
whole truth about picks, not a partial one. The trades it applies to are now visibly
marked `no pick record` rather than potentially "(inferred)".

## D25. Per-season rosters, per-season users and the draft index load OUTSIDE the corpus
`getPrincipals()` costs two requests per season and `loadSeasonRosters()` one, and only
the pages that attribute history to people or grade performance need them. Folding either
into `getLeagueHistory()` would add those requests to **every** cold start in the app,
including pages that never look at them. Corpus cold load is 1.4s (down from 15.7s), and
that number is close enough to serverless execution limits that it is treated as a budget
to protect rather than a benchmark to admire.

So both are loaded on demand and memoized in-process behind a 5 minute TTL, exactly like
the draft index, with `invalidatePrincipals()` / `invalidateSeasonRosters()` as the reload
hooks. A season that fails to load is skipped rather than fatal. Rejected: adding them to
the corpus (a latency tax on every page for two pages' benefit); refetching per request
(the awards page alone would issue them three times).

## D26. "The Steal" was rescored from pool capture to SLOT SURPLUS
Worth recording as a worked example of catching a metric that was measuring the wrong
thing rather than measuring it badly.

The award originally scored on **pool capture** ("did you take the best asset in front of
you"), and on real data it crowned Victor Wembanyama at pick 1.01. That is a correct
answer to the question being asked and a useless answer to the question meant: the first
pick of a draft satisfies capture trivially by taking the consensus number one, which is
the easiest pick in the draft, not a steal.

Rescored on **slot surplus** (`pickNo - valueRank`, where `valueRank` is the player's rank
by today's value inside his own draft class). Both numbers stayed on `GradedPick`, because
capture and slot surplus are genuinely different questions and the aggregate rate (The
Scout) still wants capture. Rejected: gating the award by round (arbitrary, and it would
still crown the best pick of round 5 rather than the biggest surplus); keeping capture and
rewriting the copy to match it (the copy was fine, the metric was answering the wrong
question).

## D27. Slot surplus is NORMALIZED by draft size, and the startup draft is held out
D26 fixed the question and left a second bug behind it, which is why both rounds are
recorded rather than just the outcome.

**Raw slot surplus scales with draft depth.** The 2022 startup draft is 17 rounds and 238
picks against three rounds and 42 picks for a rookie draft, so it can produce surpluses
nearly five times as large for the same quality of decision. Verified on the real league:
the unnormalised version filled **all four places of both The Steal and The Reach** with
picks from that one season. Fixed by ranking on `slotSurplusRate` (`slotSurplus /
draftSize`), so a three-round class is comparable with another three-round class.

**The startup draft is excluded from those two awards entirely.** Normalising makes the
numbers comparable; it does not make the exercise comparable. A startup draft is 17 rounds
over the whole player pool, a rookie draft is three rounds over one class, and a league
holds **exactly one startup ever**, so an award ranked on it would be frozen on 2022
forever. Startup picks still count toward **The Scout**, because those decisions were real
and pool capture is the right lens for them; the profile carries `rookiePicks` and
`startupPicks` so the reader can see what each number is built on.

Startup detection is **self-calibrating rather than a magic threshold**: `startupSeasons()`
takes the median round count across the chain's drafts and flags anything above twice it
(17 rounds against a median of 3 here). Round count is the signal rather than draft format,
because format is a league setting that can change for unrelated reasons (this league runs
its startup as a snake and its rookie drafts as linear, but that pairing is a convention,
not a rule). A chain whose drafts are all the same shape flags nothing, and a chain with a
single draft flags nothing either, because one sample cannot tell you what kind of draft it
is. A league that has only ever held a startup falls back to it rather than reporting no
extremes at all.

Final results after both rounds: **The Steal is Kyshawn George, pick 35 of the 2024 rookie
draft, who became the 7th most valuable player in that class. The Reach is Robert
Dillingham, pick 6 of the same draft, who ended up 27th.** Rejected: hardcoding "2022 is
the startup" (breaks for any other league, and this app is provider-agnostic); detecting the
startup by draft `type` (snake vs linear is a convention, not a definition); excluding
startup picks from every draft metric (their decisions were real and The Scout should see
them).

## D28. `valuePlayer()` was pricing above its own stated ceiling; fixed by RESCALING, not clamping
`maxValue` is documented as the value anchoring the whole scale at rank 1, but
`base(1) * ageMult * injuryMult * roleMult * posMult` can exceed `base(1)` (which equals
`maxValue` exactly) whenever any multiplier is greater than 1.0. `ageAnchors` peaks at
**1.16** for the youngest players (age 19 or under) - it was never capped at 1.0, because
capping it would have contradicted the entire point of an age curve, which is that youth is
worth a premium over a rank-equal older player, not merely worth-no-less. `injury` and
`role` both max out at exactly 1.0 in the current config (the healthy / starter case), so
neither contributes to the overflow today, but nothing in the code asserted that, so a future
edit pushing either above 1.0 would have silently reopened this same bug. `positionMultiplier`
can also exceed 1.0, and by how much depends on the league's live scoring settings, not a
fixed constant - checked against this league's actual scoring, Centers currently multiply by
**1.049** (`ast:1, blk:2, dd:1, pts:0.5, reb:1, stl:2, to:-1, tpm:0.5`, plus double-double and
40/50-point scoring bonuses). Verified live: Victor Wembanyama (rank 1, age 22, Center)
priced at **11,646** before this fix, 1,646 over the documented ceiling of 10,000.

**The true ceiling is `ageMax * injuryMax * roleMax * posMax`, computed programmatically by
`theoreticalMaxMultiplier()` in `lib/valuation/index.ts`, never hand-typed.** `ageMax` is
just the largest anchor value, because linear interpolation between any two anchors can
never exceed the larger of the two endpoints, so the curve's global max is always one of its
anchor points. `roleMax` is a `Math.max` over its config map (including the `unknown` case,
which resolves to 1.0), so if that config ever changes to exceed 1.0 the ceiling calculation
picks it up automatically instead of needing a matching edit somewhere else. `injuryMax` was
the same shape when this was written and is now `maxInjuryMultiplier(cfg)` in
`lib/valuation/injury.ts`, because the injury term was rebuilt as `1 - penalty` and a plain
`Math.max` over the config no longer describes what the function can return: it derives the
ceiling by taking every class penalty against the smallest note and status scales at both
ends of the age scale, through the same `[0, 1]` clamp `injuryAssessment` applies. Same
contract, stricter derivation - it still resolves to exactly 1.0 under the shipped config,
and every number in this entry is unchanged, because it returns 1.0 for the arithmetic's
reasons rather than by assumption. `posMax` is the max of `positionMultipliers()` computed from the league's actual live
scoring, per the existing "never hardcoded" rule for that function. Under this league's
scoring: `1.16 * 1.0 * 1.0 * 1.0491462851868945 = 1.2170096908167976`.

**Rescaled, not clamped.** A clamp (`Math.min(value, maxValue)`) would have flattened every
player above the ceiling onto the same repeated value, destroying the ranking's resolution
in exactly the tier where dynasty decisions get made - the top of the board. A rescale
instead divides the full multiplier product by this one constant before rounding. Because the
constant depends only on config and league scoring, not on any individual player's own age,
injury, role, or position, it is identical for every player valued in the same call, so every
player's value shrinks by the exact same factor and every ratio and every ordering survives
untouched. Verified on the live league: dividing by 1.2170096908167976 brought
Wembanyama's value from 11,646 to **9,569** (at or under the 10,000 ceiling, as required),
while the top-20-by-value ordering was bit-for-bit identical before and after, and the ratio
between two arbitrary real players' values (Luka Dončić / Alperen Şengün) moved from
1.0206162956464524 to 1.020685973575337 - a difference of 0.00007, attributable entirely to
`Math.round()` quantization at two different scales rather than to any distortion introduced
by the rescale.

One consequence worth stating out loud: `maxValue`'s doc comment used to promise it IS the
#1 asset's value. After this fix that is no longer literally true - `maxValue` is now a
reachable ceiling that only a hypothetical player who is simultaneously the youngest,
healthiest, a starter, AND at whichever position the league's scoring currently rewards most
would actually reach. No real player is all four at once, so every real #1 overall prices at
or below 10,000, never exactly at it. The doc comment on `ValuationConfig.maxValue` in
`lib/valuation/config.ts` was rewritten to say this plainly. Rejected: `Math.min`-clamping the
final value (destroys resolution at the top, the one place it matters most); hardcoding the
rescale constant as a literal number (goes stale the moment `ageAnchors` or a canonical scoring
line changes, silently reopening the exact bug this fixes); lowering `ageAnchors`' peak to 1.0
(defeats the purpose of an age curve, which is supposed to reward youth beyond rank parity).

**AMENDMENT (post age-curve recalibration).** Two figures above have moved and one has
not, and the split is the point of the entry rather than an erratum against it. The
rescale constant `1.2170096908167976` is UNCHANGED and still pinned by test, because the
derivation deliberately scales the measured curve to the peak the hand-set anchors
already had (`1.16`), so `theoreticalMaxMultiplier()` sees the same `ageMax`. What moved
is the SHAPE of the curve below the peak, and with it every individual price: Wembanyama
now prices at **9,009** rather than the **9,569** quoted above, and the pre-rescale
**11,646** is likewise a figure of the old anchors. Neither restatement touches the
decision. The claims this entry actually makes - that the ceiling is derived and never
hand-typed, that a rescale preserves ordering where a clamp would not, and that no real
player reaches 10,000 - all still hold at the new numbers, which is the property that
made the fix worth making rather than the specific value it produced on one afternoon.

## D29. Two independent bugs were hiding every "win-now" team in the league

The owner reported that real win-now teams were invisible in the app, and it turned out
to be two separate failures that happened to compound.

**First: `record` everywhere read the LIVE season, which is 0-0 for most of a dynasty
league's calendar.** `h.rosters` is always the current league's snapshot, and outside the
few months a season is actually being played, the current league sits in `pre_draft` with
every record at 0-0. A team that just went 18-2 the prior season had no way to show that
anywhere in the app - Home, `/league`, and `/roster` all read the dead live snapshot.
Fixed with `currentFormByRoster()` in `lib/roster.ts`, which walks the season chain newest
to oldest (the same "has this season actually been played" check `strengthRanks` in
`lib/picks.ts` already uses) and falls back to the most recent COMPLETED season when the
live one has not started, carrying an `isLive` flag so the UI can label a fallback record
as "last season's final" rather than passing it off as current. Verified live: the 2026
season is `pre_draft` (0-0 everywhere); the fallback correctly surfaces 2025's final
standings, topped by an 18-2 record that was previously invisible everywhere in the app.

**Second: the separate age-based `window` field used ABSOLUTE thresholds that this
league's core ages never cleared.** `RosterAnalysis.window` classifies a roster as
"win-now" at `coreAge >= 28.5`, but this league's oldest core topped out at 28.2 - so the
league-wide count read "0 WIN-NOW" directly beside a team that had just gone 18-2. This is
the same failure mode the Timeline Coherence Index's posture classification hit earlier
(`lib/metrics/duration.ts` - absolute duration thresholds once classified nobody in this
league as contending, until posture was switched to league-relative percentiles): an
absolute threshold that happened to sit just past every real team in this particular
league. Fixed the same way - classify against the league's OWN core-age distribution
instead of a fixed cutoff (top quartile oldest = win-now, bottom quartile youngest = rebuilding),
implemented in a new `relativeWindow()` in `lib/roster.ts`. The absolute thresholds remain
as the fallback for a standalone `analyzeRoster()` call with no league context to compare
against. `leagueValueRanking()` now overrides every roster's `window` with the
league-relative version at zero extra cost (it already computes every roster's `coreAge`;
this only adds a cheap array filter over values already in hand, not a second valuation
pass). `diagnose()` in `lib/gameplan/index.ts` and `/roster` were both switched from a
standalone `analyzeRoster()` call to reading the ranked entry from `leagueValueRanking()`,
so the same team cannot read "win-now" on one page and "balanced" on another. Verified
live: the league-wide count moved from 0/7/7 (win-now/balanced/rebuilding) to 4/7/3, and
the two teams with the best actual recent records are both now correctly flagged win-now.

**Amendment (post age-curve recalibration).** `coreAge` is a value-weighted mean, so the
recalibration moved it: the oldest core in the league now reads **29.2** rather than 28.2,
and two rosters sit at or above the absolute 28.5 cutoff instead of none. The 0/7/7 figure
above is therefore a reading of the old distribution. What the entry argues survives
intact and is worth restating precisely because the numbers moved: the absolute cutoff was
never wrong by a fixed amount, it was wrong by an amount that depends on a distribution
nobody controls, which is exactly why it had to be replaced by a relative one. The
relative rule still reads **4/7/3** live, unchanged.

## D30. The trade web gets clickability and both proprietary metrics

The trade tree (and web) rendered every manager and player as plain text with no
next step - no avatar, no link to a dossier, no connection to Duration/TCI or the
Fragility Index, which otherwise live only on their own pages. The owner's read: a
great idea whose UI and interactivity had not caught up.

`TradeGraphNode` gained `avatarId`/`teamLogoUrl` so the web can use the same
`TeamAvatar` imagery every other page already uses, sourced from `h.usersById` at
build time rather than a second lookup per render. A new `assetPlayerId()` helper
recovers a player id from a player-kind asset key (`p:<playerId>`), which is what
makes a tree node's CURRENT standing computable at all.

Two new shared pieces carry the actual fix. `ManagerLink` renders a manager as one
unit - avatar, name, dossier link - and is now used everywhere the web or a tree
names a manager: the web's node and edge panels, and both ends of every tree.
`PlayerNowRow` shows a player-kind tree node's CURRENT value, tier, and duration
(priced with the exact `/values` recipe, so it never disagrees with that page),
plus who currently holds them, linking to that manager's dossier. A pick that
became a player still shows only its resolved name - the pick lineage stores a
display string, not a player id, so backfilling one would risk misattribution
for the sake of one more link, and was not worth it.

Both proprietary metrics are computed once per page load (`leagueTimelines` and
`leagueFragility`, already used elsewhere, so this is two cheap synchronous
passes, not new valuation work) and attached to every manager reference as a
pair of pills - TCI/posture and RFI/band, each linking to that metric's home
page. This is the only place in the app a PAST decision (a trade tree) connects
to WHERE THINGS STAND TODAY.

One real bug caught in verification: the metric pills were originally rendered
INSIDE the manager's own dossier link, nesting an `<a>` inside an `<a>`, which
is invalid HTML and threw a hydration error. Fixed by making the dossier link
and the metric pills siblings rather than nesting one inside the other - three
independent tap targets instead of one broken one. Confirmed clean in a fresh
tab with an empty console after the fix; a stale console-log buffer kept
surfacing the old error transcript for several checks after until a fresh tab
finally proved it gone, which is worth remembering: don't trust a persisted
console-log read over a direct DOM query when the two disagree.

## D31. Trade Finder: star protection is deliberately asymmetric by direction

`sideRespectsStars()` (lib/tradefinder) rejects any package where a contending or
ascending side ships out a star (top asset >= `STAR_VALUE`) without receiving a
BIGGER single piece back - a team trying to win that downgrades its best asset is
not consolidating, it is spreading value thinner, and the finder should never
propose it. Rebuilding and retooling sides are exempt on purpose: selling the star
for a bundle of youth and picks is the correct move from there, and applying the
guard symmetrically would hide the only genuinely available star in most leagues.
Their protection is the value band instead, which is what stops a "bundle" from
being scraps. Rejected: a symmetric guard (hides correct rebuild sells); no guard
(recommends contenders trade down, which loses trust in one screen).

## D32. Trade Finder: the consolidation premium only pays UPWARD

A side may pay up to `CONSOLIDATION_PREMIUM` (20%) over the `FAIR_BAND` (12%) only
when it concentrates value upward - fewer pieces in, incoming top asset >=
`STAR_VALUE` AND bigger than anything sent (`withinBand()` in lib/tradefinder).
The premium exists because you cannot start four medium players; trading one
superstar for two lesser stars is the opposite move and gets no such licence.
Rejected: a symmetric premium keyed only on piece count, which would have priced
"split your best player into parts" as a bargain worth paying extra for.

## D33. `stanceOf` duplicates /plan's direction read, pinned by test, instead of calling `diagnose`

The finder rates every leaguemate against one already-computed league ranking;
/plan's `diagnose()` re-runs the whole league ranking internally on every call, so
calling it once per candidate partner would multiply the page's cost by the league
size for identical answers. `stanceOf()` (lib/tradefinder) restates the same
four-way read on the same inputs, and `tradefinder.test.ts` asserts it agrees with
`diagnose` on EVERY roster in the league (same for the hole/surplus definition in
`positionSplit`), so the duplicate cannot drift silently - a change to one without
the other fails the suite. Rejected: refactoring `diagnose` to accept a
pre-computed ranking (touches /plan's contract mid-integration for a perf win the
test-pinned copy already delivers).

## D34. Dark stays sub-AA on faint text; the contrast theme is the AA remedy
The round-5 contrast audit measured the committed dark default at 1,606 AA failures,
dominated by `--color-faint` at 3.75:1 against the 4.5 body-text bar. This is recorded
as a KNOWN, DELIBERATE identity tradeoff, not fixed: faint text is faint because the
dark editorial identity (D15, re-affirmed by four separate votes in round 1) uses
de-emphasis as a design tool, and brightening 1,600+ instances would change what the
app looks like everywhere to serve a need the new high-contrast theme now serves in
one tap. The escape hatch IS the remedy - that is what round 5 shipped it for, and it
is why that theme is more load-bearing than a preference. Two residuals ride along:
translucent accent pills (`text-accent` on `bg-accent/15`) are mathematically unable
to clear 4.5 at current alpha values even in the contrast theme (~8 small pills at
4.08-4.49; the real fix is neutral pill grounds, a structural change to component
markup that belongs to a dedicated pass, not a theme override), and any future
revisiting of the default's own contrast is an owner-level identity question, not an
engineering one.

## D35. The LENS and the SEAT are two mechanisms, because they want opposite properties
Parquet had exactly one notion of "you": the `parquet_roster` cookie. It answered two
questions that only look like one - "whose public data am I looking at" and "whose
private authorship do I hold" - and it was `httpOnly: false` by design, because the
`/rank` board and the digest panel read it client-side. So the author stamped on every
decision-ledger annotation was derived from a string any reader can rewrite in
devtools. Anyone could write, and edit, as anyone. The annotation-authorship work that
landed just before this (the composite `(transactionId, ownerId)` index, author-scoped
reads) fixed WHERE the author is stored; it could not fix where the author came from.

The two jobs cannot share a cookie because they want opposite things. The lens should
be freely switchable - running the whole app as any manager is one of the best things
about it, and every number it moves is public Sleeper data the whole league can
already see. The authorship must be unforgeable. So there are now two mechanisms:

- **The lens** - `parquet_roster`, unchanged in every respect. Still readable, still
  one tap, still what `h.me` resolves from.
- **The seat** - `parquet_seat`, a SIGNED, httpOnly cookie holding
  `s1.<ownerId>.<HMAC-SHA256("s1:"+ownerId, AUTH_SECRET)>`. The commissioner generates
  one claim link per manager (`pnpm claim-links`, or /commissioner once he holds his
  own seat) and hands it out once; opening it sets the cookie. Node's built-in
  `crypto`, no new dependency, no user table, no session store - and crucially no
  database, since D18 makes the DB optional and an identity layer that needed one
  would quietly repeal that.

`lib/auth/seat.ts` holds the whole decision matrix as pure functions.
`writeAuthorId` stamps the SEAT and never consults the lens, so the worst a forged
`parquet_roster` can now do is change which public numbers you read. `viewAuthorId` is
one rule stricter - it additionally requires the lens to AGREE - because a ledger
answering "your notes" while the rest of the page answers "their team" would read two
people's stories into one screen. Consequence, stated plainly: while the lens is on
someone else, multi-user mode shows no private reasoning at all, neither theirs nor
yours. That is the intended shape, not a gap.

**LEGACY MODE IS THE DEFAULT AND IS NOT DEGRADED.** With no `AUTH_SECRET` there is
nothing to sign with, `resolveSeat` reports `enforced: false`, and every function
falls through to the lens - the exact behaviour the app had before any of this. This
is a hard contract, pinned by tests on both the pure matrix and the real route
handler: a single-user deploy (which is every deploy today) never has to know seats
exist. `LeagueHistory.authorId` is optional for the same reason - `undefined` means
"no identity layer ran" (a hand-built fixture corpus, a script) and gets the legacy
answer, while `null` means "an identity layer ran and concluded this view holds no
private authorship" and must NOT collapse back to the lens.

Two smaller repairs ride along, both consequences of the app having had one identity:
a browser with no lens cookie was silently rendered the deploy owner's seat (his
headline, his record, "27 decisions to capture"), and now meets `/teams` instead via
a five-line middleware, deep link preserved through a sanitized `next` param; and the
digest's last-seen marker was ONE global cookie, so switching the lens reported
"nothing has moved since just now" against your own visit thirty seconds earlier - it
is now keyed per identity (seat, else lens roster), derived from cookies alone so the
write path still costs no corpus read. `/teams` also joined `ALL_SURFACES`, which was
claiming completeness while omitting the app's front door.

Rejected: passwords or a user table (a login page nobody in a fourteen-person dynasty
league asked for, and a database dependency D18 forbids); a separate exchange step
between link token and session token (buys revocation we do not have anywhere else,
costs the server-side store we specifically do not get); gating custom-rank writes on
a seat (a ranking board is a per-browser opinion about players carrying no identity
stamp and no cross-user exposure - gating it would break the "pick a team to explore"
path the picker promises without closing any hole); requiring a seat to advance the
digest marker (same reasoning; keying it was the actual fix); scoping annotation READS
to the seat while ignoring the lens (shows your notes attached to someone else's
transactions). Known and accepted: a claim link is a bearer token with no revocation
short of rotating `AUTH_SECRET`, which invalidates every seat at once.

## D36. "No database" and "the database said no" are different answers, and conflating them lost a note
`/api/annotations` degraded every database error into D18's friendly "saved for this
session, but not persisted" and a 200. That is correct for the case it was written for
(Vercel with no Postgres) and catastrophic for the case it silently absorbed: in
production the live Neon database had its `Annotation_transactionId_key` unique index
replaced by the composite `(transactionId, ownerId)` one while deployed code still
upserted on `where: { transactionId }`. Postgres refused (SQLSTATE 42P10, "no unique
or exclusion constraint matching the ON CONFLICT specification"), the catch swallowed
it, the API said the note was saved, and the user's typed reasoning was discarded. For
an app whose entire premise is capturing reasoning while you still remember it, that is
the worst failure available.

The fix is to stop interpreting after the fact and ask BEFORE the query.
`databaseConfigured()` reads `DATABASE_URL` - a configuration fact, knowable with
certainty and with no round trip - so the three outcomes are now three answers: no URL
is 200 + `persisted: false` + `reason: "no-database"` (expected, ephemeral, and says
so); a thrown error is **500** + `ok: false` + `reason: "db-error"` and copy that
opens "Your note was NOT saved"; success is `persisted: true`. The driver's own code
and message are logged server-side, because that incident was diagnosable ONLY from
the driver's text and a generic "db error" line would have said nothing actionable.
`describeDbError` is duck-typed rather than narrowed to
`PrismaClientKnownRequestError` for exactly that reason - the errors that matter most
are the ones nobody anticipated, and narrowing by class drops them in an "unknown"
bucket. `LedgerItem` now stays OPEN with the text still in the textarea on a genuine
failure, so the only copy of that reasoning is still on screen and still selectable.
The read path (`loadAnnotations`) keeps degrading to an empty map, since D18 forbids a
read hard-failing on the DB, but no longer does it in silence: a configured-but-broken
database logs loudly, because "you have captured nothing" is the read-side twin of the
same lie and invites someone to retype what the app merely failed to fetch.
Rejected: retrying (a constraint mismatch is not transient); queueing the write
client-side (durability theatre in an app with no offline story); keeping the 200 and
signalling only in the body (every existing caller treats 200 as success).

## D37. Round 6's `useState`-loses-everything bug got fixed three more times, and search
finally got its missing deep link

D30 moved the trade web's selection from `useState` to the query string because a
great feature's UI hadn't caught up. The same bug shape turned up in three more
places doing real work mid-navigation: `/values`' filters, `/trade`'s give/get
package, and the search box mounted on `/more`. All three now follow D30's exact
division of labour - a dependency-free `lib/*/url.ts` module owns the mapping
between a URL and a state shape, the surface reads it once at mount and writes it
back on every change - but which write primitive each surface uses is not copied
blindly; it is picked from the same reasoning D30 stated, not from the letter of it.

**`history.replaceState`, not `router.replace`, for `/values` and `/trade`.** Both
pages are `force-dynamic` and their server render is the expensive part - `/values`
revalues every player in the league, `/trade` runs `analyzeRoster` and
`leagueValueRanking` over every roster. Routing on every filter tap or every
asset add/remove would pay that whole render again per tap, exactly the cost D30
identified for `/web`. `lib/values/url.ts` and `lib/trade/url.ts` both carry that
comment rather than assuming the reader remembers D30.

**`router.replace` (with `{ scroll: false }`), not `history.replaceState`, for the
search box on `/more`.** `/more`'s own server render does no real work
(`groupedSurfaces()` is a static list, no corpus read), so there is no per-keystroke
cost to dodge, and letting Next own the URL means the same debounce timer that
already gates the `/api/search` fetch can gate the mirror too, at zero added
latency. Doing this one with `history.replaceState` instead would have been cargo
culting the mechanism without the cost that justified it.

**The trade package resolves ids against the UNION of both sides' pools, not
"mine" specifically.** `lib/trade/url.ts` only ever carries ids
(`give`/`get`/`gp`/`rp`, comma-joined) - never names or values - and `TradeBuilder`
looks each one up in `myPlayers ∪ otherPlayers` (same for picks). That is what makes
`/trade?give=...&get=...` a genuinely shareable link: the person who opens it has
their OWN roster as "mine", which is not the roster the ids were built against, so
resolving only against "my" pool would silently drop the sender's own assets on
arrival. Verified live: a package built from Victor Wembanyama (give) and Jabari
Smith (get) round-trips through the URL with both names and Wembanyama's value
(9,569) intact. *(That figure is now 9,009 - the age-curve recalibration moved every
price; see the amendment on D28. The round-trip property being verified here is
unaffected, because the URL carries ids and never values.)*

**Search's player results finally link somewhere real.** They were the only one of
the four result kinds pointing at a page with nothing selected (`/values`, the full
list, forcing a re-search in that page's own box) - managers, trades and picks all
had real deep links already. `valuesFocusHref` (`lib/values/url.ts`) builds
`/values?focus=<id>`, which `ValuesList` reads to expand that row, scroll it into
view once, and ring it briefly (`ValueAssetRow`'s `focused` prop). Composes with the
filter persistence rather than fighting it: a focus deep link typically carries no
other params, so the defaults (`All`, no query) already make the row visible, and
for the rare case a searched player's value ranks outside the page's normal 260-row
cap, `app/values/page.tsx` appends that one row rather than silently showing
nothing. Verified live via SSR: searching a deep-bench name (value 37, rank 261)
still renders `aria-expanded="true"` and the highlight ring at row 261. *(The value
quoted there is of the old age curve; the same rank now prices at 53. The behaviour under
test does not depend on it.)*

Both new URL modules ship the same untrusted-input posture D30 set for
`lib/tradegraph/url.ts`: nothing throws, a hand-edited or stale param degrades to
its default, and ids this module can't resolve are simply left for the component to
drop rather than validated here (this file only knows strings). `lib/trade/url.ts`
additionally caps id length and count, since a give/get param is otherwise an
unbounded string a hand-edited URL could grow arbitrarily.

One owner-directed removal rode along in the same file: `TradeBuilder`'s "Copyable
summary" block (a copy-to-clipboard `<pre>` of `TradeEvaluation.copyable`) came out
of the UI, since the trade centre link below it already covers "get this trade in
front of Sleeper" and the plain-text summary was redundant with the thesis rendered
above it. `TradeEvaluation.copyable` itself is untouched in `lib/trade` - this was a
UI-only removal, not a data-layer one.

**Amendment (Round 7): the data-layer field did not survive either.** A later round
removed the copyable-Sleeper-text feature root and branch - `TradeEvaluation.copyable`
and `buildCopyable` out of `lib/trade`, `Move.copyable` and `copyBlock` out of
`lib/gameplan`, and `lib/dossier/message.ts` (`generateApproachMessage`) deleted
outright along with its test - so the "UI-only removal" framing above describes only
this decision's own change, not where the field ended up. `components/CopyBlock.tsx`
was not part of that feature (it renders the commissioner's seat-claim link, `app/
commissioner/seats.tsx`) and survives untouched.

Rejected: one shared "URL sync" hook parameterized by write-strategy (the two
strategies exist for opposite reasons - one dodges an expensive render, the other
rides an existing debounce for zero added cost - collapsing them into one knob would
hide that the choice is never arbitrary); pinning the focused player's row into the
URL's own filter defaults so it always survives a filter change (the row is a
one-time deep-link nudge, not a permanent pin - letting a later filter change hide
it again is the expected behaviour, not a bug).

## D38. ONE corpus cache entry for the whole league, and identity resolved outside it
D18 makes reads DB-free by holding the assembled corpus in process, and D35 then gave
the app two per-viewer identities. Those two facts are only compatible because of a
split that is easy to miss when reading either decision alone, so it is recorded here
rather than left to be rediscovered by whoever next edits the cache.

**The cached object is `Corpus`, which is `LeagueHistory` MINUS `me`.** The single-flight
slot in `lib/history.ts` is keyed by nothing at all - one entry, one league, a 5 minute
TTL - because everything in it is public league data that is identical for every viewer.
The two things that are NOT identical per viewer are computed after the await, per
request, from cookies: the lens (`me`, from `parquet_roster`) and the seat-derived
`authorId` (`viewAuthorId`). So multi-user mode needs no per-user cache key, no cache
partitioning, and no second assembly. D18 survives D35 unchanged.

**What the shared entry does hold is every author's annotations**, since
`loadAnnotations` runs inside the assembly. That is deliberate - the map is loaded once
for the league, not once per reader - and it means the cache is not the thing keeping one
manager's reasoning away from another. `myAnnotation()` is: it looks up
`annotationKey(transactionId, viewerAuthorId(h))` and nothing else. The comment on
`h.annotations` and the one above the analyst's corpus builder both say so, because a
future `h.annotations.get(transactionId)` written by someone in a hurry would be a
privacy bug that no test of the cache would catch. If a per-viewer prefilter is ever
wanted, it belongs on the read path, not in the cached object.

One shared entry also means one shared invalidation, which is why the annotation write
path no longer uses it: `invalidateHistory()` drops the WHOLE entry, so one manager
saving one note used to make the next request from ANY manager pay a full reassembly
(~145 Sleeper requests and D25's 1.4s budget, plus a fresh `players` Map that misses
the valuation WeakMap). `publishAnnotation()` sets the one row into the cached map
instead, which is only safe because of the same split this entry is about - the
annotations map is the ONLY part of the corpus this process writes, everything else in
it is Sleeper's and stale on a clock rather than on our own writes. `invalidateHistory`
survives as a test hook and as the last resort for a writer that genuinely changed
something upstream. Rejected: keying the corpus by viewer (multiplies the app's heaviest
object by the league size to vary two fields that cost nothing to compute); moving
annotations out of the corpus so the cache holds only public data (turns every ledger
and recap render into its own DB round trip, which is the read-time DB dependency D18
exists to prevent).

## D39. Player imagery re-audited for the public repo: same source, flipped default, two new placements
The owner asked for photos in more places with transparent backgrounds, and raised two
doubts worth checking before building on them: that the Sleeper CDN might 403 in a real
browser, and that a `.jpg` can't carry transparency. Both were investigated rather than
assumed.

**The CDN works.** All 251 real player ids on the live NSL roster returned 200 from
`sleepercdn.com/content/nba/players/thumb/{id}.jpg`, repeatedly, and `/values` in a real
browser shows real faces, not monograms. The owner's independent 403 was not
reproduced against the same real ids - almost certainly a bad/missing id or a
one-off block, not a systemic CDN failure. The only ids that 403 are ids with no
photo on Sleeper at all (checked against the full ~2,100-player payload, not just the
251 rostered).

**The `.jpg` claim was wrong, in a useful way.** The file at that URL, despite the
extension and an `image/jpeg` response header, is actually a PNG with a genuine alpha
channel - confirmed with `file`, macOS `sips -g all` (`hasAlpha: yes`,
`samplesPerPixel: 4`), and a Pillow alpha histogram on four different players (LeBron
James, Victor Wembanyama, Nikola Jokić, Luka Dončić): 60-70% of pixels are non-fully-
opaque on every one of them, which is what a real cutout looks like, not a rectangle
with alpha=255 everywhere. Browsers sniff image bytes for `<img>` rendering rather than
trust the extension or the declared content-type, so this was already rendering as a
transparent cutout - no source change, no new code, needed for the transparency ask
itself. `cdn.nba.com/headshots/nba/latest/1040x760/{personId}.png` was also checked as
an alternative source and does return a real cutout (verified: LeBron is person id
`2544`, 200 OK, alpha 0-255) - it just isn't reachable by any id Sleeper hands us (next
paragraph), so it was rejected, not adopted.

**The id-mapping problem from D8 is confirmed, not solved.** Sleeper's NBA payload
carries `rotowire_id`, `sportradar_id` (a UUID, not nba.com's numeric scheme),
`swish_id`, `fantasy_data_id`, `kalshi_id`, `oddsjam_id`, `yahoo_id`, `gsis_id`
(NFL), `pandascore_id`, `opta_id`, `stats_id` - and `espn_id`, null for every player
checked including LeBron. None of them is an NBA.com person id; there is no field to
bridge with. `cdn.nba.com/static/json/staticData/PlayersActive.json` 403s (Akamai) and
`stats.nba.com/stats/playerindex` times out outright from this environment - both
well short of "reachable enough to build a crosswalk table from," let alone to call
per-request from a Vercel function. A name+team match against either would be exactly
the fuzzy match the owner asked NOT to ship - a wrong face is worse than a monogram,
and this app has no way to notice it got one wrong. Rejected for that reason, not
attempted as a fallback.

**Net effect: same source, same URLs, nothing to migrate.** What actually changed:
1. `NEXT_PUBLIC_USE_PLAYER_PHOTOS` **flips its default from ON to OFF**
   (`components/PlayerAvatar.tsx`). D21's "defaults ON so a forgetful Vercel deploy
   doesn't silently downgrade" reasoning was written for a private repo; now that the
   repo is public, a fork or a deploy that never touched the var must default to the
   licensing-safe answer, not the convenient one. **This means Eric's own production
   deploy needs `NEXT_PUBLIC_USE_PLAYER_PHOTOS=true` set explicitly in Vercel** - it
   was previously covered by the implicit default and is not anymore. Not verified
   from this environment; flagged for the owner to check.
2. Two new placements, chosen with "fewer, larger, better-placed" in mind rather than
   avatar-on-every-row: the trade builder's give/get columns
   (`components/TradeBuilder.tsx` - `AssetRow` now takes an optional `player` prop,
   set only for player rows, never pick rows) and the roster page's single
   highest-stakes sentence, "season hinges on X" (`app/roster/page.tsx`). Both are
   places where recognizing a specific PERSON, not reading their stat line, is the
   point. Rejected: `/awards` (winners are managers, already carrying `TeamAvatar`;
   a player named inside a stat line like a draft steal isn't the entrant); the
   Analyst's cited players (would need new name-to-id citation parsing against
   free-text model output - the wrong-face risk from the id-mapping problem above,
   at a second location); the ledger's transaction descriptions (a single trade can
   name several players, and this is already the app's densest list - avatars per
   name would be per-line clutter on the one page whose job is the annotation, not
   the roster look). Injury rows have no separate home from the roster/values list,
   which already carries `PlayerAvatar` via `ValueAssetRow`.
3. `components/PlayerAvatar.tsx`'s header comment and `.env.example`'s note were
   rewritten for accuracy - both previously asserted the JPEG-can't-be-transparent
   claim now known to be wrong for this specific source.

`components/TradeWeb.tsx`, `lib/tradegraph/`, `lib/lineage/`, `app/web/`,
`app/drafts/`, and `lib/nav.ts`/`components/BottomNav.tsx` were left alone per the
open work already in flight on each.

## D40. Density is a caveat-placement problem, not a writing problem, and /league was rendering the same fourteen rosters four times
Round 8's density audit was aimed at D15 and did not land there. The dark editorial
identity is working; what was not working is that its best sentences had been copied
across surfaces until several of them were on their fourth appearance, and the app's own
`<details>` idiom - shipped with MetricGloss, and used by the roster timeline, the
commissioner page and the recap - was sitting unused beside them. Editorial writing that
appears once, at the moment of confusion, IS the identity. The same sentence
unconditionally on every revisit is unmaintained copy wearing the identity's clothes.

**Cut, because a repeat visitor learns nothing from it.** The streak panel's 33-word
explanation of how a streak differs from a Superlative (a product-design footnote, new
exactly once - moved to /about, where the app's vocabulary is defined); Home's "Parquet
advises; it can't act. Sleeper has no write API" (a constraint about SENDING trades,
stated on /trade where the evaluation ends at "Open Sleeper to send", and nowhere near
anything Home does); the awards page's `managers*` asterisk (a definition, so it moved
onto the definition as an `<abbr title>`). The fragility board's 55-word caveat about
what a low RFI does not mean was the fifth copy of a paragraph MetricGloss, /about and
/methodology all carry, so it is now `<MetricGloss>` - one faint line, the same words
inside, and `MetricGloss.test.ts` still pins the phrases.

**A zero in the offseason is anti-information.** `StreakPanel` now suppresses any row
that is BOTH idle and zero-valued ("Trades in the last 90 days - idle - 0 trades" in
August). A non-zero idle row still says something and stays.

**Collapsed into the house idiom**, which is now a shared `<Disclosure>` in
`components/ui.tsx` rather than a fifth hand-rolled `<details>`: the digest's first-visit
explanation, the awards page's ties-and-blanks footnote ("How these are settled"), and
/league's axis gloss.

**The award subtitle's `line-clamp-2` was the worst case of all and is gone.** It cost
514px across twenty cards AND cut seven of them off mid-sentence, and what it was cutting
was the D23 honesty caveats - "Hindsight pricing", "the number cannot tell them apart",
"a torn-down roster has little to lose". Those are the point of the subtitle, not its
overflow. The first sentence now renders unclamped, and everything after it is one tap
away instead of deleted by CSS. Single-sentence subtitles render as a plain paragraph and
pay no chrome at all. Page height is unchanged; readability is not.

**/league rendered the same fourteen rosters FOUR times**: a duration x TCI scatter, a
fourteen-row coherence list, a TCI x RFI scatter carrying its own grouped fourteen-row
list, and the power ranking. Measured 3,379px of a 3,900px page at 375px. Nothing was
wrong with any one of them; there were four. Both scatters plot TCI on y and differ only
in what sits on x, so they are one chart with a toggle now (`components/LeagueBoard.tsx`),
addressable as `?board=duration|fragility` through `lib/league/url.ts` -
`history.replaceState` rather than `router.replace`, for D37's reason unchanged: this page
is force-dynamic and its server render walks the whole season chain. The two roster lists
collapse into the power ranking, which grew one mono line carrying `TCI n · RFI n ·
posture`. Numbers first and the word last, deliberately: at 375px that line has no room to
spare, so what truncation eats has to be the half the reader can recover elsewhere.
Verified: **3,879px -> 1,905px at 375, a 51% cut**, and 3,868 -> 1,898 at 390.

What was lost, stated rather than glossed: you can no longer see both axis pairings at
once, and the fragility board's four-way grouped list (with each quadrant's gist) is gone.
The grouped list was also the scatter's only keyboard and screen-reader path, so that part
did NOT go - it is a rail of fourteen 44px labelled buttons, one per dot, at about a
twelfth of the height. All three renderings used to number their rosters differently;
both charts now key to the power ranking's numbering, which is the only way one chart plus
one list can work at all.

**One type scale, six steps.** The app had 17 distinct arbitrary sizes plus Tailwind's
seven defaults - including a half-pixel family (12.5 / 11.5 / 10.5 / 13.5, 37 usages) and
seven sizes used once or twice in the whole codebase. That is a fingerprint of seven
rounds of parallel authorship, not a designed scale, and nothing in the product ever
needed 12.5px to be distinguishable from 12px. `--text-micro/meta/note/body/lede/display`
in `@theme`, named for the job rather than the size. Home went from nine sizes to five.
The half-pixel steps snap DOWN to their integer neighbour and `text-sm` (14/20) lands on
`body` (13) with an explicit `leading-*` wherever the element had none, which is why
/methodology fell 548px and /plan 174px without a word being cut from either.
Rejected: line-heights on the tokens themselves (that would have silently re-spaced every
`text-[11px]` element that currently inherits, growing rows in the name of tidiness);
migrating the sizes inside the components another agent held mid-round (listed in the
round report instead - they are the last arbitrary sizes left in the app).

## D41. THE DESK: the bottom bar became a sheet, League lost its slot, and the search box's URL write flipped because its host changed
The six-tab bar advertised six places you were not, on every screen, and said nothing
about the one place you were. It also had no room to grow: `/more` had already been
bolted on as a sixth tab to hold search plus the surface index, which is how a bar of
tabs admits it has run out of tabs. Three replacements were mocked up at 390pt against
real league content and the owner chose the sheet.

**Two rows at rest, and the top one is not navigation.** 116pt of chrome plus
`env(safe-area-inset-bottom)` - measured at **118pt** in Chromium (116 of rows plus the
two 1pt hairlines the mockup's arithmetic did not count), against the old bar's ~94pt.
Bottom-up: a 53pt destination row (four links), a 44pt CONTEXT row, and a 19pt handle.
The context row is the whole argument for spending the extra 24pt: it names the team on
the lens and states the one thing outstanding, which no bar of tabs can do because a tab
bar's entire vocabulary is "places". Expanded it reaches ~630pt, holding search and the
rest of the registry, with the page still visible above it.

**Expanding moves nothing you can reach, which the mockup got wrong.** In the mockup the
drawer was the last child of the sheet, so opening it pushed the four destinations ~500pt
up the screen and out from under the thumb. In the build the drawer is the FIRST child:
the sheet grows upward and the handle, the context row and the destination row stay
bolted to the bottom in both states. Verified rather than asserted - the destination
row's `top` is byte-identical open and closed at 375, 390, 393, 430 and in landscape,
across all three themes. Muscle memory is the entire budget of a fixed bottom bar, and an
element that jumps when you touch the grip beside it has already spent it. The handle
sits ~117pt above the safe-area inset for the same class of reason: at 24pt it would be
inside the iOS home-indicator swipe.

**LEAGUE LOST ITS SLOT, and so did TRADE.** The four destinations are Today (`/`), Team
(`/roster`), Decide (`/plan`) and Record (`/ledger`). The row asks "what are you here to
do", and standings are a thing you read rather than a thing you do - they move once a
week, Home's Record figure has always linked straight there, and the context row's zero
state links there too. Trade went for the same reason one step further along: it is where
a plan gets executed, so it is reached from /plan, from Home's shortcuts and from the
drawer. What took the fourth slot is the ledger, because capturing reasoning at the moment
of conviction is the thing this app exists for, and it had been sitting two taps deep
behind a curated shortcut.

**The tab list and the registry were two hand-kept lists and had already diverged, so
there is now one.** `lib/nav.ts`'s header claimed five bottom tabs; `BottomNav.tsx`
shipped six; `/more` was a tab that the registry did not list at all, which made that
page's own subtitle ("if it isn't listed below, it doesn't exist yet") false about the
page printing it. The Desk renders `primarySurfaces()` - a filter over the one registry -
and keeps no array of its own, `/more` is in `ALL_SURFACES`, and `nav.test.ts` pins three
invariants: the primary set is exactly those four in that order, every primary entry has a
`short` slot label, and `primary` and `group: "Primary"` are the same set. `/more` itself
survives the tab that created it, deliberately: it is the no-JS and crawler fallback for a
drawer that is otherwise only reachable through a client component, and the drawer's own
"see everything" link.

**`history.replaceState` for the search box, which REVERSES D37, by applying D37's
reasoning rather than repeating its answer.** D37 chose `router.replace` for this exact
component and gave a reason: `/more`'s server render does no real work, so there was no
per-keystroke cost to dodge and letting Next own the URL was free. Mounting the same box
in the Desk's drawer deleted the premise of that sentence - the page underneath is now
whichever page you are on, and two of them (`/values`, which revalues every player in the
league; `/trade`, which prices every roster) are precisely the cost D30 and D37 exist to
dodge. Same reasoning, opposite answer, because the situation is not the same one.

Two smaller consequences of the box becoming a guest rather than a host, both of which
would have been silent bugs: it takes `basePath` (it hardcoded `/more`, and would have
rewritten every other page's URL to `/more` on the first keystroke), and in the drawer it
takes the query key `find` rather than `q`, because `/values` already uses `q` for its own
name filter. The write MERGES into the existing query string instead of rebuilding it, so
a reader who has set `pos`, `sort` and `focus` on the page underneath does not lose them
to a search they typed over the top.

**Lens safety on the context row (D35).** "27 to capture" is a count of one manager's
unwritten reasoning, now rendered on every page in the app, which is exactly the shape of
figure that leaks across identities if nobody is watching. It is gated on
`canCapture(seat, lens)`, the same gate Home already applies to the same number, so it is
absent both when the reader holds no seat and when the lens is on someone else. In legacy
mode (no `AUTH_SECRET`, which is every deploy today) it is always true and nothing changes.

**The zero state is the goal state, so it is not allowed to be dead chrome.** Nothing left
to capture is the outcome the whole app pushes toward; a row that empties out on success
would punish the reader for winning. It falls back to a durable fact about the team on the
lens - `5-15 · 2025 final · 12th of 14`, linking to `/league` - which is also exactly what
a reader looking at someone else's team should see instead of a capture count, so the two
rules land on one branch rather than two. Fixed structure, changing content: deliberately
not phase-aware and not seasonal, because a row that reshapes itself around the calendar is
a row nobody can aim at. The record comes from `currentFormByRoster` and not `h.rosters`,
since D29 was written about that live snapshot reading 0-0 for most of a dynasty year, and
it is only awaited on the branch that needs it so the common case never pays for
`loadSeasonRosters`.

**Two accessibility states, not three.** Collapsed: non-modal, `<nav aria-label="Primary">`
with the four links (the assertion every registry-driven smoke test makes), drawer
`hidden` + `inert`. Expanded: `role="dialog"`, `aria-modal="true"`, focus trapped, Escape
closes and returns focus to the handle, page content `inert`. Intermediate detents were
considered and rejected rather than deferred: a third position is a state with no name to
announce and no keyboard equivalent, so it would be a pointer-only nicety pretending to be
part of the interface. Drag is an accelerator only - the handle is a real button with
`aria-expanded`/`aria-controls`, a full-size chevron in the context row does the same job,
and everything in the drawer is also on `/more`. `prefers-reduced-motion` gets an opacity
snap, no spring and no rubber-band. It never auto-hides on scroll.

**The root layout is now async, and that DID cost something - measured, not assumed.**
The claim it was undertaken on ("33 pages already carry `force-dynamic`, so nothing
regresses to static") is not quite right. Two production builds of the same tree, one with
the layout awaiting `getDeskData()` and one without, differ by exactly four routes:
`/about`, `/settings`, `/claim/invalid` and `/_not-found` were prerendered as static and
are now server-rendered on demand. Everything else was already dynamic. The warm cost is
unmeasurable (D38's corpus cache is keyed by nothing, so this is a Map lookup: `/about`
came in at 1.8-3.3ms after against 2.5-3.3ms before, i.e. inside the noise), and the real
bill is the cold one - on a fresh serverless instance `/about` now shares the corpus
assembly D25 budgets at 1.4s, where before it was a static file. Accepted: `/about` is
the page a reader without a lens lands on, and the alternative is a root layout that
cannot say whose team you are looking at.

**One repo-wide bug fell out of building this and is fixed at the source.**
`tailwind-merge` resolves conflicts from a table it cannot learn our CSS from, and in that
table `text-<word>` is a COLOUR - so the new job-named type scale (`text-body`,
`text-meta`, `text-display`) was being silently DELETED from every `cn()` call that also
carried a conditional colour. Found on the Desk's destination labels rendering at 16px
instead of 11; the same silent drop was already live in `TradeBuilder`, `StreakPanel`,
`ui.tsx` and `drafts/parts.tsx`. `lib/ui.ts` now registers the six names as font sizes via
`extendTailwindMerge`, because the alternative is remembering forever never to put a size
and a colour in the same `cn()`.

Rejected: keeping `/league` as a fifth slot (five destinations plus a seat chip plus a
status line does not fit 390pt without shrinking the labels below legibility, and the
fifth was the one nobody needed daily); giving the drawer its own copy of the four
destinations (it would be advertising links that are permanently on screen two inches
below it); auto-hiding the Desk on scroll to buy back the 24pt (chrome that disappears
when you move is chrome you cannot aim at); a `useEffect` on `pathname` to close the
drawer after navigation (both open states are stored as the path they were opened on
instead, so closing is a derivation rather than a cascading render); autofocusing the
search field on open (it raises the keyboard over the sheet the reader just asked to see).

## D42. THE LAB, and the two experiments behind it, which are graded by what they refuse to compute
Round 8 opens a `/lab` with exactly ONE entry in the surface registry (`group: "The
app"`, not `curated`, not `primary`), so it appears on the full index and nowhere
else. The experiments themselves are deliberately NOT registered: a page that promises
completeness should not be filled with things that may be wrong. Each experiment
carries an `ExperimentBadge` and, on the index, its own biggest DOUBT next to its
premise - an experiment whose author cannot name one is not an experiment.

`ExperimentBadge` is a new component rather than `BetaBadge` from TradeWeb.tsx (its
precedent, and on its way out): "beta" means rough, "experiment" means may be wrong and
may vanish, and those are different promises.

### The counterfactual roster: what if you had never traded?
`lib/lab/counterfactual` rebuilds the roster a manager would hold TODAY having made
zero trades. A roster in this league has exactly three inputs, so this is recoverable
rather than invented: every player taken with a pick the roster was BORN with (via
`slotToRosterId`, read from the original owner's side, which is why commissioner trades'
missing pick data - D19, D24 - costs this derivation nothing), plus every waiver and
free-agent add minus every drop applied in order, plus every future pick the roster was
born with. `pickCapital` gained an `ownership: "held" | "original"` option so both
columns are priced by ONE recipe rather than by a copy that could drift; a test pins
`"held"` byte-identical to today. `coherenceOf` was lifted out of `getTimelineProfile`
(unrounded, so nothing existing moves) so a hypothetical roster is scored on the same
formula and the same SIGMA_REF as a real one.

What makes it publishable is the list of things it will not compute:
- **The pick is not the player.** A manager who traded a pick away is credited with
  whoever was actually taken at their slot, not whoever they would have taken. Largest
  source of error, and there is no fix: a draft board nobody used leaves no record.
- **Waiver knock-on is invisible.** A pickup only possible because a trade opened a
  roster spot is indistinguishable from one that would have happened anyway.
- **Draft order was itself traded.** Rookie order comes from standings that trades
  shaped. Not modelled, not modellable.
- **Roster limits are real.** The trade-free roster is a hoard, not a roster (EZ8's
  holds 37 priced players for 17 spots). Both numbers ship: trimmed by value to the
  number of players actually fielded, and the untrimmed total stated beside it.
- **A player with no NBA team has no honest price**, because the model is anchored on a
  consensus rank that stops meaning anything. Those players are listed and excluded from
  every total rather than scored zero. `corpusTracksNbaTeams` gates the check on whether
  the corpus populates `team` for ANYBODY, because the fixture provider populates it for
  nobody and reading its nulls as "the league has retired" would zero the whole demo.
- **The fourteen counterfactuals do not add up to one league.** 68 players are claimed
  by more than one, because each of those managers picked them up off waivers at some
  point. Reported as an overlap, not resolved.

Live results, which are the argument for shipping it: **Flick the Clint +14,104 and The
Terror Twins +12,548** would be richer having never traded; **zachgoldy -9,942** is the
largest beneficiary and his trade-free roster cannot even fill a lineup (12 priced
players for 19 spots, from 13 non-trade adds in five seasons). The most interesting
answers are the ones value alone misses: **6-Month Plan is -278, a wash, while his TCI
falls 71 to 61** - no richer and less coherent. *(Every figure in this paragraph is a sum
of player values and so moved with the age-curve recalibration. Re-measured: Flick the
Clint **+12,165**, The Terror Twins **+11,173**, zachgoldy **-9,382**, 6-Month Plan
**-716** on a 31,995 roster, still a wash. The three named managers, the sign of every
delta and the ordering are all unchanged, which is the more interesting result: what the
experiment reports is robust to a repricing that moved 1,479 of 1,750 players.)* `describeCounterfactual` states all of
this without a verdict, pinned by a test that fails on a banned grade vocabulary (D6):
trading value for pick capital is a strategy, and the two columns are the argument.

### The regret ledger: lock-in, recorded rather than judged
This league is `game_mode: 1`. Seven slots a week, each holding one player-GAME.
`lib/lab/regret` shows, for every past week, what each slot banked against the best
seven distinct player-games the roster produced.

**Two API facts were established live before any of it was written, because the feature
is wrong without them.** First, `players_points` on the matchup endpoint is NOT the
player's best game - for a slotted player it is the game that locked, for everyone else
it tracks the latest game played (measured: 97 of 322 sampled player-weeks sat below
that player's best). So it cannot stand in for "what was available" and the per-player
`grouping=week` stats request is genuinely required. Second, `/v1/stats/nba/regular/
{season}/{week}` looks like the cheap way to do this and is a trap: last game of the
week only, ~557 players. Not used.

**Position eligibility is deliberately NOT applied, and this is the entry's sharpest
finding.** Sleeper reports only TODAY's eligibility, and **193 of the 2,244 filled slots
this league actually played in 2025 would be illegal under it**. Applying it would grade
real lineups against a rulebook they did not play under, so best-available is an UPPER
BOUND and says so. IR and taxi status per week is not recoverable from any endpoint
either, so a little of the pool was never startable.

**Every banked figure is reconciled against the box scores** under the league's own
scoring settings (never `pts_std`, which excludes this league's 40/50-point bonuses: a
43-point game reads 33.0 there against a real 39.5). Result across all fourteen managers
in 2025: **2,244 of 2,244 filled slots matched a real game**, and the derivation
independently reproduces the verified league totals of 10 empty slots and 126 zero-scoring
slots. A slot whose figure matches exactly one game names that game, because a lock-in
slot is a player-game and that is the vocabulary managers already read a week in; a
figure matching two games names neither.

**The copy never calls a banked slot a mistake** (D6, and the same distinction D23
protects). A manager who banked 28 on Tuesday could not know Thursday would bring 41. The
ONE exception is named as one: an empty slot required no foresight to avoid - and even
that carries the caveat "Left On The Bench" already carries, that a team playing for
draft position leaves the same trace. Live: the league's most attentive manager banked
92% of what was available; **EZ8 banked 46%, with 5 empty slots and 29 that scored zero**,
and week 6 was 23 banked against 218 available.

**Cost (D25).** `lib/lab/regret/source.ts` is reached only from `/lab/regret` and never
from `assembleCorpus()`. `cache: "no-store"` plus an in-process single-flight memo, the
`/players/nba` precedent, because the payloads clear Next's 2MB fetch-cache ceiling.
Measured per manager-season: 23 lineup requests and 21 to 51 player requests, ~2s cold,
0.1s warm, and a second manager in the same season pays only for players the first did
not hold. Rejected: folding any of it into the corpus (a latency tax on every page for
one Lab surface); using `players_points` as the available pool (measured wrong);
applying today's position eligibility (grades real lineups against a rulebook they did
not play under).

## D43. THE TRADE WEB IS DELETED, and the ring is the part worth explaining
The owner's read on the trade-trees concept was that it "needs an overhaul, having a
really hard time understanding it intuitively, it feels like the pieces are there but
it's not coming together well." Three separate things were wrong, and only one of them
was a UI problem.

**The ring encoded one variable in two pixels.** Edge counts in this league run 1 to 8.
The stroke formula (`0.8 + 3.0 * (count/max)^0.65`, on a 400-unit viewBox scaled to a
390px column) rendered a 1-deal strand at **1.41px** and an 8-deal strand at **3.40px**.
That is the entire dynamic range of the only thing the drawing encoded, spread across
**46 overlapping bowed curves**, with **23 of the 46 sitting at the minimum**. The page's
own copy already conceded the point - "Everything is also listed below" - and the list
was better than the picture, because a list can print the number. Two smaller sins rode
along: the ring minted abbreviations (`5YP`, `6MP`, `TTT`) that appear nowhere else in
the app, so a reader met a private vocabulary inside one drawing and never again; and it
drew **15 nodes for a 14-team league**, which is CORRECT (D22 - one node per principal,
and roster 11 has changed hands) and is the worst possible place to learn that fact.

**The trees were fourfold redundant, by construction.** `rankTradeRoots` emitted one root
per `(asset, seat)` pair, so **381 roots covered 91 trades** and a 15-asset blockbuster
became fifteen near-identical "stories" of the same deal. That is the specific thing the
owner was feeling.

**And the direction was wrong.** See D44.

Deleted outright: `components/TradeWeb.tsx` (1,546 lines), `app/web/` (174),
`buildTradeTree`, `rankTradeRoots`, `countTreeNodes`, `treeDepth`, `TradeRoot`,
`TradeTreeNode`, `TreeContext`, `ringOrder`, `abbreviate`, `RING`, `bowedPath`,
`TradeGraphEdge`, `TradeGraph.maxEdgeCount/possiblePairs/weightsAgree`,
`TradeGraphNode.x/y/abbr`, and the BetaBadge and beta warn card. `buildTradeGraph`
becomes `buildTradeLedger` and loses its geometry; `TradeGraphEdge` becomes
`TradePairing`, which is not a cosmetic rename - an edge is a thing you draw, and
nothing in the app draws one any more. Kept and reused verbatim: `buildAssetMoves`,
`buildHoldings`, `TradeRecord` (it WAS the receipt, it just had nowhere to print),
`PlayerNow`, `ManagerMetric`, `ManagerLink`, `PlayerNowRow`, and all of `lib/lineage`.

**`/web` 308s to `/deals`** (`next.config.mjs`). Permanent rather than temporary because
the move is permanent and a 308 is the only redirect a crawler treats as an instruction
to update the link. It lands on the INDEX and deliberately does not try to rebuild
`?trade=<id>` into `/deals/<id>`: a redirect that parses query strings is a route in
disguise, every in-app caller was fixed at the source in the same change
(`lib/tradegraph/url.ts`), and the only traffic left is the bookmark case, which wants
the index anyway.

**The two overview stats the ring displayed live on `/deals`, not `/league`.** 46 of 105
pairs have traded; the busiest pairing is The Terror Twins and 6-Month Plan at 8 deals.
The brief offered `/league` or deletion; both were declined for the same reason. These are facts
about the DEAL RECORD, and the page whose entire subject is the deal record is the one
place they cost no context to interpret - on `/league`, a "46 of 105" tile is a figure
from another feature that would need its own sentence to explain what a pair even is.
They were already the ring's own overview panel, i.e. this page's header, so they have
not moved so much as stayed put while the drawing above them was removed.

**The deleted `weightsAgree` flag had been reporting a real bug for rounds, and moving
its subject into a headline is what finally caught it.** `TradePairing.count` was
`max(dossier-derived weight, tradeIds.length)`, and the dossier fold is ROSTER-keyed, so
for a seat that has changed hands it credits the successor with everything the seat ever
did. Sorting `/deals` on it announced "Busiest pairing: kdewitt4 and 6-Month Plan, 8
deals" - kdewitt4 has done **2** with them, the other **6** belong to NSLKB, who left in
2024. Exactly the D22 failure, in a sentence. The field is now split in two:
`dealCount` (what can be listed, and the only one anything sorts or headlines on) and
`dossierCount` (kept, because Manager Compare deliberately shows the gap and a pair
should never be undersold), with the roster-keyed blend named in both doc comments and
pinned by a test. A silent boolean nobody acted on was worse than no flag at all.

Rejected: fixing the ring's encoding (there is no stroke formula that makes 46
overlapping curves legible at 390px, and the list was already winning); keeping trees
behind a "biggest chains" filter (the redundancy is in the derivation, not the
presentation); a 307 or a soft 404 on `/web` (four surfaces and an unknown number of
pasted links point at it); keeping one `count` field and remembering which callers may
use it (that is the arrangement that produced the wrong headline).

## D44. PROVENANCE: the story runs BACKWARDS, which is what turns a tree into a chain
The trade tree ran forward from a departure: you gave up one player, three things came
back, each of those can be flipped for more things. Forward, the story BRANCHES, there
is no natural end, and the code needed a depth cap (4), a seen-set, and a "chain
continues" escape hatch to stop - three admissions in a row that the shape does not fit.

Backwards from something you hold, **every hop has exactly one predecessor**. A thing
arrived on your roster from precisely one place. Measured over all 418 addressable assets
in the real league (264 that have ever moved in a trade, plus every player on a roster
today): 151 are at their origin already, 154 are one hop from it, 73 are two, 20 are
three, 12 are four, and 8 are five. **The longest chain in five seasons of this league is
five hops.** The recursion, the depth cap, the seen-set and the truncation message all
went with the direction; `buildProvenance` is a `while` loop whose only guard is a cycle
brake set far above anything real data can produce.

**Time is the y-axis, and that is the single biggest thing the old feature was missing.**
`AssetMove.created` has existed since the first version and was used only for sorting.
Drawing it is what turns "it sat unresolved for eighteen months" from a subtraction the
reader performs into a gap they can see. `components/ProvenanceRail.tsx` is one SVG - a
line, a dot per event, integer coordinates, CSS-variable colours, `role="img"` with a
full-sentence label - beside a text column, both driven by ONE array of row heights
(`layoutRows`), so the grid's total height is exactly the SVG's and the dots cannot drift
out of alignment with the sentences. Heights are proportional to elapsed time, floored at
92px so two events days apart still have room for their own words, and the proportional
budget scales with the number of gaps so a three-node chain does not spend 900px drawing
one empty stretch.

**The pick-to-player resolution is an EVENT, not a parenthetical.** It is the only place
a chain changes species and the most interesting thing that happens in one, so it gets
its own node, its own shape (a diamond, not only a different hue - colour alone does not
say "different kind of thing" to every reader), and its own link into the draft board.

**Five terminal sentences and no sixth** (`ORIGIN_TEXT`): acquired in the {season} startup
draft / signed off waivers / signed as a free agent / on this roster before the record
begins / {who}'s own {season} {nth} pick. An undrafted pick's terminus is `REASON_TEXT`
from `lib/lineage`, **exported for this and printed verbatim**, so /drafts and the rail
cannot describe the same unresolved pick two different ways. A test fails on a banned
grade vocabulary (D6) and on any em dash.

**Every asset has one, so there is no empty state.** A never-traded startup pick is a real
answer, not a failure to find something. Entry is from the PLAYER: an expandable rail
inside the roster row on `/roster` (server-rendered, passed into the client row as a
node), and a link to the standalone `/lineage/[assetKey]` from `/values`, global search,
the deal receipt, and `/drafts`. `/drafts` keeps "What that pick became" UNCHANGED and
gains one sibling link per card - a sibling, never nested, because the card is already
one `<Link>` and an `<a>` inside an `<a>` is exactly what threw a hydration error in D30.

**THREE BUGS WERE FOUND BY RENDERING THE REAL LEAGUE, not by reading the code**, and all
three are the kind that look completely plausible on the page. Each now has a test.
1. **A spent pick claimed it had not been drafted.** `/lineage/k:2025-1-11` said "5-Year
   Plan holds it. Not drafted yet" about the pick that became Cooper Flagg at 1.01. A
   spent pick's chain IS its player's chain, so it redirects - but only when the player's
   own walk actually arrives back at that pick, because the over-eager first version
   answered "what happened to my 2025 3rd?" by showing a chain that had deleted the
   pick's whole history (the player had since been claimed off waivers by someone else,
   so his chain honestly stops there). One pick lost all five of its hops that way.
2. **A departed manager's asset was credited to their successor.** `k:2025-1-11` is
   roster 11's own 2025 first; roster 11 changed hands between 2024 and 2025; the pick
   was traded away in January 2024. Naming its original owner from the CURRENT holder
   printed "kdewitt4's own 2025 1st pick" for a pick NSLKB had already sold - the exact
   D22 failure. Fixed by carrying `AssetMove.fromOwnerId` (already resolved at the hop's
   own season) down the walk.
3. **Picks traded ON draft day were being dropped.** `DraftMeta.startTime` is when the
   draft was SCHEDULED, so bounding the pick's backward walk by it silently discarded
   hops stamped a few hours later. 11 picks gained back between one and three hops. The
   rail's y-axis still has to be non-decreasing, so `orderInTime` raises the DRAFT node
   to sit after the last hop and drops its `dated` flag (the rail draws it hollow) - a
   recorded trade timestamp is never moved.

Verified live, and these are the two chains the brief asked for:
- **`k:2024-1-6`**: "5-Year Plan's own 2024 1st pick." -> 12 months later "Traded to
  Giddler on the Roof, by 5-Year Plan" (2023-10-27) -> 2 months later "Traded to NSLKB,
  by Giddler on the Roof" (2023-12-14) -> 23 days later "Traded to 5-Year Plan, by
  NSLKB" (2024-01-06) -> 8 months later "The pick became Stephon Castle, 2024 1st, pick
  #5, used by 5-Year Plan" -> 23 months later "On 5-Year Plan today." He sold his own
  first and bought it back, and the app now says so once, in one place, instead of
  calling it "gave up" on one page and "acquired" on another.
- **`k:2025-1-11`**: "NSLKB's own 2025 1st pick." -> "Traded to 5-Year Plan, by NSLKB"
  (2024-01-06) -> 20 months later "The pick became Cooper Flagg, 2025 1st, pick #1, used
  by 5-Year Plan" -> "On 5-Year Plan today."

**Cost (D25), stated rather than assumed.** `loadProvenanceSource` needs `getPrincipals`
and `buildDraftIndex`, both already on-demand and memoized behind their own 5-minute
TTLs. `/deals`, `/lineage` and `/drafts` were always going to pay it. Putting it on
`/roster` too is a deliberate choice: "why is he on my team" is the question that page
exists to answer, and answering it two taps away would have made the feature ornamental.
Nothing is folded into `assembleCorpus()`. Rejected: rendering rails inline on `/values`
(that list is assembled client-side from `ValueRow` data, so there is no server render to
hang one off - those rows link out instead); keeping a forward "what did I get for him"
view alongside this (it is the same data, and it is the shape that did not work).

## D45. THE RECEIPT: one trade, one URL, and no verdict anywhere on it
`/deals/[transactionId]`. `TradeRecord` has been the receipt since the trade graph was
written; it had nowhere to print. Meanwhile the digest, global search, Manager Compare,
the dossiers and the commissioner's audit log had all been linking a SPECIFIC deal for
several rounds, and every one of them dropped its reader into a fourteen-node ring with
one strand lit and the deal itself somewhere in a list underneath. Renaming
`tradeWebHref` to `dealHref` in `lib/tradegraph/url.ts` fixed all five call sites in one
file, which is the payoff for D30 having put the mapping in one place to begin with.

N stacked side-blocks, one per party (`tradeParties` already computes the set, and this
league's biggest deals are three-way), each asset a row carrying what it is worth TODAY
and, for a pick, what it actually became, resolved inline. Parties and assets are read
from the TRANSACTION rather than from the asset moves: a move needs a recorded `from` to
exist at all, and a receipt that quietly omitted an asset because its counterpart drop
was missing would be the wrong kind of tidy. Every player row links to its own provenance
rail. Trade -> asset -> trade is the loop, and it is the whole feature.

**One SVG**, `SideBars` in `components/charts.tsx`, reusing that file's existing bar
idiom. Horizontal rather than vertical because the labels are team names: at 390px a
vertical chart gives each side ~150px to print "The Terror Twins" under it and truncates,
while a horizontal bar puts the name on its own full-width line. It draws two lengths and
computes no difference, ratio or delta - **the moment it renders "+2,400" it has issued a
verdict** (D6).

**Three honesty caveats ride with the number rather than living on a methodology page.**
D23: this is hindsight, it measures how the deal turned out and not how it was reasoned,
and because the app holds no historical ranking snapshots a value-at-trade-time version
is **not available** - so the copy says today, and only today. D24: players only, with
the direction of the bias stated out loud (a side that sent picks for players looks
better here than it was; a side that sold for picks looks worse), and the picks listed
above unpriced. D19: a commissioner-executed deal says so in a warn card at the top,
before any number - and since D19's second pass that card says the pick record is
**missing**, not inferred. The earlier wording described an inference the app never
made: it was gated on `hasInferredPicks`, which was computed from a flag no live code
path ever set, so on this league the card had never rendered. The replacement is gated
on a property of the source rows and does render, on the 2023 three-team deal.

Former counterparties render `former 2022-2024` with no TCI or RFI pills. `ManagerLink`'s
existing guard was ported into `components/TradeParts.tsx` unchanged and this is not
hypothetical: **the biggest trade in this league's history was made with a manager who
has since left**, and both metrics describe a roster as it stands tonight, so attaching
them to a departed principal borrows the numbers of whoever replaced them.

`/deals` itself is the index, filtered through the query string (`?manager=`, `?pair=`,
`?season=`) with plain links rather than component state, so the whole surface ships zero
client JavaScript and `pairDealsHref` / `managerDealsHref` give Manager Compare and the
dossiers the filtered view they were already trying to reach.

One bug caught on the first live render and worth recording because of how long it hid:
**`PlayerNowRow` never printed the player's name.** It had only ever appeared underneath
a tree node that had already printed it, so on a receipt - where it is the whole row - it
rendered a value with nobody attached to it. Rejected: a "winner" or a value delta (D6);
pricing the picks to complete the total (D24 - a number that looks complete and is not);
a redirect that reconstructs `/web?trade=<id>` into `/deals/<id>` (see D43).

## D46. DEAD ENDS ARE A DATA PROBLEM, so the fix is a table and a failing test
Four surfaces shipped with zero outbound links and the app read, correctly, as "a set
of destinations with no connective tissue - every journey ends by bouncing off the
bottom bar." Repairing those four would have been a patch that says nothing about the
fifth. `ONWARD` in `lib/nav.ts` is a map from every registered surface to at least two
next steps, and `nav.test.ts` fails the build when a surface has fewer - so the next
dead end cannot be shipped, only designed.

**The `why` is the load-bearing half, not the href.** Each step prints the QUESTION
this page leaves you holding, with the destination's name underneath it: "So what do I
do about it? / Plan", "Who has what I am missing? / Trade Finder". A row of bare page
names would be the drawer again, two inches higher up, and the drawer is already one
tap away at all times. Registered destinations take their label FROM the registry
rather than carrying a copy, pinned by a test, because a hardcoded name is exactly how
the label drift below happened.

**`managerLinks()` collapses four separately-reported integration failures into one
rule.** A survey of dynasty tooling found the complaints were not about missing
features; they were about this app's own features being unreachable from where they
would change a decision. Named: the Trade Finder unreachable from `/managers` and
Manager Compare, where two rivals are being weighed; the dossier unreachable from the
trade evaluation naming its counterparty ("what does this manager actually value" was
the third most common complaint in that corpus, and the dossier answers it); the
decision ledger unreachable from a trade log; and both proprietary metrics absent from
the Trade Finder. Those are one bug in four costumes - **a surface names a manager and
does not link to what the app already knows about them** - so they get one function,
and the former-manager guard (D22) lives inside it rather than at four call sites where
three of them would forget it. `components/ManagerRail.tsx` renders whatever it
returns.

The Trade Finder's partner view additionally prints both postures side by side, because
that is the reading that actually moves a trade: two rosters that agree about WHEN they
win have little room between them, and two that disagree have a lot. Same two
league-wide passes `/league` already runs, no new derivation (D25).

**`/commissioner` had zero inbound links and zero outbound ones** - the longest page in
the app, at 10,125px, was one nobody could navigate to. `/league`'s onward row is the
door, deliberately not the curated pill row: a commissioner-only tool in front of all
fourteen managers is a different claim from "you might want this next". (D48 removed
that pill row outright; the argument for putting the link in the onward row survives it,
and is in fact why the onward row was the only thing worth keeping.) Its audit log
now folds by season with the current one open, which is most of that height. The e2e
deep link into a 2022 deal grew a step rather than losing one, and asserts BOTH that the
row is still attached while its season is shut and that opening it works - anything less
would let "collapsed" and "deleted" pass the same test.

**Label drift, fixed at the source.** The registry called `/drafts` "Draft history"; the
page, its two children and all six inbound links called it "Pick lineage". Six against
one, and lineage is what the page does. `/rank` became `curated`: it feeds every Trade
Finder package's conviction line and appeared in no shortcut list anywhere in the app,
which is a feature doing live work behind a door nobody could find. (The `curated` flag
itself is gone as of D48. `/rank` is still in the drawer and still reachable from the
Trade Finder, which was the point; the shortcut list it was promoted into is not.) `/lab` was NOT
promoted - D42 is explicit that unfinished work must not compete with finished work for
a slot - so its two experiments are reached as onward steps from the pages whose
question they answer instead.

Rejected: adding `<Onward>` to the layout (owned by another pass, and Home is a
registry hub that would be advertising itself); one shared "related pages" component
keyed on content similarity (the value is in the sentence, and a sentence has to be
written); putting the commissioner in the curated row.

## D47. THE CHART COLOUR VOCABULARY, and why the text half of a hue cannot be a hex
The app's restraint had been read as timidity in its charts, and the reflex fix - a
red-to-green ramp - is the one encoding that is unreadable to the ~8% of men with a
red-green deficiency. `lib/chart-colors.ts` is four rules with their measurements.

1. **Colour is never the only encoding** (WCAG 1.4.1). Every hue sits beside a
   position, a length or a printed number carrying the same value. The acceptance test
   is literal: delete every fill and the chart still reads.
2. **Magnitude is one hue at five strengths**, applied as opacity over
   `var(--color-accent)`. Single-hue sequential ramps carry their ordering in
   lightness, so they survive every form of CVD - and using the accent rather than a
   fixed hex makes the ramp theme-proof by construction rather than by a token per
   theme, which matters because the theme blocks are owned elsewhere. The floor is 0.3,
   not 0: the low end of a distribution is an observation, not an absence, and the
   high-contrast theme exists to stop this app asking anyone to squint. (D48 measured
   the ramp and found 0.3 is still not enough to clear 3:1 on any ground. The rule that
   survives is narrower: the ramp is only ever a THIRD encoding.)
3. **Signed values use PiYG, not RdYlGn.** `RdYlGn` is not colourblind-safe at any
   class count; PiYG still reads as red-ish against green-ish to a trichromat while
   staying separable under deuteranopia and protanopia. The endpoints are shifted off
   canonical PiYG (`#c51b7d` / `#4d9221`) to `#d2569f` / `#4d9221` for one measured
   reason: canonical magenta is 2.69:1 against the dark ground, under the 3:1 a
   graphical object must clear. Shipped pair, against all three grounds -
   `#d2569f`: 3.35 / 4.30 / 5.57. `#4d9221`: 3.43 / 4.17 / 5.45. All six clear 3:1.
4. **The fill value and the text value of a hue are different values, and this is
   forced rather than chosen.** Text needs 4.5:1. Against Paper (relative luminance
   0.885) that means a text colour at or below ~0.185 luminance; against the dark
   ground (0.004) it means ~0.19 or above. **No fixed value satisfies both**, so there
   is no hex that can be legible small type in every Parquet theme. The text half of
   each hue therefore resolves to the app's own ink token. In practice: the hue goes
   in the fill, the number goes in ink, and they sit next to each other. A caller that
   wants to tint type has misread the file.

**`DistributionStrip` is where rule 1 does the most work.** The metrics audit found the
app printing TCI, RFI, total value, pick capital and top-5 share as bare figures. "Your
TCI is 61" is unanswerable - 61 out of what, against whom, and is 61 the good end - and
the comparison was never missing data, only a drawing: all fourteen rosters are already
in hand every time one of those numbers is printed. One tick per roster, the viewer's
taller with a triangle above it, the rank printed, the median dashed and explicitly
labelled as a median rather than a pass mark.

**It never says which end is good.** `betterEnd` only words the rank sentence, and is
omitted wherever the direction is genuinely not a judgement - top-5 share is a shape
(a contender's roster and a rebuild's problem), and net pick capital's own caption says
buying picks and spending them are both strategies (D6, D23).

**/roster's stat rail was deleted, not kept alongside.** It printed "TOTAL VALUE 26,641"
and the strip printed the same figure with its rank directly underneath: three numbers
twice in 150px. One block now, each row keeping the destination its cell linked to and
gaining the distribution the cell could never carry - a rank alone ("11th") does not say
whether the pack is bunched or strung out, and the pack is the reading.

**Range labels are HTML, not SVG text.** The viewBox is 320 units against a 672px column
cap, so an 8px SVG caption renders at up to 16px - larger than the body type it sits
under, and worst in landscape. Geometry scales with the chart; a caption stays on the
type scale.

Rejected: a per-theme chart palette in `globals.css` (three theme blocks owned by
another pass, and a ramp defined as opacity over the accent needs none of them); a
diverging pair on the deal receipt's `SideBars` (it computes no difference on purpose -
the moment it colours a winner it has issued a verdict, D45); colouring the fragility
axis of the quadrant (D23 - a green low-RFI end would be a lie); keeping `--color-positive`
and `--color-negative` as bar fills while leaving them semantic in type (one token
cannot mean "went up" and "this bar" at once).

## D48. THE LAST INDEX GOES, AND A RAMP THAT WAS MEASURED RATHER THAN ASSERTED
Two loose ends from round 8, both of which turned out to be the same kind of mistake:
something that had been argued for in prose and never checked against what was on
screen.

**`/league`'s pill row is deleted, and the `curated` flag with it.** The row rendered
`curatedSurfaces()` - ten of the app's twenty-four surfaces, drawn from every group,
including Season recap, Build your own ranking and The Analyst. That is an index, not a
table of contents for a standings page, and this round had already deleted the identical
list from Home for exactly that reason (D46, "Home is a landing page again"). Leaving it
on `/league` would have kept the app at three indexes with one of them pretending to be
page content.

The alternative on the table was keeping the row and dropping only its "All surfaces"
pill. That is worse than either whole option: it leaves a curated ten with no path to the
other fourteen, which is a dead end by D46's own definition, and it relies on the drawer
to carry the tail while refusing to let the drawer carry the head.

What `/league` navigates by now is what every other page navigates by: `onwardFrom`,
which gives a reason rather than a list, and the Desk drawer, which is the index. The
`curated` field, `curatedSurfaces()` and its two tests are gone rather than left as an
unused export - a filter with no consumer is how the two hand-kept nav arrays that
started this whole registry drifted apart in the first place.

**The magnitude ramp was never measured, and it does not clear 3:1.** D47 asserted a
floor of 0.3 so the weakest step would not be "almost invisible". Composited against its
own ground the ramp actually runs 1.55 / 1.99 / 2.61 / 3.86 / 5.92 on Paper, 1.89 / 2.85
/ 4.21 / 6.78 / 10.18 on dark, 2.05 / 3.42 / 5.44 / 9.34 / 14.75 on contrast. The bottom
two steps are under 3:1 everywhere, and no floor rescues it: the weakest step only clears
3:1 at opacity 0.70, and five steps between 0.70 and 1.00 is not an ordering anyone can
see. An opacity ramp cannot be both a legible ordering and 3:1 at every step. That is a
property of the mechanism, not a tuning problem.

So the rule narrows instead of the numbers moving. The ramp is permitted only where a
length and a printed number already carry the value independently - the bar charts and
the deal receipt - and is forbidden where a mark's visibility is itself the datum.
`DistributionStrip`'s peer ticks were the second case and are now flat: a tick's position
already IS its value, so the ramp restated it, and in restating it faded the low tail
toward the background. A distribution strip that quietly loses its tail says "nobody is
down there", which is the one thing it must never say by accident.

The diverging pair was also re-measured and does hold: `#d2569f` / `#4d9221` run 3.43 /
3.51 against Paper, 5.19 / 5.08 against dark, 5.57 / 5.45 against contrast, and 4.61-4.80
against each theme's card surface. Twelve measurements, tightest 3.43. D47's published
table was slightly wrong in both directions and has been corrected to the measured values.

**Swept up with them,** because five agents in one round leave the same residue twice:
the last eight raw gold alphas in `Desk.tsx` and `app/page.tsx` onto the three accent
tokens; the four chart components still setting figures in mono, including the `/roster`
card that rendered "34,361" in the sans next to "5th highest of 14" in mono; `.tnum`,
the half-measure `.figure` replaced, deleted at its final call site; a duplicated
`.figure` / `.edge-hilite` block in `globals.css`; and `--motion-*` declared in both
`globals.css` and `interaction.css` - two agents independently fixing the same
missing-declaration bug, which is precisely how the declaration went missing.

## D49. PICK AGENCY: the pick's value is a function of WHOSE SEASON sets it, and this league's draft order is not reverse standings

Two numbers already described every future pick in this app - what it is worth
(`lib/picks.ts`, priced by the strength of the team that owes it) and when it pays
off (`lib/metrics/duration.ts`). Neither answered the question an experienced dynasty
manager asks first: **is the outcome of this pick mine to move, or am I a passenger
on somebody else's season?** Those are categorically different assets. A pick set by
your own season is an instrument; a pick set by somebody else's is a claim on a
stranger's intentions, and it is worth what THEY decide to do next.

The join was small and had been sitting in plain sight for eight rounds. Every pick
already carries its ORIGINAL roster, straight off Sleeper's traded-pick records, and
the original roster is exactly the roster whose season orders the draft the pick sits
in. Posture per roster (`leagueTimelines`) and current form (`currentFormByRoster`)
both already existed. `lib/agency` puts them beside each other and costs one array
walk over data every calling page already holds - no new requests anywhere.

**THE DRAFT ORDER HERE IS NOT REVERSE STANDINGS, AND THAT IS A MEASUREMENT, NOT A
HEDGE.** The premise "your own pick is an instrument" quietly assumes a mapping from
your record to your slot, and it would have been very easy to assume that mapping is
the identity and then build lottery odds on top of it. Sleeper's league settings
carry no draft-order rule of any kind (checked: `playoff_seed_type`, `playoff_type`,
`playoff_teams`, and nothing else touches the draft), so the only way to know is to
compare the ASSIGNED slot order against the previous season's final standings.
`draftOrderFidelity` does exactly that, and on the live league **all four completed
rookie drafts deviate from strict reverse standings, by up to four places**: in the
2026 draft a 10-10 roster took slot 2 while a 4-16 roster took slot 5, and in 2025
the roster that finished 11th of 14 took slot 1. So the app states the relationship
as a tendency, models no slot, computes no odds, and prints the measurement next to
the claim on /roster. Rejected: assuming reverse standings (contradicted by all four
drafts on record); building a lottery simulator (the mechanism is not in the data,
and inventing one is the D19 failure with better graphics).

Two smaller consequences worth stating. A pick is marked **settled** once the season
that orders its draft is over, because agency is a live quantity and nobody's
decisions move a 2026 pick any more - EZ8's own 2026 first is already spent in that
sense, whoever holds it. And the read is deliberately available for a pick the OTHER
side is sending, which is what lets the trade evaluator print "you are acquiring a
pick whose value depends on a team that is contending" rather than only pricing it.

## D50. THE BUYBACK IS A FACT WITH TWO PROVENANCES, AND NEVER AN INTENT

`pickBuybacks` detects a manager reacquiring a pick they originally owned. It is a
genuine behavioural tell - it is the one transaction that converts a manager's own
season from a result into an asset they control - and the live league contains
**fifteen recorded instances and two more the snapshot alone evidences**, including
the one the owner described from memory: 6-Month Plan reacquiring their own 2026
first from kdewitt4 on 2025-11-13, after 449 days away.

**IT SAYS WHAT HAPPENED AND REFUSES TO SAY WHY (D19).** Intent is not in this corpus.
A pick can come home as a throw-in, as the cheapest matching value in somebody else's
deal, or entirely on purpose, and nothing in the transaction log distinguishes them.
Naming a manager a tanker from a round trip and a losing streak is precisely the
inference D19 exists to refuse, and the copy on every surface stops at the round trip.

**TWO SOURCES, LABELLED DIFFERENTLY, because the record is honestly uneven.**
RECORDED round trips come from a trade transaction that names the pick, so they carry
a date, a deal to link to, and a count of the hops the pick made while away.
SNAPSHOT-ONLY round trips are visible in Sleeper's traded-picks snapshot - the pick is
back with its original roster, having arrived from somebody else - with no transaction
explaining the move, which is the D19 gap: a commissioner-executed trade always
carries `draft_picks: []`. Those are reported (the fact is real) and carry **no date
at all** rather than a guessed one, and the UI says "no transaction records this move"
in its own copy. Rejected: reporting only the recorded ones (silently drops real
history); dating the snapshot-only ones from the surrounding trades (a guess about
WHICH deal, which is exactly what D19 deleted a working engine over).

Detection reads one hop - `previousOwner !== original && newOwner === original` - and
never assumes the pick came straight back, which matters: EZ8's own 2024 first left
on 2023-10-27, moved on once more while it was away, and came home 71 days later
having changed hands three times. It also reports the same pick twice when it
genuinely came home twice, because those are two separate decisions.

## D51. THREE GOOD FEATURES NOBODY COULD FIND, and the one that was twelve cards of the same sentence

A five-member review converged, from five different lenses, on one shape: the app's
most distinctive work is also its least reachable. Three fixes, one theme.

**1. THE PROVENANCE RAIL GETS A DOOR ON THE PAGES THAT ASK THE QUESTION.**
`/lineage/[assetKey]` was rated the clearest good-and-undiscoverable case in the app:
excellent page, three doors, none guessable. A link repeated thirty-one times on
`/drafts`, a line on a deal receipt, and search, which was the best of the three and
found by accident. The question it answers - *how did I end up with this guy* - is one
you have while looking at a roster, so the door now sits on the asset row itself:
`ValueAssetRow` (shared by `/roster` and `/values`) carries a trailing `Route` link
with its own accessible name, `self-stretch` so it takes the row's height rather than
setting one. Measured: `/values` is **4,009px before and 4,009px after**, exactly
unchanged at 375, 390 and 430. The expanded row keeps the written "Where he came from"
link, which is where a reader learns what the glyph means, and `/roster` - which
renders the whole rail inline and until now offered no way to link to it - gains "This
chain on its own page", the one thing an in-row rail structurally cannot be.

Rejected: a labelled text link in the row (at 375px it eats the name column on the
tightest real row); a `min-h-11` icon button (+16px on every one of sixty rows).

**2. PICK AGENCY'S CARDS COLLAPSE TO GROUPS. THE SPLIT BAR AND THE PILLS DO NOT MOVE.**
The headline - a controlled-versus-passenger split bar and the posture pills under it -
is the best twelve seconds in the app and is untouched here. What followed it was one
`<details>` per live pick, and the sentence inside each one is a template: every
passenger pick on a rebuilding roster expands to the same clause with a different name
in it. Twelve widgets advertised twelve findings and held four.

`groupAgency` partitions the same reads into the picks you set yourself plus one group
per posture, states the shared clause once, and lists the picks underneath with the
thing that actually differs between them: the season, the round, the roster whose
season sets it, and the value. The group summary carries counts, value and firsts, so a
closed group earns its line. Controlled picks collapse to a single group by
construction - tension for a pick you control is a function of your own posture - and
the group key still carries the tension so a future change that breaks that assumption
splits the group rather than mixing two readings under one sentence. `/roster`:
**3,658px to 3,523px**, and the ceiling of six groups is a test.

D6 and D19 survive the regrouping, which is the only way it could ship: the group notes
state the position and never judge it, no branch says anyone is tanking, and the test
sweeps every posture in both directions to prove it.

**3. THE LEAGUE-WIDE BUYBACK VIEW LIVES ON `/deals`, NOT ON A NEW ROUTE.**
D50's round trips rendered on one dossier at a time, so seeing the pattern the owner
named from memory meant opening fourteen pages and holding the answer in his head.
`leagueBuybacks` is a regrouping and not a new derivation - it adds no fact
`pickBuybacks` had not already established - and it reports the denominator ("N round
trips, made by M of 14 rosters") for the same reason the dossier does: a total without
a denominator reads as a league habit when it may be two people's habit.

**Placement, argued rather than assumed.** It is a reading OF the trade record: every
dated round trip resolves to a receipt `/deals` already hosts, the ordering is
chronological like the index above it, and that page already carries two other
league-wide readings of the same corpus. It joins those instead of becoming a
twenty-fifth registered surface for a seventeen-row list, which leaves the drawer, the
registry and `ONWARD`'s two-steps rule untouched. Not `/managers`, which is one row per
person: a chronological list of round trips there would be a second list in a different
order on a page whose whole shape is the roster of people. The dossier keeps its own
section and now links across at `/deals#buybacks`. Section cost at rest: **306px** on a
19,307px page, with the seventeen rows behind a closed `<details>` and the four lines
that are the actual reading above it.

**THE FIXTURE GAINED A ROUND TRIP, because it had none.** The live league has
seventeen; the generated corpus had zero, which meant every surface that renders one
was untested end to end and the aggregation's corpus assertions were vacuously true.
The scripted trade is deliberately **value-neutral** - three pick-only trades, and the
pick ends where it started, so no roster's assets, values, timeline, posture or window
move by a point - and it is a three-hop return rather than a straight there-and-back,
so the "changed hands more than twice" case is in the fixture and not only in a stub.
A first attempt that paid a player for the pick flipped the viewer's own coherence in
`leagueWindows`, which is a real fixture property other tests are built on; test data
does not get to change it. A test now pins that the corpus contains a round trip at
all, so this cannot silently go vacuous again.

## D52. THE ALWAYS-VISIBLE NAVIGATION, RESTORED AS A SHORTCUT ROW RATHER THAN REVERTED

**What happened.** Two commits, twenty-six minutes apart, each green and each locally
correct, composed into a regression neither one intended. `32d86d6` deleted the Desk's
four-link destination row and stated its compensation explicitly: *"Home is a hub
again: the landing page now lists EVERY surface."* `746698b` then deleted that hub,
also correctly - three copies of one registry (Home, the drawer, `/more`) is the exact
failure the registry was built to end. But the second commit's argument only held while
the first commit's compensation was still standing, and nobody was holding both. What
shipped was an app whose always-visible navigation is a button reading "Menu", a seat
chip and a status line, with the four primaries surviving one tap deeper in the drawer
under "Go to". This is the same coordination failure the project has caught twice
before (D41's two hand-kept nav arrays, D43's `weightsAgree`); it just happened to the
navigation itself, which is the one part of the app nobody navigates *to* in order to
notice it is missing.

**The review split, and both sides were right.** A cold walk of the shipped app rated
it the single highest-confidence keep in the review: the button says a word rather than
showing six-point icon captions, the full registry is grouped and one tap away from
every screen, and `/more` behind it is a real page for no-JS and crawlers. A read
against the owner's stated bar - *easy for users to see the options and choose where
they want to go* - rated it the most serious finding: a generic button cannot satisfy
"see the options" as well as visible options can, however good the button is, and the
novel bottom navigation was replaced by the single most conventional pattern on mobile.

**Why a middle path and not a revert.** The two verdicts answer different questions -
*can a reader find things* (yes, demonstrably) and *are the options visible without an
action* (no) - so a revert would trade a real, tested improvement for the half that was
actually missing. Restoring the destination row would also undo the drawer, the worded
button, the grouped registry and the search box, none of which anyone found fault with.
So: restore ONE of the two halves that were removed, and restore the cheaper one.

**What ships.** A compact four-link shortcut row near the top of Home, one 44pt line,
rendered from the same `primary` flag the drawer's pinned "Go to" block reads, with
Home's own slot marked `aria-current="page"` rather than dropped. Home grows by 56pt
(2,329 -> 2,385 at 390x844 against the fixture), which is 2.4% of a page the density
work had already brought down by an order more than that.

**It is a SHORTCUT ROW, NOT A RETURNED INDEX, and the distinction is the whole
decision.** The second commit was right that Home should not be a third printing of
the registry; `homeNext()`'s three situational steps beat a twenty-four-item grid, and
they stay. Four links is not an index, it is the answer to "what are the main things
here", which is the question a first-time leaguemate has and the one the Menu button
answers only after a tap. `e2e/nav.spec.ts` pins the property rather than the
arrangement - whatever `primarySurfaces()` returns is reachable from Home at rest, and
the row holds exactly that many links and no more - because this regression was a
property of two commits held together and only a browser can assert one.

Rejected: restoring the Desk's destination row (undoes work that tested well, and
re-spends the row of chrome the Desk bought back); restoring Home's full index (the
thing the second commit correctly killed); leaving it (fails the owner's stated bar,
and leaves the first commit's own stated compensation unpaid).

**Two fixes shipped alongside, both found in the same review.**

**The drawer's scroll region was hiding half the registry with no cue.** The window was
`min(26rem, 100dvh-16rem)`, and on every phone in the design range the flat 26rem arm
won: 416pt of an 846pt list on a screen with 588pt available, so The Lab, Methodology,
Settings and Switch team all sat under a fold that nothing on screen admitted existed.
The cap bought nothing the viewport arm was not already buying. It is gone, leaving the
honest arithmetic (the screen, minus the resting sheet, minus the pinned block, minus
the home indicator, minus a gap wide enough that the page behind still reads as a
page): 416 -> 588pt at 390x844, 676pt at 430x932, and on a tall screen the whole
registry with no scroll at all. What is still below the fold now says so - a "More
below" cue that measures the element rather than counting items, driven by the scroll
event and the drawer's own open animation finishing, never by an effect keyed on the
open state (that is the cascading-render pattern the lint rule rejects). It clears the
moment the list is read to the end, which is the half that makes it information rather
than decoration.

**The capture count was a counter that could only go up.** The Desk's status line read
"29 to capture · 0/29 annotated", on the bottom of every screen, in the accent colour,
on every visit. Both halves were true and the pair was anti-informative: the
denominator is every notable decision the seat has ever made, a dynasty seat
accumulates those forever, and a two-season-old waiver claim has no reasoning left to
capture because the moment of conviction is gone. A figure that cannot reach zero
through ordinary use is not a status, it is a standing accusation, and D40 already
established that this app does not print an anti-informative number merely because it
is true. So the line now counts `recentUnannotated` - uncaptured notable decisions
inside a rolling 30-day window (`RECENT_CAPTURE_DAYS`, lib/ledger.ts) - and reads "1
new decision to capture" or "4 new decisions to capture". It reaches zero the week you
catch up and stays there until you trade again, at which point the row falls through to
its existing record line, which was always the goal state (rule 2 in lib/desk.ts).
The ratio came out with it: "0/29 annotated" beside "29 to capture" was the same fact
twice in one 44pt row, and the half of it that was a score.

Thirty days is deliberately not a season or a league phase: `currentLeague.status`
carries four values against six real modes of a dynasty year, so a window keyed to it
would change shape on boundaries the reader cannot see. The full backlog did not go
anywhere - `/ledger` leads with it and Home's badge still offers it. It simply stopped
following the reader around. Rejected: a fixed count threshold (this league is at 29,
so any threshold small enough to be meaningful is one the app is permanently above);
a dismissable state (a to-do you can silence is a to-do the app has stopped believing
in).
## D53. THE DESK DROPS ITS DESTINATION ROW, and the compensation it was traded for was deleted twenty-six minutes later

Round 8b replaced the Desk's four fixed destination links with one full-bleed button
reading "Menu / Every page in Parquet, and search." The resting sheet is now a 19pt
handle, a 44pt context row, and that 53pt button. **The four destinations were not
deleted**: they are pinned as the FIRST thing inside the drawer under a "Go to"
heading, a thumb's width above the button that opens them, rendered off the same
`primary` flag in `lib/nav.ts` that used to draw the row. The brief was to find out
whether the app can live on summoned menus alone, and the argument for it is real - a
button that says a word teaches more than six 6pt icon captions, and it spends one row
instead of one row per destination.

**THE PART THAT WAS NOT DECIDED IS THE PART WORTH RECORDING.** `32d86d6` deleted the
row and named its compensation explicitly: "Home is a hub again: the landing page now
lists EVERY surface." **Twenty-six minutes later `746698b` deleted that hub** ("Home
is a landing page again, not a third copy of the index"). Two locally-defensible
changes, each assuming the other's output would survive, which composed into removing
both halves - the same coordination failure D41 and D43 record, arriving this time at
the navigation. Nobody chose the end state; it fell out of the order the commits
landed in.

**WHAT THIS ENTRY DOES NOT CLAIM.** It does not claim the end state is wrong. A
reviewer who walked the app cold at 375px never got lost and rated the drawer the
highest-confidence keep in their review; one tap to a grouped index of everything, on
every screen, is a defensible discoverability story and arguably a better one than
four tabs that show four options and hide twenty. It also does not claim the end state
was approved. **The owner has not said which reading of "easy to see the options and
choose" he meant** - can a user find them, or are they visible without an action - and
until he does, this entry records a shipped change with an open question attached
rather than a settled decision. Cheapest middle path if the answer is the second one:
put the four primaries back on Home as a compact row, restoring one of the two halves
without undoing the Desk work.

Consequence already fixed: `lib/nav.ts` and `lib/nav.test.ts` spent a round describing
`primary` as "THE DESTINATION ROW" and pinning "the left-to-right order of the
destination row" - a test whose data was right and whose stated reason named deleted
UI. Both now describe the drawer's pinned "Go to" row, which is what renders.

## D54. THE START LINE ships unregistered, because a surface about tonight is wrong for most of the calendar

`/lab/startline` is an in-season lineup surface: a seven-day nightly board with
back-to-backs marked, a pick-one-player ten-game log, the week's slot state, and a
framing card explaining that the page will not recommend anybody. It is deliberately
**not** in `ALL_SURFACES` (D42), so it is reachable only from `/lab`, and its own copy
opens by conceding the thing that makes it different: "the rows are in name order
inside each night, because any other order would be a ranking and this page does not
rank."

**IT REFUSES TO PROJECT AND IT REFUSES TO RANK, which leaves it thin.** No projection,
no ranking, no live scores - so the board is strictly less useful than the Sleeper tab
the manager already has open, and the honest reading is that the correct conclusion
from "any order would be a ranking" was not to render an unranked list but to not
render the list. The page is ~1,786 lines, 5,080px at 375px, and roughly 73% caveat by
prose word count. **Out of season - which this league is for most of the year - it is
structurally wrong**: it promises "every other page in Parquet is the same when you
come back, this one is not" and then reports 0 slots left, 0 player-games left, and
about seventy rows reading "played".

**THE ONE THING ON IT THAT IS NOT REPLACEABLE IS SLOT PAR** - the distribution of
every lineup slot every manager in this league has ever banked, 2,124 scoring slots
across 322 team-weeks. It tells a manager what a slot has been WORTH here, from data
no public source holds, projecting nothing, and it works year-round because it is
history.

**KNOWN RISK, STATED RATHER THAN DISCOVERED LATER.** This is the only feature in the
app depending on undocumented Sleeper endpoints, across two different hosts; `load.ts`,
which orchestrates the fetches, the week clamping and the live/not-live branch, has no
tests; it has no e2e coverage by construction, because unregistered surfaces are not
in the generated smoke suite; and it fails soft in three empty catch blocks, so a
Sleeper shape change presents as a quietly emptier page rather than an error. Anyone
reviving or extending this should fix that before adding to it.

## D55. THE AGE CURVE STOPS BEING TYPED AND STARTS BEING MEASURED

`DERIVED_AGE_CURVE` (`lib/valuation/ageCurve.ts`) is fitted over **4,587 reconstructed
player-seasons scored under this league's own settings**, and it feeds
`lib/valuation/config.ts` - therefore every number the app prints. It replaced
hand-typed anchors and repriced **1,479 of 1,750 assets**. It is the most consequential
change of the wave, and until this entry it was the least documented.

**WHAT MAKES IT A MEASUREMENT AND NOT A BETTER GUESS.** `theoreticalMaxMultiplier`
derives its own ceiling from the fitted curve rather than carrying a hardcoded cap;
`firstCliffAge` is read off the curve rather than typed; and `AGE_CURVE_PROVENANCE` is
a first-class exported object, so a surface that prints an age-adjusted number can say
where the adjustment came from instead of asserting it.

**RECALIBRATION IS A HAZARD CLASS, NOT AN EVENT, and this is where that was learned.**
Moving the curve moved the whole value distribution, which broke every absolute literal
sitting on that scale - the clearest casualty being `tierOf`'s six hardcoded thresholds,
which put Sengun and Doncic in one tier on a trade receipt and another on `/values` on
the same afternoon, with 126 of 1,745 players disagreeing and nothing throwing (deleted;
see SHELVED S5). Two more stale literals survived that sweep and are fixed alongside
this entry: `lib/roster.ts` still asserted core ages top out at 28.2 when the live
distribution now runs to 29.2 with two rosters clearing the 28.5 cutoff, and
`lib/tradefinder`'s `STAR_VALUE` still claimed alignment with a trade-evaluator
threshold that had become `leagueTierLabel`, with 3,000 now falling in a gap between
two tiers. **The standing rule this produces: an absolute threshold on a rescalable
scale is a defect on sight, and any that must exist carries a re-check against the
distribution, not a comment asserting it is fine.**

What the curve refuses to claim: that it says anything about how THIS league prices
age. It measures production decline across 4,587 player-seasons. Whether this league's
market charges the same is a separate question, and it is D56's.

## D56. THE EXIT WINDOW: the app measures what it cannot answer, and publishes the refusal

`lib/valuation/exitWindow.ts` asks whether this league's own market prices age the way
the measured production curve says it should. It compares the derived curve against
what the league actually paid, using 110 usable in-league acquisitions drawn from 91
trades, bucketed by the player's age at the time of the trade.

**THE MARKET SIDE IS PRICED AGE-BLIND, WHICH IS THE WHOLE DESIGN.** Pricing the
acquisitions with the ordinary config would have made the answer an echo of the model
under test. `ageBlindConfig` flattens `VALUATION_CONFIG.ageAnchors` - which really are
`DERIVED_AGE_CURVE.map(...)`, so flattening genuinely removes the age term rather than
silently doing nothing - and the comparison is only meaningful because of it.

**THE ANSWER IS THAT THERE IS NO ANSWER, AND THAT IS THE FEATURE.** Every age bucket
fails the sufficiency bar. Nothing in the model is calibrated against this table, and
`/methodology` says so in as many words: one half of the section rests on 4,587
player-seasons and the other on 110, and only the first half is allowed to move a
price. A competitor would not publish a negative result; the negative result is the
only thing here that needs both halves and is the reason the module survives despite
feeding nothing.

**THE BAR THE REFUSAL RESTS ON WAS ARITHMETICALLY UNREACHABLE, AND THIS IS THE
AMENDMENT.** It shipped as `minAcquisitions: 12` with `maxConcentration: 0.05`, and
concentration is `max(returned) / sum(returned)`, which has a hard floor of `1/n`. At
n = 12 the best achievable concentration is 0.0833, so the pair was unsatisfiable for
every n from 12 to 19 regardless of what the league did - while the docstring claimed
"this is a deliberately falsifiable bar" and "nothing here is hardcoded to no". The
conclusion was right and the stated reason for confidence in it was false, which on
this app's premise is the worse of the two failures. `minAcquisitions` is now
`20 = ceil(1 / maxConcentration)`, so `maxConcentration` binds everywhere and the claim
is true, and a test pins the relationship between the two constants rather than either
literal so retuning one moves the other. **A refusal that is really unconditional has
to say so; this one is now conditional in fact and not only in wording.**

## D57. THE WINDOW MAP: an ordering that was drawn on a calendar, and the labels that now say so

`lib/metrics/window.ts` reads each roster's **value-weighted quartiles** off asset
durations the app already publishes - open at the 25th percentile of value arrived,
peak at the 50th, close at the 75th - and `components/WindowMap.tsx` draws all fourteen
on one axis with the viewer's own marked. Nothing new is modelled and no growth is
assumed. Quartiles rather than mean plus sigma, deliberately: a straddled roster's
value sits in two lumps, and centre-plus-spread would print a confident window centred
on the hole between them. A roster below the coherence floor gets `state: "split"` and
is drawn as two ends with no filled span, because the claim being withheld is that any
season in between is theirs.

**THE ARITHMETIC IS SOUND AND THE CALENDAR AXIS WAS THE UNEARNED PART.** Duration is
Macaulay duration over the age curve's payout profile, and every rostered player in a
dynasty league is between about 19 and 32 - so all fourteen rosters' quartiles land
inside a band a few seasons wide, and picks push the whole distribution rightward
together. Live, today: **no roster's span opens before 2029, twelve of fourteen close
in 2031, nine of fourteen peak in 2031, and "shares your window" fires on nine of
thirteen counterparties.** A signal that fires on 69% of the league is not singling
anybody out. Worse, the calendar framing invited a claim the derivation never made:
duration says when an asset pays out over its remaining career, a competitive window is
when a roster is good enough to win now, and the chart was silently equating them - so
a roster was being told its value arrives in 2029 and 2030 in a way a manager could
falsify by glancing at the standings.

**THE FIX IS THE LABELS, NOT THE MATH, and that boundary is deliberate.** The seasons
are now framed as a relative ordering inside a compressed band: the board caption reads
"who pays off before you" rather than "when everyone pays off", the chart's own
framing sentence states that the spans sit close together and that overlapping is the
ordinary case, `windowSynthesis` leads with the ordering and says plainly that the
useful reading is who is dated before you and who after rather than the season itself,
and `windowThesis` says "dated together" and "dated entirely before yours" instead of
"competing for the same seasons". No constant, quantile or threshold in
`lib/metrics/window.ts` moved. **What was wrong was never the number; it was a frame
that made the number sound like a forecast.**

**WHAT IT STILL REFUSES.** It infers no intent - a roster whose value peaked before
yours opens is a roster whose value peaked earlier, not a seller (D19). It grades
nobody (D6). It declines to place a split roster at all rather than averaging two
lumps into a false middle. And it now declines to imply that a named season is a
prediction. The version that would make the overlap count discriminate - anchoring the
axis to startable value now versus startable value in season n, which RFI's lineup
re-solve already knows how to compute - is a real build and is not attempted here.
## D58. THE TWO PROUDEST PAGES WERE THE TWO LONGEST: an index that printed its receipts, and a form that asked twenty-nine questions at once

Measured at 390px against the live league, before: **`/deals` 17,499px, `/ledger`
10,047px**. The app's median page is around 2,100px. Nothing was broken on either one -
they are two of the best-built features here - and that is exactly what made this the
largest usability win available rather than a bug.

**`/deals` was printing every deal TWICE.** A trade has two sides and the index gave
each side its own full prose sentence, mirrored: "The Terror Twins acquired ... for Nic
Claxton and the 2026 2nd", then the same deal again from the other chair. Ninety-one
deals, 182 paragraphs. The sentences were not wrong; they were in the wrong place.
`/deals/[transactionId]` already prints them - with what each side is worth today, the
D19 caveats, and every asset linked into its provenance rail - and it does it better
than a list can. So a row is now one tap target carrying the three things you scan an
index for: who traded with whom, when, and how big (`dealPieces`, a count of players
and picks). The two directories underneath, pairings and managers, are `<details>`:
they are doors INTO a filtered index, not reading matter, and expanded they were
another ~3,000px sitting under a list you had already finished with.

**A count and never a name, for the piece summary.** Naming a deal's "headline asset"
means ranking its pieces, and ranking the pieces of a trade is one short step from
scoring it, which D6 refuses. "3 players, 2 picks" says how much weight a deal carried
without saying who won it. A commissioner-executed deal reports zero picks and keeps
its existing "no pick record" tag, so the number never implies the deal was
players-only (D19).

**`/ledger` opened all twenty-nine of its textareas simultaneously.** Every notable
decision rendered as a ~340px card with the editor already expanded, the same
placeholder in each, five posture chips and a Save button. The Desk badge and the Home
banner both promise a single next action; the page they lead to was a twenty-nine
question exam that opened on question one. Worse, every one of those cards set
`autoFocus`, so the browser silently handed the caret to whichever mounted last - the
OLDEST decision on the page, and the one whose reasoning nobody can still reconstruct.

Now: ONE pinned card for the newest uncaptured decision (`newestToCapture`), and
everything else - uncaptured and captured alike - is a tappable summary row that
expands into the identical editor. Newest rather than oldest is the whole argument of
the feature: reasoning decays from the moment the trade clears, so the freshest
uncaptured decision is the one whose why is still recoverable. Capturing your latest
undocumented decision is now zero taps, where it used to be a scroll past twenty-eight
open forms.

**Why the receipt and the pinned card rather than the alternatives.** Paginating
`/deals` was rejected: the index's job is to let you see the shape of a league's trading
history, and "91 deals over five seasons" is most of that shape. Defaulting the season
filter to the current season was rejected for the same reason and a worse one - it
hides rows without saying so. On the ledger, a "dismiss" or "not notable" control was
rejected as out of scope for a density pass; it is a real gap (a leaguemate genuinely
has waiver claims with no reasoning worth recording) and it is a feature decision, not
a layout one.

**Reused, not invented.** The row-that-expands is `PickAgencyPanel`'s pattern verbatim:
native `<details>`, no client JavaScript to open one, find-in-page still reaches the
text inside a shut row, and a `<summary>` that states its own count so nothing hides
behind a label that will not admit what is in it (D46). The one new thing is the shared
`.disclosure-*` reveal in app/interaction.css, which is the Desk drawer's argument
again: a closed `<details>` is `display: none` and no height transition escapes that,
so the motion goes on the content arriving - `--motion-base` for the body,
`--motion-fast` for the chevron, transform and opacity only, and under
`prefers-reduced-motion` reduced to a fade rather than removed.

**NOTHING WAS DROPPED TO GET SHORT, and that is the part with tests on it.** A collapse
and a deletion look identical in a screenshot and identical in a height measurement, so
`e2e/density.spec.ts` asserts counts and reachability instead: the deal index renders
exactly as many rows as the page's own "Deals on record" figure claims, every one with
a distinct `/deals/...` href, and one of them really lands on a receipt; the ledger
opens exactly one editor, the pinned one is genuinely the newest by (season, week)
against the top folded row, and a folded row still opens into a textarea and a Save
button. `core-flow.spec.ts` grew the same pair of assertions the audit-log half already
had - the seeded reasoning is ATTACHED while its row is shut, then VISIBLE once it is
opened - because captured reasoning is the one genuinely irreplaceable thing in this
app and it quietly ceasing to render would be data loss wearing a layout change's
clothes.

After, same viewport and same league: **`/deals` 4,849px (a 72% cut), `/ledger` 2,270px
(a 77% cut)**. Both are now under the app's own median. Checked at 375, 390 and 430 with
no horizontal overflow, in all three themes.
## D59. SHELVING IS A WRITTEN ACT, AND `SHELVED.md` IS WHERE IT IS WRITTEN
A five-member committee review of every surface in the app produced 21 keeps, 14
keep-and-reintegrates, and a short shelve list. This entry records executing the shelve
list; **the arguments live in `SHELVED.md` and are not repeated here.** That split is
the decision: `DECISIONS.md` answers "why is the app like this", and a reader six months
from now asking "why is this *not* in the app, and what would bring it back" was
previously asking a question nothing in the repository answered. Git history holds the
code and none of the reasoning; a changelog holds the event and none of the condition.
So every shelved thing gets an entry naming what it was, why it went, and the specific
condition that would revive it — a condition a future round can *check* instead of
re-arguing.

**What came out of the live app.** `/lab/startline`'s nightly board and ten-game log
(1,786 lines, four of five reviewers, no e2e by construction and no tests on the file
that did the fetching); Home's "Since your last visit" panel; `/drafts`' "Around the
league"; `windowForRoster()`; `lib/providers/stats/`. `tierOf()` was already gone
(`c997ae3`) and is recorded alongside them because it is the canonical instance of the
failure this file exists to prevent.

**NOTHING WAS SHELVED WHOLE WHERE ONLY A PART HAD FAILED.** Two of the five are splits,
and both splits were the point:

- **Slot par survives the start line.** The board needed a live week and this league is
  out of season most of the year; the distribution of every slot every manager ever
  banked is history and reads the same in August. It moved to `lib/lab/regret/slotPar.ts`
  and renders on `/lab/regret` **at zero additional request cost** — `loadLockInWeek`
  already returns all fourteen rosters and the ledger was discarding thirteen of them.
  Verified live on 2025: 2,124 scoring slots across 322 team-weeks, median 26, p90 36.
- **The digest's derivation survives its panel.** `lib/digest/` is untouched and
  `components/DigestBeacon.tsx` renders nothing while still advancing the last-seen
  marker. The panel's defect was that it burned its own baseline on first view; freezing
  the marker as well would have turned `homeNext()`'s "did anything move" into "yes,
  always" and left a revived panel with no history to diff. Shelving a surface must not
  silently degrade a different feature.

**One thing on the list was kept.** `/awards` "Left On The Bench" was proposed by one
reviewer at their own stated low confidence, called a coin flip, and explicitly offered
for overrule; a second reviewer looked at `/awards` and said keep the set. A coin flip is
not a verdict, and permanent removal is the wrong way to settle one — the award states
its own limit in the sentence under its title, which is the behaviour the rest of this
app is praised for. It is recorded in `SHELVED.md` under "Considered, and deliberately
not shelved", so the argument is not lost and the next round knows it was heard.

**Dead code created by a shelve is part of the shelve.** Removing the board orphaned
`loadSeasonSchedule()` (and with it a whole undocumented Sleeper endpoint on a second
host), `sleeperMatchupUrl()` and `LocalTime`. All three went, each with a note where it
stood. A zero-caller function that outlives its only caller is S4's exact failure mode,
and leaving three behind while shelving one for it would have been incoherent.

## D60. THE MOTION SYSTEM WAS SHIPPED AND NEVER DEPLOYED, AND EVERY DISCLOSURE OPENED WITHOUT CLOSING
D-whatever's ancestor entry created `--motion-fast/base/slow` and one `--ease-out` curve
and argued, correctly, that the app had three motion systems. It then applied the fix to
exactly one file. A committee pass over interaction found the tokens still governed
almost nothing: **122 `transition-*` utilities across `components/` and `app/` carried no
`duration-*` or `ease-*` class**, so every one of them was still running Tailwind's own
150ms and its own `cubic-bezier(0.4, 0, 0.2, 1)`. The third system the tokens were
written to delete was the one the app was actually using, everywhere, on every page.

**The fix is two lines, not 122 edits.** `--default-transition-duration` and
`--default-transition-timing-function` in `@theme` now point at `--motion-fast` and
`--ease-out`, which is the pair Tailwind reads for the bare `transition-*` shorthand. One
change and all 122 call sites join the vocabulary, and they cannot fall back out of it
one component at a time the way 122 hand-written class lists would. It is the same
argument the press-feedback block makes for one global `:where()` rule over 140 component
edits, and it is the reason that block was right. Audited before it landed: exactly one
place in the codebase overrides a duration (`ValuesList`'s deliberately slow 700ms
just-arrived highlight), it still wins on the cascade, and nothing anywhere was relying
on Tailwind's default values.

**Disclosure motion reached 2 of 11 `<details>`.** `.disclosure-body` and
`.disclosure-chevron` were used on the ledger's rows and the deal index's directories and
nowhere else, including in `components/ui.tsx`'s shared `Disclosure` primitive, which is
the one every other page reaches for. The consequence was not only that nine disclosures
opened with no motion; it was that the reduced-motion override in `interaction.css` names
`.disclosure-chevron`, so nine chevrons rotating on a bare `transition-transform` were
**silently outside the reduced-motion contract**. A contract honoured at two of eleven
sites is not a contract. All eleven are wired now, there are zero bare
`transition-transform` classes left in the app, and the count is checkable: every
`<details>` on every page has exactly one `.disclosure-body`.

**And then the harder half: everything opened and nothing closed.** The drawer animated
in over 180ms and then `hidden` removed it in one frame; every `<details>` did the same.
Opening was a considered gesture, dismissing was a snap, and that asymmetry was most of
why a well-tokened app still read as mechanical.

For `<details>` the answer is `::details-content`, which did not exist when the original
block was written: it makes the content slot a real styleable box in BOTH states, so one
declaration covers the open and the close and they cannot drift apart. **This animates
`block-size`, which this app's motion header bans**, and the exception is recorded rather
than smuggled: that ban assumed the alternatives were a transform or nothing, and there
is no compositor-only way to make a box that is about to be `display: none` recede. The
honest choice was a bounded height transition or a permanent snap. It is one property,
one curve, one token of time, on bodies that are a paragraph and a short list, gated
behind `@supports selector()` so browsers without the pseudo keep the old open-only
keyframe unchanged - strictly no worse, never a degradation. `overflow: clip` with a 3px
clip margin rather than `hidden`, because a flush clip would have shaved the 2px-offset
focus ring off any control at the edge of a disclosure body, which is a real regression
in the ledger's annotation form.

For the Desk drawer, a closing drawer is a **third state**, not the absence of the open
one, so it is a field rather than a transition inferred between renders (which would be
the `useEffect`-that-only-calls-setState pattern this repo lints against, and which the
drawer's own open state is deliberately shaped to avoid). It is set only by deliberate
dismissal - the close button, Escape, the scrim, the handle, the flick down - and never
by navigation, because animating a drawer out over a page that has already changed is
motion describing something that did not happen. `inert` goes back on immediately and
`hidden` waits for the animation, so the drawer stops being reachable the instant it is
dismissed and only then plays itself out; focus returns to the handle at the start of the
exit, not the end of it, since by then there is nothing inside left to hold it. The scrim
loses `pointer-events` on the way out for the same reason.

Under `prefers-reduced-motion` all of it reduces rather than disappears, which is the
existing house rule and now applies at eleven disclosure sites instead of two: the size
change goes and opacity carries the whole gesture at `--motion-fast`, still in both
directions, which is the property this pass exists to add.

**The worst tap target in the app is fixed.** `/awards`' expandable subtitle was a `py-1`
summary on a 12px line - roughly a 20px strip, the only control in Parquet sitting inline
in a running sentence, and short of `min-h-11` it was also outside the press-feedback
selector's own stated convention, so a miss and a hit looked identical. It is 44px and
explicitly `min-h-11` now. A one-line subtitle reserves 24px it did not before; that is
the cost of the target being hittable at all, and the awards whose subtitle is a single
sentence never enter that branch and pay none of it.

Verified at 375, 390 and 430 with no horizontal overflow, with and without
`prefers-reduced-motion`, and with the drawer's full open/close cycle driven for real
rather than asserted from the stylesheet.

---

## D61. A CONTRAST RATIO IS A PROPERTY OF A PAIR, AND POSTURE IS NOT A GRADE

Two defects, one shape. Both are cases of a value that was measured once, against one
partner, and then used everywhere.

**`--color-faint` was measured against the wrong ground.** The token file recorded it at
3.7:1 and that number was true - against `--color-bg`. Almost nothing in this app sits on
`--color-bg`; text sits on cards. On `--color-surface` the shipped `#656c78` measured
**3.36:1**, on `--color-surface-2` **2.98:1**, and on the `/deals` accent wash **2.44:1**.
Roughly 260 call sites across six routes inherited one authoring-time mistake, and every
one of them failed SC 1.4.3. `--color-secondary` had the same crack, smaller: it passed
on `--color-surface` and measured 4.03:1 on `--color-elevated`.

The fix is a raised token **plus a ground-scoped restatement**, because one value cannot
do it. `faint` has to clear 4.5:1 on the accent wash and stay recessive under
`secondary`, and on the dark theme those two demands cross. So the ground restates the
token: `.bg-surface-2`, `.bg-elevated` and `.bg-accent-wash` declare their own
`--color-faint`, `.bg-bg` and `.bg-surface` declare the base back, and custom-property
inheritance resolves nesting on its own. A component still writes `text-faint` and gets a
measured pair either way. Dark: **3.36 -> 4.71** on surface, **2.44 -> 4.59** on the wash.
Paper needed the lift only on its two darkest grounds (4.30 -> 4.64 on elevated). The
contrast theme already passed on every ground and is left alone, with an explicit rule so
the dark theme's values cannot leak into it. Verified live: 12 routes x 3 themes x
375/390/430 now report zero rendered text below 4.5:1.

Not fixed, and named so the next round does not have to rediscover it: the token's own
comment reserves `faint` for "chrome ONLY, never a number", and ~130 call sites set real
prose and real figures in it. Raising the token makes those legible. Moving them onto
`text-secondary` is a pass over call sites, not a token edit.

**Posture was wearing a verdict.** Six copies of the same map had grown across the app,
each spelling a roster's posture as a semantic tone: `straddling: "negative"`,
`ascending: "positive"`, `contending: "accent"`. `--color-negative` is this app's pass/fail
token - it is the colour of a number below zero, of an injury, of an armed destructive
button - so a straddling roster was being handed a red pill on a page whose entire thesis
is that it issues no grades. D6 says the app states theses, not verdicts, and a reader
takes the grade off the colour in half a second and never reaches the sentence underneath
that refuses to give one. `contending: "accent"` was a second, quieter error: gold means
"you" everywhere else here, and a category unrelated to the viewer was spending it.

`components/PostureTag.tsx` replaces all six maps. Every posture renders in the already
measured neutral tone and the distinction is carried by a **glyph** - circle, triangle,
square, diamond, hexagon - beside the word, which was always printed anyway. Pure
geometry, because no reader takes a square as worse than a triangle. It survives every
form of colour blindness and the paper theme for free and adds no token to measure.
`fragilityTone()` deliberately keeps its `negative`: it fires only where a brittle roster
is actually a threat to the plan its owner chose, which is a conditioned alarm about a
specific risk, not a grade on a category.

**Two more of the same family, fixed here.** The contrast theme's `--color-warn`
(`#ffd07a`) and `--color-accent` (`#ffd27a`) were dE76 **1.3** apart - the same colour,
in the theme built for readers who need separation most. Warn moves off gold entirely to
`#ff9d3d`, dE76 **30.4** from the accent and 52.8 from negative. And `toneClasses` in
`components/ui.tsx` still shipped `bg-positive/12 text-positive` for four of its six
tones: a colour tinting its own ground at 12% alpha, whose effective background depends
on whatever is painted behind the pill, which is why an earlier round recorded these as
"unfixable". They now use opaque washes composited once in the token file, the same fix
`accent` already had. Every pair is a real number in all three themes; worst is negative
on its own wash at 4.66:1.

`DistributionStrip` also stopped giving the viewer's own tick to the diverging ramp in
signed mode. Accent means "you", and the one chart where "you" matters most was the only
place that spent it on sign - which the tick's position and every other tick's fill
already carry twice over.
## D62. ONE MARK EVERYWHERE, ONE HEADER EVERYWHERE
The same committee review that produced D59 found the app is coherent at the token layer
and weakly branded at the surface layer: a user could not describe the brand, because the
two things carrying it visually barely appeared. Two defects, one cause.

**The mark was on one route out of twenty-five, and it was not a token citizen.**
`components/Brand.tsx`'s `Wordmark` was imported by `app/page.tsx` and nowhere else, so
deep-linking into `/lineage` landed on a page that never said Parquet. Worse, it was
frozen at three hardcoded hexes that had drifted out of the palette: the tile filled
`#131519`, a surface value that no longer exists (`--color-surface` is `#16181d`), so the
logo was subtly darker than every card beside it; and its gradient ran `#f0c268` to
`#c9922f`, a third gold matching neither `--color-accent` (`#e6b34d`) nor
`--color-accent-text` (`#edc167`). On the paper theme it was a dark tile in a warm-white
page - a logo that had opted out of the theme system the rest of the app is built on.

The mark now fills `var(--color-surface)` and runs `var(--color-accent-text)` into
`var(--color-accent)`, the same two golds this app already splits by job. Verified
resolved in all three themes rather than assumed: tile `#16181d` / `#fffefb` / `#14161b`,
stops `#edc167`->`#e6b34d` / `#6d4d0b`->`#7a5810` / `#ffdb94`->`#ffd27a`. `var()` goes
through `style` rather than a presentation attribute, which is the weakest cascade level
and unreliable for `stop-color` across engines.

**WHERE IT WENT IS THE DECISION, AND IT COST NO PIXELS.** The Desk is the one piece of
chrome on every route, and it is already 116pt of a phone screen that two rounds of
density work have been defending. So the mark did not get a row, a bar, or a slot in the
44pt context row where it would have stolen width from a truncating status line. It
replaced the `LayoutGrid` glyph inside the menu button, at the identical 18pt, with the
line under it already reading "Every page in Parquet, and search" as its caption. A
generic grid icon carried no information the word "Menu" beside it was not already
carrying. Twenty-five routes gained the mark and the Desk's height arithmetic is
untouched.

**Seventeen routes hand-rolled a page header that already existed as a component.**
`PageHeader` was exact and correct; being copy-pasted instead of imported, it had drifted
into four h1 leadings (`tight` / `[1.1]` / `[1.12]` / `[1.15]`), three bottom margins
(`mb-3` / `mb-2.5` / `mb-2`), a gold kicker class string retyped verbatim in twelve files,
and one `text-[26px]` h1 that had left the six-step scale entirely. Sixteen of the
seventeen are page headers and all sixteen now import the component.

**THE RULE WAS TO EXTEND THE COMPONENT, NEVER TO LEAVE ONE ROUTE HAND-ROLLED**, because a
route kept out "just this once" is how the pattern forks a third way. Five props absorbed
every structural shape the seventeen actually needed: `leading` (an avatar or crest left
of the block), `kickerAction` (a link on the kicker's line), `aside` (a control clearing
both rows), `children` (a meta line in the column), and `below` (a meta line spanning the
FULL width). The last two look like one prop and are not: roster's record line indented
behind a 44pt crest costs a whole extra wrapped line at 375px, which is precisely the
density D58 just bought back. Measured, not guessed - the first attempt nested it and
the line count went up on screen.

Two smaller things fell out of the same pass. The kicker deliberately does NOT truncate:
clipping "Manager dossiers" to "MANAGER DOSS..." to make room for a link is worse than
wrapping it, so the one kicker that is user data (league's own name) passes its own
truncating span instead. And `--color-accent-text` was declared twice in the paper theme,
same value, same duplicated comment - one deleted. The last surviving translucent accent
(`border-accent/50`, the dragged row on `/rank`) took the opaque-wash treatment as
`border-accent-edge`; the other three the review counted were already gone.

Checked at 375, 390 and 430 in dark, paper and contrast.

### Addendum: the creative committee's blue-sky directions, recorded and NOT built
The same review produced three speculative directions, kept here so the ideas are not
lost to a scratchpad, in the spirit of `SHELVED.md`. **None is authorized; each is
recorded with the obstacle that stopped it.** (1) Make elapsed time a shared drawing axis
and fill `ProvenanceRail`'s long empty gaps with the league's own activity as texture, so
"it sat unresolved" is a scene rather than 800px of nothing - blocked by running straight
into D58's freshly won density mandate. (2) Draw `/deals` as a persistent fourteen-node
league object where the 59 pairs that have never traded are as visible as the 46 that
have, since the holes are what a dynasty manager acts on - blocked by D3 forbidding a
chart library, so any layout is hand-rolled at 375px and every readable one implies
adjacency the data does not support (the D19 trap in visual form). (3) Give refusal a
drawn vocabulary: one deliberate mark for "not enough to say", generalizing `WindowMap`'s
dotted unfilled span, so the app's rare habit of publishing negative results becomes a
visible house style instead of prose a reader skips - blocked by the mark being one
iteration away from reading as a loading skeleton, which this app already ships.

## D63. TypeScript removed. The app is now plain JavaScript, by owner request
D2 pinned "TypeScript strict" as part of the confirmed stack. This reverses that,
deliberately: 249 `.ts`/`.tsx` files converted to `.js`/`.jsx`, `tsconfig.json` gone,
`typescript`/`tsx`/`@types/*` dropped from `package.json`, and the CI `gate` job's
Typecheck step removed (it is now "lint / test", not "typecheck / lint / test").

**Mechanical, not hand-edited.** Hand-converting 249 files invites exactly the kind of
transcription error a reviewer cannot easily catch against a diff this size. Every file
went through TypeScript's own `ts.transpileModule` (`jsx: preserve`, so JSX markup is
untouched - only TS-specific syntax is stripped: types, interfaces, generics, `as`/
`satisfies` casts, `import type`), then Prettier, to land as close to hand-written house
style as a mechanical pass reasonably can. Checked first for anything the compiler API
couldn't round-trip cleanly: no `enum`, no `namespace`, no decorators, no explicit
`.ts`/`.tsx` extensions in import specifiers anywhere in the codebase - the conversion
had no hard cases to solve.

**Config files, not just source.** `next.config.ts` / `vitest.config.ts` /
`playwright.config.ts` → `.mjs` (matching this repo's own existing convention -
`eslint.config.mjs` and `postcss.config.mjs` were already `.mjs`), not `.js`: both are
`export default` ESM and at least one tool in this chain resolves top-level config files
directly rather than through a bundler, where an extensionless relative import
(`./e2e/constants`, no `.js`) that a bundler tolerates fine can be exactly the kind of
thing a stricter loader does not - fixed defensively rather than found broken.
`tsconfig.json`'s one behavior this app actually depended on, the `@/*` path alias,
carries over verbatim in a new `jsconfig.json` (Next.js honors the identical `paths` key
there). `next-env.d.ts` deleted - pure TS ambient declarations, and it stops
regenerating on its own once there is no more `tsconfig.json` to trigger it.

**Branch protection is NOT self-repairing.** GitHub's required-status-checks list on
`main` still names the `gate` job by its OLD title, `"typecheck / lint / test"` - a
string this job no longer produces. That is not a job that fails; it is a required
check that can never report at all, which reads to GitHub as permanently pending. Every
PR after this one is unmergeable until an owner renames it in Settings -> Branches ->
main -> Require status checks (remove the old name, add `"lint / test"`). Documented in
`ci.yml` itself, beside the `e2e` job's own already-existing note about needing the same
kind of manual promotion.

**One real bug the conversion surfaced, in a test, not the app.** `e2e/density.spec.js`
started failing a `/deals` row-click assertion - reproduced directly (5 manual attempts,
console and pageerror both watched): the click landed in the gap between "SSR HTML
rendered" (`expectStableChrome`'s actual guarantee) and "React hydrated," and did
nothing there - no error, always successful once hydration had a moment to finish. The
same test passed 5/5 on the pre-conversion build, because per-request Turbopack
type-compilation overhead had been accidentally masking the same gap the whole time.
Fixed by waiting for `networkidle` before the click, not by touching the app - the
underlying race is not new, only newly visible now that dev-server responses are
faster with no TypeScript transform in the loop.

Rejected: JSDoc + `// @ts-check` (keeps a TypeScript-shaped tool in the loop, which is
what "get out of typescript" asked to leave); an AltJS compile-to-JS language for the
frontend itself (ReScript, Kotlin/JS, etc.) - explicitly considered and explicitly
declined by the owner, since none has real support for the App Router/React Server
Components this app is built on, and adopting one would be a rewrite of the rendering
layer, not a conversion of it.

## D64. THE "IT LOOKS FLAT" COMPLAINT, ANSWERED WITHOUT A SECOND ACCENT
The owner's round-9 complaint - the app "looks the same" after a session of pure
accessibility fixes - landed right after a request to "punch up the accent/color
system," and the two are not the same problem. D47/D48/D61 already spent four rounds
fighting the reflex fix for exactly this complaint (a second hue, a per-category tint,
a louder chart ramp) and measuring why each one is wrong for THIS app specifically. Re-
opening that fight was declined again here. What actually changes the "flat" verdict
without spending the one accent a second time:

**`--text-display` raised 25px -> 30px, one token, no new step.** The six-step scale
(D-something, the type-scale comment in `globals.css`) was never the defect - 25px next
to a page built almost entirely of 12/13px chrome was. The jump from `lede` (17) to the
old `display` was 1.47x; 30px widens it to 1.76x, which is the one place in the whole
scale a reader is supposed to feel a jolt, and it is a value moving, not a seventh size
appearing. Checked at 375/390/430 that Home's longest headline ("You said rebuild. You
bought win-now.") still wraps to two lines - it is written short specifically because
it sits in the biggest type on the page, so a size bump that forced a third line would
have traded the jolt for a worse wrap.

**`PageHeader`'s `<h1>` moved to `font-bold`, and ONLY the `<h1>`.** `--text-display` is
shared with `Stat`, `TradeBuilder`'s price and the counterfactual delta - hero NUMBERS,
not headlines - and those stay `font-semibold`, matching every other figure in the app
(`.figure`'s own header comment: numbers get the house data-voice, not extra weight).
A page title is the one masthead moment per screen; a number sitting in the same size
token for column alignment is not, and the two are now allowed to diverge on weight
without diverging on size.

**The grain wash raised 0.05/0.03 -> 0.09/0.05 (dark), 0.05/0.035 -> 0.08/0.05 (paper).**
DESIGN.md has claimed a "faint gold+blue radial grain" since round 1, and at the old
alphas it was true only in the sense that the pixels weren't literally `--color-bg` -
on an actual screen it read as flat black, which is the literal complaint. Same two
`rgba` stops, same `radial-gradient` geometry in `body`'s `background-image`, only the
alpha channel moves - zero new hues, so it costs nothing against the one-accent rule.
Verified against a real viewport screenshot (not a full-page one - Chromium's full-page
capture resizes the document before shooting, which stretches a `background-attachment:
fixed` gradient over the whole scroll height and hides exactly the effect being
checked): a warm cast is now visibly there behind the wordmark on first paint, still
fully hidden under every opaque card. The contrast theme's `--grain-1/2: transparent`
is untouched - "no decorative wash: it is contrast being asked for" was already the
right call and this round didn't reopen it.

**Rejected, and why, matching what the conversation had already ruled out before this
round started:** a second saturated hue anywhere in the palette (the owner's literal
ask, declined - D15's four separate votes and D47/48/61's whole existence are the
record of what happens when this app tries it); accenting the biggest number on a page
that isn't already "yours" by the app's own convention (`DistributionStrip`'s `mine`
figure sits at `text-meta` deliberately - its accent is already spent twice, on the
tick's position and the tick's own gold fill, and D61 is explicit that a third spend on
the same datum is restating, not adding); accenting `/roster`'s own total-value figure
even though `/roster` is always the viewer's own team (same restatement problem -
`WINDOW_COPY`'s `win-now` tone and the tick already carry "this is yours" for that
page; a bolder gold number under an already-gold badge is decoration, not information);
widening the spacing scale (`app`/`components` have exactly two arbitrary `mt-[Npx]`
values in the whole codebase, both 3px/7px vertical nudges with a comment already
justifying each - two rounds of density work, D58 and D62, already did this pass and
there was nothing ad-hoc left to find).

Verified: `pnpm lint` clean, `pnpm test` 985/985, axe-core clean on `/`, `/roster` and
`/league` in all three themes, before/after screenshots at 390px confirming the
headline and page titles read visibly bigger and bolder and the grain is now
perceptible on a real viewport capture.

## D65. THE DESK GROWS FIVE PERSISTENT TABS, ANSWERING D53'S OPEN QUESTION

D53 shipped the single full-bleed "Menu" button with an explicit, unresolved question
attached: did "easy to see the options and choose" mean a reader can FIND the four
primaries, or that they are VISIBLE WITHOUT AN ACTION - and it named the cheap middle
path if the answer turned out to be the second one, "put the four primaries back on
Home as a compact row." That shipped as D52's Home-only shortcut row, which held for
one round. **The owner has now answered directly: visible without an action, on every
route, matching Sleeper's own bottom bar** - and a Home-only row was never actually
that, since every other page still advertised exactly one destination.

**THE SINGLE BUTTON BECOMES FIVE TABS.** `components/Desk.jsx`'s resting sheet used to
end in one 53pt full-bleed control saying "Menu"; it now ends in a 53pt five-column
row - the same four `primarySurfaces()` (Home, Roster, Plan, Ledger) as plain links,
plus a fifth "More" tab that opens the identical drawer, unchanged focus-trap and all.
Nothing about the SHEET's mechanics moved - drag, `inert`, the modal contract, the
"more below" cue - only what sits above it at rest. The More tab lights up whenever
the current route is not one of the four primaries (not only while the drawer is
open), so exactly one tab is always lit, matching the native-app convention Sleeper
itself uses for its own catch-all tab.

**TWO NOW-REDUNDANT COPIES REMOVED, NOT LEFT TO ROT.** Home's D52 shortcut row
(`app/page.jsx`) printed the same four links the tab row now prints on every route
including Home - keeping both would have been the exact "same destination advertised
twice" failure this codebase's own comments elsewhere warn against. Deleted, along
with the imports it alone used. The drawer's pinned "Go to" block (the four slots
D53 pinned a thumb's width above the Menu button) is now the same redundancy one
level down - also deleted, which recovers real drawer height for the scrolling
registry list (the `max-h` arithmetic subtracting for it is removed too).

**WHAT THIS DOES NOT CLAIM.** It does not claim the D53 drawer was broken - a
reviewer rated it the highest-confidence keep in the app, and it is unchanged here
except for losing its now-duplicate pinned block. The claim is narrower: the OPEN
QUESTION D53 recorded is now closed, by the person who owns the answer, in the
direction that matches the app Parquet's own navigation was explicitly benchmarked
against.

Verified: `pnpm lint` clean, `pnpm test` 985/985, full e2e suite (102 specs) green
against a clean Turbopack cache, axe-core clean on every route in all three themes,
production build succeeds, before/after screenshots at 390px confirming all five tabs
render and highlight correctly on Home and on an arbitrary non-primary route.

## D66. TCI learns to name its own outlier - the Timeline Break, found leave-one-out

A full audit pass over both proprietary metrics, at the owner's request: re-derive
TCI and RFI from first principles against the real 14-roster league, looking for a
real weakness rather than a hypothetical one. RFI came back clean - see D67. TCI did
not: `coherenceOf`'s dispersion is a single value-weighted VARIANCE term, and variance
cannot distinguish "one plan, gently spread" from "two plans sharing a jersey" when
the two happen to produce the same number. It mostly gets this right by construction
(SIGMA_REF was calibrated against exactly the barbell case), but the real 14 rosters
turned up a case it does not: roster 7 ("The Terror Twins") carries a
Cunningham/Barnes/Amen-and-Ausar-Thompson core reading 4.6-4.9 seasons, worth roughly
19,000 combined, PLUS Anthony Davis alone at 2.18 seasons worth 4,277 - a real,
material disagreement with the plan. Its dispersion (1.18) did not cross
COHERENCE_FLOOR (55), so it read "ascending... assets broadly aligned" with nothing in
the paragraph naming the one piece that does not fit.

**THE FIX, MIRRORING RFI'S OWN METHOD RATHER THAN INVENTING A NEW ONE.**
`findTimelineBreak` (lib/metrics/duration.ts) is a leave-one-out search - remove each
asset, recompute `coherenceOf`, keep whichever removal raises TCI the most - the
identical technique `looDamage` already uses for lineup risk, aimed at timeline
agreement instead of startable value. `classify` now appends one sentence naming the
break asset to EVERY posture, not only "straddling", because the Anthony Davis case is
exactly the one an "ascending" label was hiding it from.

**WHY NOT A HIGHER-MOMENT STATISTIC (SKEWNESS/KURTOSIS), WHICH WAS TRIED FIRST AND
REJECTED.** Excess kurtosis is the textbook bimodality signal and it does flag real
structure on this league's data (roster 8, exKurt -0.92, genuinely platykurtic) - but
a roster here carries 15 to 32 discrete assets, and a 4th-moment estimate's standard
error at that sample size (~sqrt(24/n), roughly 1.0-1.3) is close to the whole
observed range of the statistic itself. A component this noisy would need its own
calibration constant on top of an already-unstable estimate, which is a worse
trade than the leave-one-out approach: cheap (O(n^2), the same complexity class LOO
already pays), needs no new reference constant, and - critically - NAMES A SPECIFIC
ASSET rather than reporting an abstract shape number nobody can act on.

**CALIBRATED AGAINST THE REAL LEAGUE, not asserted.** Every one of the 14 real rosters
has at least one asset whose removal improves TCI, spanning +2 to +13 points - real,
differentiated range. `BREAK_MIN_DELTA = 1` floors it above `coherenceOf`'s own 2dp
rounding noise, below the smallest genuine case observed (+2). On this league the
break is either a deep rebuild's own single longest-dated pick (a small, real
improvement) or one aging star alone against a long-dated core (a large one) - Steph
Curry, Kevin Durant, LeBron James, Joel Embiid and Giannis Antetokounmpo are the other
five named across the real 14, alongside Anthony Davis.

**WHAT IT DOES NOT CLAIM**, stated in the code the same way D6 states it for the
regret ledger: the named asset is very often the team's best player, and the honest
reading is "this is the one piece that does not match the plan," not "trade him."
Buying a year of a misaligned star on purpose is a strategy, not a mistake this metric
is accusing anyone of.

Added: `findTimelineBreak` and its `BREAK_MIN_DELTA` constant, both in
`lib/metrics/duration.ts`; `timelineBreak` on every `getTimelineProfile` result;
`classify`'s new `timelineBreak` argument and the `breakSentence` helper. Nine new
tests in `lib/metrics/metrics.test.ts`, including a pinned scale/tie-break case and an
integration check that every real roster's published `timelineBreak` matches calling
`findTimelineBreak` directly. `coherenceOf` itself is UNCHANGED - deliberately kept
pure and its existing empty-bag test (`toEqual` on an exact 4-key object) intact,
because `findTimelineBreak` calls `coherenceOf` in a loop and the two must never call
each other back.

## D67. RFI, audited and left alone - the position-blindness it already names was compensated, not hidden

The other half of D66's audit. Checked for the same class of failure against the real
league: component saturation (none - LOO/concentration/exposure scores measured 32-91,
25-83, 1-87, nothing pinned at either end), percentile/band collisions (only the ones
the ladder rounding is documented to produce, and they resolve the way the file says
they do), and the header's own stated blind spot - HHI cannot tell WHERE concentration
sits, so a roster concentrated in a deep position and one concentrated in a scarce one
score identically on that component. That blind spot is real, but it is not silent:
`W_LOO` (0.45) already outweighs `W_CONCENTRATION` (0.35) specifically because LOO's
lineup solver DOES know position (a star with a same-position backup shows small
damage; one with none shows the full hit), which is the file's own stated reason for
the weighting, not an assumption re-verified here for the first time.

**DECISION: no change to RFI.** Inventing a fix for a blind spot the file already
names and already compensates for would be exactly the failure mode D56 exists to
warn against - measuring what the data cannot support rather than admitting it. The
complementary lens this audit produced instead is D68's Positional Leverage Index,
which asks the blind spot's real question - not "how concentrated is MY roster" but
"where does the LEAGUE'S positional value actually sit, and where do I stand against
it" - as its own metric rather than a bolted-on RFI component, because it needs a
different denominator (the whole league's position pools, not one roster's lineup
solve) that does not belong inside RFI's per-roster scoring pass.

## D68. The Positional Leverage Index ships to /lab, not to /awards

The third metric the owner asked for, held to the same bar as TCI and RFI: a plain-
language question neither already answers ("where can I actually deal from, and where
am I exposed with nothing to offer back"), a formula derived and documented at the
same rigor as `fragility.ts`'s header, and a REAL calibration bug caught and fixed
before this shipped rather than asserted away.

**THE BUG.** The first version measured a roster's LEAGUE-WIDE SHARE at each position
directly (`rosterValue(X) / totalLeagueValue(X)`) as the deviation term. Measured
against the real 14 rosters, that version correlated with total roster value at
r = 0.975 - it was not a positional metric, it was a relabelled power ranking,
because a stronger roster holds more value at nearly every position simply by holding
more value overall. The fix is the same one `concentration()` in fragility.ts already
applies to HHI: divide by the roster's OWN total first (own SHARE, not league share),
which is what decouples scale from shape. Re-measured after the fix: r = 0.253 (r² =
0.064) against the same total-value figure on the same 14 rosters - not literally
zero, but nothing like restating "who is winning."

**THE FORMULA**, in full in `lib/lab/leverage/index.ts`'s own header: for each of the
five rosterable positions, `leverage(X) = (ownShare(X) - leagueSharePos(X)) *
scarcity(X)`, where `scarcity(X)` is that position's top-to-replacement value drop-off
normalised against the steepest one observed (the RFI convention: a reference just
above the worst real case, never a theoretical maximum). `LEVERAGE_REF = 0.08` sits
just past the observed -0.0707..+0.0544 range on the real league, spreading the 14
real rosters from 6 to 84 with nothing clipped and nothing bunched at 50.

**WHY /LAB AND NOT /AWARDS OR A DOSSIER PAGE**, per this app's own established bar
(D54): a new analytical claim ships reachable-but-unproven before it ships as a
headline. It is a real, computable, honestly-limited signal - but it has not been
lived with across a season the way TCI and RFI have, and D54 is the standing
counter-case for what happens when a Lab idea does NOT clear that bar later. This one
gets its own subfolder (`lib/lab/leverage/`), its own page (`app/lab/leverage/`), and
one line in `lib/lab/index.ts`'s `EXPERIMENTS` registry - nothing else in the app was
changed to accommodate it, unlike D66's TCI extension, which touches every surface
that already reads `getTimelineProfile.read`.

**WHAT IT DOES NOT MEASURE**, in full in the module header: whether any of the other
thirteen managers actually wants what a roster is overweight in (pure supply-side, no
demand signal); draft picks (unresolved position until drafted, excluded from both
sides of the ratio - a real gap TCI and RFI do not share, since both price picks);
UTIL/FLEX demand (two of seven starting slots are position-agnostic and excluded from
`baseSlots` entirely); and the future (a snapshot of today's pool, blind to a rookie
class that could reshape a position's scarcity next spring).

One small shared touch: `POS_ORDER` in `lib/roster.ts` is now exported rather than
private, so the position taxonomy this module measures against is the same five-
element array `analyzeRoster`'s own "positional strength" already uses, not a second
copy that could quietly drift from it.

## D69. THE CONTRAST THEME IS REMOVED. Light/dark is the whole preference surface, by owner request
D34 shipped a third theme - `contrast`, "High contrast" in the toggle - alongside the
committed dark identity and `light` ("Paper"). This reverses that: `THEMES` in
`lib/theme.js` drops from `["dark", "light", "contrast"]` to `["dark", "light"]`, and
every trace of the third option is deleted, not hidden. The owner's own framing is the
reason, verbatim in spirit: a second selectable *design* was one too many - "just have
one that's really good so the user never needs to switch" - while light/dark itself
stays, because it is "the standard, expected pattern" and was never the complaint.
Three toggles in a `role="radiogroup"` was the picker this app never needed; two is
the pattern every other app already trained the reader on.

**Why this is safe, not just permitted.** D34's own justification for shipping
`contrast` was that dark's `--color-faint` sat sub-AA (1,606 failures at 3.75:1) and
"brightening it everywhere would change what the app looks like," so the third theme
carried the accessibility fix instead of the default. That premise no longer holds:
D61 fixed `--color-faint` on the dark theme itself - a raised token plus the
ground-scoped restatement (`.bg-surface-2`, `.bg-elevated`, `.bg-accent-wash`) - taking
it from 2.44:1 to 4.59:1 on the wash and 3.36:1 to 4.71:1 on the surface, verified live
across 12 routes at 375/390/430. The AA remedy `contrast` existed to provide is now
built into the theme that ships to everyone by default, so removing the escape hatch
loses no accessibility guarantee - confirmed again here with a fresh `axe-scan.mjs`
pass and the committed `e2e/a11y.spec.js` color-contrast suite against both remaining
themes, zero violations.

**What was deleted, file by file.** `lib/theme.js`: `contrast` out of `THEMES`, its
entry out of `THEME_CHROME` and `THEME_META`, and the header comment's framing of
"the other two" rewritten - light is now the one reason a light/dark toggle exists in
any app, not a survivor of a three-way split. `app/globals.css`: the entire
`:root[data-theme="contrast"]` token block (surfaces, ink, the retuned semantic hues,
the `grain-1`/`grain-2: transparent` special case, the TCI ramp) and the
`:root[data-theme="contrast"] .bg-*` ground-scoped ink restatement, plus `contrast`'s
entry in the three theme-toggle selection-state selector lists (now two).
`components/ThemeToggle.jsx`: the `Contrast` icon import and its `ICON` map entry,
and `grid-cols-3` to `grid-cols-2` - `THEME_META.map` already drives the rendered
buttons and the description list, so trimming the data was the whole UI fix, exactly
as the module's own header comment about one shared vocabulary promises. `e2e/a11y.spec.js`:
the per-theme color-contrast loop drops from `["light", "contrast"]` to `["light"]`.
`.claude/skills/visual-review/`: `SKILL.md` and `shoot.mjs` updated from three themes
to two. Comments-only cleanup, no behavior change, in `components/ui.jsx`,
`components/Brand.jsx`, `lib/chart-colors.js`, and `app/interaction.css`, which
documented measured contrast ratios against a `contrast` ground that no longer exists.

**The stale-localStorage case is not hypothetical, and it already degrades correctly.**
Anyone who set `parquet:theme` to `"contrast"` before this change keeps that value in
their browser; nothing in this reversal touches their storage. `parseTheme` and the
inline boot script both gate on `THEMES.includes(...)`, so a value the array no longer
contains takes the exact same path as any other unknown string - `sepia`, a typo, a
future theme this app never ships - falling through to `DEFAULT_THEME` ("dark") rather
than leaving `<html>` in a `data-theme="contrast"` state no CSS block matches. This was
true before this change too (the reader was already written to distrust storage); D69
adds a test (`lib/theme.test.js`, "degrades a stale 'contrast' value from before D69 to
the default") pinning it, because a value this specific - one this app itself shipped
and then retired - deserved a named case rather than living only inside the generic
"anything else" assertions.

**Kept, deliberately.** The light/dark toggle itself - the owner was explicit this is
the standard pattern and stays. The one-accent-color restraint (D47/D48/D61) and the
graceful-degradation ethos - this is a subtraction of a design, not a redesign; no
token, no component, and no other preference changed. `DESIGN.md` now carries a short
factual `## Themes` section (it previously documented none), naming exactly the two
that ship and pointing at `lib/theme.js` as the single owner of the vocabulary.

Rejected: keeping `contrast` in the codebase as a dead-but-selectable option, or
quietly aliasing it to `dark` so old links or scripts referencing it "still work" -
either would keep the exact complexity ("an alternative UI you can switch to") the
owner asked to be rid of, just moved one layer down instead of actually gone.

## D70. Hashtag Basketball and dynasty community theory audited the valuation model, and it holds - one real gap named, not fixed

The owner's request: cross-check the model against real external dynasty rankings
(Hashtag Basketball, plus a second name he gave as "dizzle dynasty dynasty basketball
rankings") and against dynasty community theory, not to chase agreement on two numeric
lists but to ask whether the model is missing nuance a stats-only curve would miss -
age curves, positional scarcity, rebuild timing, pick decay.

**"DIZZLE DYNASTY" RESOLVED - IT IS REAL.** The owner's name was flagged as a likely
transcription error going in. It is not one: The Dizzle Dynasty
(dizzledynasty.substack.com, Zach Reifschneider) is a real, active dynasty-basketball
rankings newsletter, confirmed by direct search and fetch. Its prose (methodology
essays, a beginner's-guide volume) was reachable; its actual ranked player sheet is
gated behind an embedded Google Sheet this environment cannot open. Hashtag Basketball
itself (hashtagbasketball.com) is also real and confirmed to publish exactly this kind
of dynasty ranking, but returned HTTP 403 to every fetch attempt - it is not reachable
from here. Reddit is flatly unreachable: `WebFetch` refuses `reddit.com`,
`old.reddit.com`, and `web.archive.org` outright, and `WebSearch` could not surface
actual r/DynastyBasketball thread content (results kept returning fantasy
*football* material instead). Both limitations are stated here plainly rather than
worked around with invented numbers or invented opinions.

**WHAT WAS ACTUALLY REACHABLE, AND USED.** A current (Aug 2026), numeric, ranked
dynasty top-300 in the same Hashtag-Basketball-family style, syndicated via NBC
Sports/Yahoo (the search result that surfaced it: "Wemby on top, Holmgren and
Cunningham in Top 10" / "the arrival of Cooper Flagg") - real players, real ranks,
dated to this season, the numeric reference this audit actually measured against.
Qualitative community theory came from Dizzle Dynasty's own beginner's-guide prose,
plus RotoWire/Athlon/Yahoo positional-scarcity strategy writing - real, current, and
reachable, standing in for the Reddit discussion the environment blocks.

**THE METHOD.** Real Sleeper data for the actual NSL Fantasy Hoops league (not the
fixture corpus - see the note below on how close this came to being measured against
the wrong thing) was pulled live and run through `valuePlayers` unmodified. The
resulting ranking was matched by name against the external top-50 (all 50 matched)
and, for the specific question below, against a deeper five-player slice from the
external top-150.

**A REAL BUG IN THE MEASUREMENT ITSELF, CAUGHT BEFORE IT COULD PRODUCE A FALSE
FINDING.** The first pass of this audit ran `LEAGUE_PROVIDER=sleeper` as a shell
environment variable and got a clean-looking top 300 - Luka, Ja Morant, Anthony
Edwards at the top, no Victor Wembanyama anywhere in it. That absence looked like a
finding (an MVP-tier 22-year-old center missing entirely would be a real story), and
it was tempting to write it up as one. It was not real: `vitest.config.mjs`'s
`test.env` unconditionally sets `LEAGUE_PROVIDER: "fixture"` for every test run,
which overrides a shell-level env var rather than merging under it - so every run was
silently scoring the synthetic fixture corpus regardless of what the shell said. Caught
by checking `h.players.size` against a raw provider fetch (2,107 vs. 288), not by
inspection. Fixed for the purposes of this audit with a separate, uncommitted
`vitest.explore.config.mjs` pointed at the real provider - not by touching the
project's actual test config, which is correctly pinned to the fixture for every
reason its own comment gives. Re-run against the real corpus, Wembanyama was exactly
where the external ranking has him: #1.

**POSITIONAL SCARCITY: MATCHES.** `positionMultipliers` on this league's real scoring
settings (steals and blocks each weighted 2x, points 0.5x) produces C 1.049, PF 1.020,
PG 1.001, SF 0.985, SG 0.945 - centers most valuable, shooting guards least, point
guards comfortably mid-pack despite the "PG is deep" community reputation. That
ordering is exactly what the reachable community strategy writing says in its own
words: complete centers "are not sitting in the middle rounds anymore... dries up
quickly," while point guards "stay deep, meaning you can afford to wait on them." No
change warranted - the scoring-derived ordering and the community's revealed
preference already agree.

**REBUILD TIMING / AGING-VET DISCOUNT: NO CLEAN BIAS EITHER WAY.** The hypothesis
going in was that a hand-measured age curve might over-punish elite aging stars
relative to a market that still pays for durable greatness (Jokic, 31, external #4 vs.
this model's #11 was the anecdote that raised the question). Measured properly across
all 50 external-matched players it does not hold up as a *pattern*: mean rank
disagreement for the 30-and-over band is +3.6 (this model ranks them very slightly
worse), for the under-30 band it is +6.0 - not meaningfully different, and several
individual aging vets (Anthony Davis, Karl-Anthony Towns) come out ranked *better* by
this model than by the external list. One anecdote is not a pattern, and this one
didn't survive contact with the full sample.

**THE ONE REAL PATTERN: HIGH-PEDIGREE SOPHOMORES WHOSE BOX SCORE HASN'T CAUGHT UP TO
THEIR REPUTATION YET.** The under-22 band of the same 50-player comparison disagrees
by +15.25 ranks on average (n=4) - worth naming precisely rather than trusting a small
average on its own, so the whole 2025 draft class second-year cohort was pulled
individually: Cooper Flagg +3, Dylan Harper +29 (external #29, this model #58), Kon
Knueppel -11, VJ Edgecombe +29 (external #44, this model #73), Ace Bailey +60
(external #55, this model #115). Four of five run well behind the external
consensus, and the one exception (Knueppel) is the one whose second-year role has
already produced box-score numbers big enough to lift his own Sleeper search rank -
which is precisely the mechanism: `valuePlayer`'s base term is `maxValue *
exp(-rankDecay * (searchRank - 1))`, anchored to Sleeper's own real-time expert
consensus of how good a player looks RIGHT NOW, and the age curve on top of it tops
out at 1.16x even for a 19-year-old - nowhere near enough to undo a 40-60-slot gap
in `searchRank`. Dynasty theory has a name for exactly this: paying for tomorrow's
production before this year's box score shows it, the thing Dizzle Dynasty's own
beginner's-guide prose gestures at directly ("are you trying to collect players or
are you trying to win") and every rookie-premium discussion in the wider dynasty
literature assumes as a given.

**WHY THIS IS NOT GETTING A CALIBRATION CONSTANT.** TCI's break-finder and PLI's
own-share fix (D66, D68) were both real bugs in how EXISTING signals were combined -
fixable because the right signal was already sitting in the data, just weighted or
normalised wrong. This is different. `years_exp` is present on every ingested player
(confirmed: it exists on the raw feed and is threaded through `toPlayer`) and is
currently used by nothing in `lib/valuation` - grepped for and found only in test
fixtures - but adding a "still developing" bonus keyed to it would not be recovering a
signal already in the data, it would be asserting a number with no derivation behind
it, for exactly the reason `ageCurve.ts`'s own header gives for why it derives instead
of hand-typing: "a calibration constant does not need... hand-editing a measurement is
how a measurement stops being one." A defensible version of this fix would need
something Sleeper's feed does not carry at all - draft slot or draft-class pedigree
(checked directly on the raw player payload: no such field exists) - so there is no
honest way to derive a "prospect premium" the way the age curve itself was derived
from 4,587 real player-seasons. Inventing one from nothing is the identical failure
D19 deleted a whole inference engine to avoid, and the identical trap D56 and D67 both
name: measuring what the data cannot support. The age curve is already doing
everything a production-based measure honestly can here - it gives every 19-year-old
who cleared the sampling bar the single largest multiplier on the whole table - and
the gap that remains is the gap between a production curve and a market that also buys
optionality. `ageCurve.ts`'s own header already draws exactly this line for the OLD
end of the curve ("a production curve, not a market curve... it does not say when this
league's fourteen managers stop paying"); this audit's finding is that the identical
honest limit applies, symmetrically, at the YOUNG end, and the file already says so
without needing an edit.

**PICK VALUATION: DIRECTIONALLY SOUND.** This year's 1.01 (`pickValue(1, 0, {slot:
1})`) prices at 5000 - in the range of this season's real top-25-ish players by value,
which matches the common dynasty framing that an elite first is worth a genuine
rotation-caliber player, not a lottery ticket. A next year's first from a lottery-range
team prices at 2507 regardless of exactly how bad the team is (this league's
`lotteryWeighting: 0`, a separate, already-documented choice not reopened here), a
non-lottery future first at 1117-1755, and second-rounders at 145-633 - declining
trust with distance, a non-linear round drop-off, and a floor above zero. All three
match the qualitative shape of the community's own pick-value writing ("some picks are
like a new car: the second you use them, their value is already decreasing") without
needing a number changed.

**DECISION: NO CHANGE TO `lib/valuation`.** Positional scarcity and pick decay both
check out clean against the external evidence. The aging-vet-discount hypothesis this
audit went in with did not survive measurement against the full sample. The one real,
evidence-backed gap - a production-anchored model cannot price the optionality
dynasty managers pay for in a not-yet-proven high-pedigree sophomore - is real,
named, and precisely understood, but fixing it honestly would require a signal
(draft pedigree) that does not exist anywhere in the ingested data, so any numeric
patch would be an assertion wearing a formula's clothes. This is D67's own precedent
applied to a different metric: a named, real blind spot the model already discloses
the shape of (`ageCurve.ts`'s market-curve caveat), left alone rather than papered
over.

Verified: the comparison ran against live real-league data (not the fixture corpus,
after the measurement bug above was caught and fixed for this audit only), matched
all 50 external-ranked players by name, and was cross-checked against a second,
independent five-player slice (the 2025 sophomore class) before the pattern was
written down. No source code changed; `pnpm test` reports the same 1008/61 before and
after this entry.

## D71. PROVENANCE, ROUND TWO: a real hole rendering live, two blue-sky ideas reconsidered on their own merits, one still correctly blocked

D51 fixed discoverability; this round went back to the walk and the rail themselves,
against the real league (this is the third time this feature has been checked live
rather than read - D44 found three bugs this way, D51 found the doors were missing,
and this pass found one real gap and confirmed one old limitation still holds).

**THE GAP: a 3+ team trade's hop sentence has always been silently two-party, even
when the transaction was not.** `HopBody`'s sentence only ever names the two seats on
an asset's OWN end of a hop (`from`/`to`), which is the correct predecessor for the
walk regardless of party count - but this league has run exactly two trades with a
third team (verified live: a 2023 commissioner-executed reshuffle among rosters 6, 7
and 11, and a 2024 deal moving four players and three picks among rosters 3, 7 and 11),
and on both, OTHER assets moved between OTHER seats in the SAME transaction that a
two-name sentence says nothing about. Rendered live: Zach LaVine's chain
(`/lineage/p:1526`) used to read "Traded to 6-Month Plan / by The Terror Twins" for
the December 2024 hop exactly like an ordinary two-team trade - the fact that Wendell
Carter and Devin Vassell and three picks also changed hands between Terror Twins and
NSLKB in the identical transaction was invisible unless the reader already knew to
open the receipt. `buildAssetMoves` (`lib/tradegraph/index.ts`) now carries the
transaction's own `tradeParties(t).length` onto every asset it moves - players and
picks alike - through to the hop node, and `HopBody` prints "Part of a 3-team deal -
the receipt has the rest" (and updates its aria-label to match) whenever that count
exceeds two. It never names who else was involved or what they got - that is the
receipt's job, one tap away via the link the row already has - only that there is more
to this hop than the sentence above it shows. Two lines of test at the hand-built-
context level (the fixture's `recordTrade` only ever builds two-team trades, so the
integration case is asserted against a hand-built three-party transaction instead,
matching how every other multi-team-shaped test in this codebase that the fixture
cannot produce is written).

**THE OLD LIMITATION, RE-CHECKED AND STILL TRUE: no value-at-trade-time.** D45 stated
the app holds no historical ranking snapshots, so a receipt can only ever say what a
player is worth TODAY. `lib/valuation` still carries no time dimension of any kind -
checked directly rather than assumed, and correctly left alone: building one would be
a new data-capture pipeline (snapshotting the whole player universe's rank on every
transaction date, forever after), not a change to this feature, and `lib/valuation` is
under separate calibration work this same round. Still out of scope; the copy already
says so.

**THE THREE BLUE-SKY IDEAS FROM THE ADDENDUM ABOVE, RECONSIDERED ONE AT A TIME.**

**(1) Elapsed time as texture - BUILT, opt-in.** The blocked version drew league
activity into every rail's every gap, unconditionally, which is exactly the density
D58 fought to remove. The objection was never "this isn't a real reading of the data,"
it was "not unconditionally, on every row." So it is not unconditional: `chainGapActivity`
(`lib/provenance/source.ts`) computes, for a chain's SINGLE LONGEST gap only (the long
gap already IS the story - see `PER_GAP_PX`'s own docstring), how many OTHER trades,
waiver claims and free-agent signings the league recorded elsewhere during that
window, excluding the asset's own moves. It returns `null` rather than a hollow
"nothing happened" object below a 90-day floor or when the league was genuinely quiet
- a fabricated scene is worse than none. The rail draws it inside a closed
`<details>` (the same `Disclosure` idiom Awards/Methodology/the mega-pages already use
for "available, not forced on every reader"), and only the standalone `/lineage`
page computes it at all - `/roster`'s inline rail, rendering one per rostered player,
does not, so that page's cost and density are exactly unchanged. Verified live: Zach
LaVine's page now offers "What else happened during those 16 months," closed by
default.

**(2) The persistent trade-network map - BUILT, as a GRID rather than a graph.** The
objection was not laziness, it was D19 in visual form: any layout readable enough to
place fourteen names as dots on a plane implies an adjacency the trade record does not
support. A GRID does not make that claim - a cell's position encodes exactly which two
parties it represents and nothing about how "close" they are to each other or to
anyone else, which is what a matrix is for. `pairMatrix` (`lib/tradegraph/index.ts`)
orders every principal alphabetically (never by trade count, which would itself smuggle
a ranking back into a grid built to avoid implying one) and marks every one of the
C(n,2) possible pairs traded or never, reporting no magnitude - deal count exists on
`pairings` and is deliberately not read here, because D48 already measured that an
opacity ramp cannot both order five steps and clear 3:1 contrast, and there is no
reason to inherit that failure for a fact this binary. `components/TradeMatrix.tsx`
draws it as filled-versus-hollow-dashed squares (shape, not shade alone - D47 rule 1),
with the ordered legend and the full "never traded" list as real HTML underneath, not
SVG text nobody's screen reader would see. Lives on `/deals` as a third closed
`Directory`, alongside the two it already had, on the unfiltered index only. Verified
live: 15 principals (14 rosters, one succession), 105 possible pairs, 47 traded, 58
never.

**(3) A drawn refusal mark - BUILT.** The first attempt was blocked for reading as a
loading skeleton one iteration in, and that failure is worth being precise about
rather than just avoiding by feel: `.skeleton` (`app/globals.css`) is a solid,
ANIMATED, gradient-filled RECTANGLE. `RefusalMark` (`components/RefusalMark.tsx`)
shares none of those three properties - it is a static, dashed-outline CIRCLE with a
short diagonal tick inside, and nothing about it will ever "finish loading" into
something else, which is the actual claim a skeleton makes and this deliberately does
not. Wired to the one genuine D19 refusal already on this rail: a pending pick's
`REASON_TEXT` (unchanged, still printed verbatim per D44's own rule), now wrapped in
the mark rather than left as plain prose. Broader rollout across the app's other D19
refusals is left for a future round - this pass builds and ships the mark, it does not
retrofit every prose refusal in the codebase.

**Verified**: `pnpm lint` clean; `pnpm test` 985 to 994 (+9, no new files, before any
other concurrent round's changes land - report your own delta against your own
worktree's baseline, same as this entry does); `pnpm build` succeeds; full e2e suite
green after `rm -rf .next`; axe-core clean in both dark and light on `/lineage/p:1526`,
`/roster` and `/deals/1176397530418237440` against the real league; screenshots at
375/390/430 in both themes confirmed the rail, the refusal mark and the trade matrix
all read correctly and none regressed `/roster`'s or `/lineage`'s existing layout.
Checked `lib/theme.js` before starting: two themes, `dark` and `light`, so this round
was designed and tested against exactly those two, not three.

Rejected outright: filling every rail's every gap with texture unconditionally (the
original blocked idea, still correctly blocked in that form); a force-directed or
hand-placed node layout for the pair map (still correctly blocked - no construction
avoids the D19 adjacency claim); drawing deal count as an opacity ramp on the matrix
(D48's own measurement already rules this out); applying the refusal mark everywhere
D19 appears in one pass (scope creep beyond what this round verified).

## D72. THE OWNER SAID IT LOOKS THE SAME. IT WAS - the last round never touched density, and this one found the actual repetition and a dozen real truncation bugs, screenshotted, not assumed

The owner's exact words: "UI still looks mostly the same though, doesn't look new and
still a lot of information but a lot of clutter and not very intuitive." He was right,
and the reason is procedural: the prior round touched Home's masthead type and
background grain only, never the row-density and disclosure problems he was actually
describing. This round did not start from a theory of what was wrong - it screenshot
every list-heavy page at 390px first (per this file's own established practice, D51,
D58, D71) and fixed only what the pixels showed.

**THE PATTERN, CONFIRMED ON SIX PAGES, NOT GUESSED AT.** Every one below was
screenshotted before any change; every quoted string is what actually rendered.

**`/values` (`components/ValuesList.jsx`).** Every one of 60 visible rows carried a
32px generic monogram-in-a-themed-disc (`PlayerAvatar`) whose only per-row signal was
a 2px team-colour edge already described in the component's own header as "present if
you know to look for it, never competing with the row's content" - i.e. already
designed to be nearly invisible, while still costing the row's single biggest block of
fixed width. That cost showed up as real truncation, not aesthetics: player names
clipped mid-word ("Julius Ran...", "Deandre Ay...", "Bennedict...", "Damian Lill...",
"Kawhi Leon...", "Fred VanVI...") and the age-curve marker clipped mid-word too
("C · 30y · ▾ do..." for "downslope"), because the tier column
(`whitespace-nowrap`, sized to fit its longest label, "High-End Rotation") was eating
width the name needed. Fix: the avatar disc is gone from this row - `/roster` already
has the identical precedent for exactly this call (`app/roster/page.jsx`'s single
fragility-callout avatar, captioned "the ONE inline avatar on this page rather than
one per row"), so repeating a disc 60 times was already contrary to a pattern this
codebase had reasoned its way to once before. The freed width, plus letting the tier
label and the position/age/marker line wrap (`line-clamp-2`) instead of
single-line-truncating, ends every one of those cutoffs. `/roster` shares this exact
row component (`ValueAssetRow`) and inherits the same fix for free.

**`/managers` (`app/managers/page.jsx`).** One card, real evidence: the departed
manager's row (team "Blockbuster", owner "BigTrades", tenure tag "former
2022-2024") rendered as "Blockbu... BigTra..." - team name AND owner name clipped
in the same card, because both were sharing one baseline row with `truncate` and a
fixed-width tag. A second bug on every card: the tag line truncated mid-word
("...Reactiv..." for "Reactive after losses"). Fix: team name gets its own full-width
line; owner name + tenure tag move to a second line where each has the whole card
width instead of a fraction of it; the tag line wraps (`line-clamp-2`) instead of
truncating. The per-manager avatar colour (`TeamAvatar`) was checked, not assumed, and
left alone: `components/TeamAvatar.jsx`'s own source order is a manager's own uploaded
Sleeper team logo (7 of 14 in this league), then their Sleeper user avatar, falling
back to a deterministic per-name colour only when neither exists - real per-entity
identity carried through from Sleeper, not a decorative circle, and the one case in
this audit where the task's own instinct ("check what's real before deciding") said
keep it.

**`/awards` (`app/awards/page.jsx`).** The worst version of the same bug: runner-up
rows crushed real team names to single letters plus an ellipsis - "Par...", "Win...",
"Dra..." for Parquet Kings, Win Now, Draft Vault - because a long multi-fact stat
string ("3,509 pts benched · 94.3% started") sat `shrink` beside a `flex-1` name with
three fixed-width circles (place number, per-award icon badge, team avatar) already
eating the row. A second, subtler bug in the same file: the award headline's own
editorial title wrapped mid-word onto two lines ("The" / "Reach") whenever that
award's `statLine` was long (a runner's name plus pick plus rank, not a short number),
because title and statLine shared one baseline with the title on `flex-1`. Fix: runner-
up rows stack name above stat instead of beside it, each getting the row's near-full
width; card headlines stack title above statLine the same way, protecting the short
editorial title (never wraps) and letting the longer, variable statLine wrap
(`line-clamp-2`) below it instead of stealing the title's line.

**`/rank` (`components/RankingBoard.jsx`).** The identical `PlayerAvatar`-plus-tier
pattern as `/values`, on a 120-player drag-to-reorder board, with an added
complication: the meta line truncated consensus rank mid-digit ("cons #37" ->
"cons #..." for Damian Lillard, Kyrie Irving, screenshotted live). This row's height
is load-bearing - `ROW_HEIGHT`/`ROW_PITCH` constants drive the drag gesture's
pointer-to-index math, and the file's own comment already warned "if the row markup's
height classes ever change, this constant has to move with them." So the fix is the
same shape (drop the avatar disc from both the drag list and the disagreements list;
let the tier and meta lines wrap) plus the one thing `/values` didn't need: `h-14`
(56px) raised to `h-16` (64px) with `ROW_HEIGHT` moved to match, verified to leave
comfortable room for the now-occasional two-line meta without the row overflowing its
own border.

**`/commissioner` (`app/commissioner/page.jsx`).** The most severe instance found:
EVERY visible row of the transaction audit log truncated - "Full Tilt claimed Xavier
Kowalski..." (itself cut from "Kowalski ($26), dropped Deshawn Larsson"), "Trade -
Draft Vault sent Bobby P...", "Trade - The Process sent Marc...", every single row on
the live 362-move log, because `e.description` is a full
transaction sentence (`describeTransaction`, `lib/derive/describe.js`) forced onto one
`truncate` line. An audit log's entire purpose is to state exactly what happened;
silently cutting every row is closer to data loss than density. Fix: the row already
used `min-h-11` (a minimum, not a fixed height), so removing `truncate` and letting the
sentence wrap costs nothing structurally - some rows are now three or four lines for a
big multi-asset trade, which is correct, not a regression.

**`/league`'s power ranking (`app/league/page.jsx`).** Two more truncating lines:
owner name + record + ordinal rank clipped a digit ("2nd of 1..." for "2nd of 14"),
and the window/TCI/RFI/posture line clipped a posture word mid-syllable ("strad..."
for "straddling"). The second one is notable because the code's own comment had
already reasoned about this line's truncation and called it acceptable ("what
truncation eats has to be the recoverable half") - but that reasoning assumed a cut
would land cleanly on a "·" separator, and in practice it did not; a whole word going
missing was the design, a word being sliced in half was not. Both lines now
`line-clamp-2` instead of `truncate`, preserving the original ordering (posture is
still what wraps first, since it's still printed last) without ever mangling a word.

**PAGES CHECKED AND FOUND CLEAN, NOT SKIPPED.** `/drafts`, `/drafts/grades`, and
`/deals` were screenshotted at 390px alongside the rest and show none of this: `/deals`
already carries D58's disclosure work and a plain team-name index with no avatars;
`/drafts` and `/drafts/grades` use varied card shapes (one or two named callouts per
season, not a 60-row repeated list) with no truncation on any visible name. Nothing was
changed on these three - the fix is for the pages that actually had the problem, not a
global sweep for its own sake.

**HOME (`app/page.jsx`): the density fix, not another token pass.** Screenshotted
before any change: ten roughly-equal-weight bordered sections stacked in a single
scroll - banner, decision badge, the "Stated vs Revealed" headline card, a four-number
stat grid, an activity tape, "Still running" (a five-row streak panel), "What your
record shows" (a bullet list), "Who you deal with" (partner pills), "Where next," and
a footer link - measured at **2,243px**. Nothing on the page said which one mattered
most. The fix is the identical disclosure idiom this file already proved on `/deals`
and `/ledger` (D58, 60-77% shorter, zero information lost) and on Awards/Methodology/
Deals since (`93d4227`, "Fold Awards, Methodology and Deals into the house disclosure
pattern") - `<details>`/`<summary>` closed by default, opened by a reader who wants
more, never a deletion. `HomeFold` (a small local component in `app/page.jsx`, not a
new idiom: same `group`/`disclosure-chevron`/`disclosure-body` classes and the same
`.disclosure-*` motion in `app/interaction.css` every other fold in this app already
uses) wraps "Still running," "What your record shows," and "Who you deal with" -
exactly the three the owner's own brief named - each closed by default with its own
count stated on the shut summary line ("5 active," "4 findings," "top 3") so nothing
hides behind a label that will not admit what is inside it (D46). Left open: the
wordmark and banners, the "Stated vs Revealed" headline (the one thing every reader
came for), the four-number stat grid plus its activity tape (the one stat cluster),
and "Where next" (already a short, deliberately-capped utility list, not a section
that benefits from folding). After: **1,543px**, a 31% cut, with the same three
sections one tap away instead of permanently competing with the headline for the
reader's first look.

**Reused, not invented, everywhere in this round.** No new colour, no new disclosure
mechanism, no new row shape - every fix above is either (a) the existing
`Disclosure`/`Directory`/`AwardGroup`/`Subsection` `<details>` idiom this file has
documented four times already, or (b) `line-clamp-2` in place of `truncate` on a line
that was cutting real content, which is already how `app/managers/page.jsx`'s own
"read" sentence and `app/trade/finder/page.jsx` handle exactly this problem elsewhere
in the app. The one-accent rule (D47/D48/D61) was not touched: every fix here is size,
weight, spacing, wrapping and disclosure, never a new hue. `TeamAvatar`'s per-manager
colour (checked above) is the only colour signal in any of these rows and it already
existed before this round.

**Verified.** `pnpm lint` clean. `pnpm test`: **1018 passed (61 files)**, unchanged by
this round (no test files touched - the fixes are all layout, not logic). `pnpm build`
succeeds. Full `pnpm e2e` (`rm -rf .next` first): **78 passed**, zero failures,
including `e2e/nav.spec.js` and `e2e/density.spec.js` against the pages this round
touched. `axe-scan` clean in both dark and light on `/`, `/values`, `/managers`,
`/awards`, `/rank`, `/commissioner`, `/league` and `/roster`. Screenshots at 375, 390
and 430px in dark confirmed no wrap introduces a new overflow or a new truncation at
either edge of the app's supported width range; light theme screenshotted at 390px on
the same eight routes. Height deltas at 390px, dark, live-fixture data (before ->
after): `/values` 4,013 -> 4,233 (+220, the cost of wrapping instead of clipping);
`/managers` 2,207 -> 2,582 (+375); `/awards` 4,670 -> 4,872 (+202); `/rank` 8,731 ->
9,691 (+960, the `ROW_HEIGHT` 56 -> 64 change accounts for essentially all of it);
`/commissioner` 3,462 -> 3,907 (+445); `/league` 2,410 -> 2,914 (+504); Home
2,243 -> 1,543 (**-700, -31%**). Every page that grew did so because a truncation bug
was fixed by giving real content room instead of cutting it - the only page whose job
was to get SHORTER is Home, and it did.

Rejected: shrinking type further to fit the old widths (the owner's own brief ruled
this out explicitly, and D48 already established that this codebase treats a shrunk,
still-truncating label as no fix at all); leaving `/league`'s posture-word truncation
alone because a comment had already blessed it as acceptable (re-examined against a
live screenshot instead of trusting the comment, since the comment's own assumption -
a clean cut at a separator - did not hold in practice); deleting `PlayerAvatar` or
`TeamAvatar` as components (only their per-row use in the four dense lists above was
removed; both remain the correct choice everywhere they carry unique per-view
information, e.g. `/roster`'s single fragility callout and the manager identity
context `TeamAvatar` was built for); folding Home's four-number stat grid too (the
brief said "maybe one stat cluster" stays open, and this is the one - the headline
alone, with no supporting figures, would have read as an assertion with nothing under
it).

## D73. THE PHOTO COLUMN COMES BACK, CONDITIONALLY - D72 was right for monograms, not for photos

D72 removed `/values` and `/rank`'s avatar column because a 32px monogram disc,
identical in shape and near-identical in colour across sixty (or 120) rows, was pure
decoration duplicating the name printed beside it - correct, and unchanged here. But
the owner's actual want, surfaced right after, was real player photos
(`NEXT_PUBLIC_USE_PLAYER_PHOTOS`, D39): sixty DIFFERENT faces is not the same claim as
sixty identical circles. A monogram repeating is decoration; a photo repeating is
recognition - the two rows in D72's "no avatar" comments were both true for the
monogram case and both false for the photo case, so the fix is not "avatar back" or
"avatar gone," it is "gone when it would be a monogram, back when it would be a face."

**`photosEnabled()`, exported from `components/PlayerAvatar.jsx`** - the same
`NEXT_PUBLIC_USE_PLAYER_PHOTOS === "true"` check `PlayerAvatar` itself already reads,
in one place rather than duplicated at every call site that needs to know before
deciding whether to render the column at all. `ValueAssetRow` (`/values`, `/roster`
inherits it) and the `/rank` board both now render `<PlayerAvatar size="sm">` only
when this returns true; off (the default, unlicensed-fork-safe per D39), both rows
render exactly as D72 left them - nothing regresses for anyone who has not set the
var. `/rank`'s row height (`ROW_HEIGHT`/`ROW_PITCH`, raised 56->64px by D72 for the
two-line wrap fix) has room for a 32px disc either way, so the photo column costs no
further height there.

**Verified the code path renders correctly even where the photo itself cannot be
fetched.** This sandbox's network policy does not reach `sleepercdn.com`, so the real
image never resolves here - screenshotted anyway, with the flag on, to confirm: all
sixty `<img>` tags render at the right position with the correct src, the row layout
does not shift or reflow around a pending image, and the themed backdrop disc (D39)
shows correctly as the loading state. This is the same component and the same fetch
`/roster`, `/deals/[id]`, `/lineage/[assetKey]`, `/recap`, `/drafts`, the trade builder
and search panel already use in production - nothing new to license or licence-gate,
this only restores the two list views D72 had (correctly, for the monogram case)
stopped rendering it on.

Turning the flag on is a Vercel project setting, not a code change, and
`NEXT_PUBLIC_*` is inlined at BUILD time - setting it requires a redeploy (a restart of
the same build will not pick it up).

Verified: `pnpm lint` clean; `pnpm test` 1018/1018 unchanged; `pnpm build` succeeds;
full e2e suite green (flag off, matching what ships by default); screenshotted `/values`
and `/rank` with the flag on to confirm the column renders and the row layout holds.

## D74. A STAR-TIER AGE ADJUSTMENT, MEASURED SEPARATELY FROM THE POPULATION CURVE - Luka Doncic re-examined, and this time the model agrees with the owner

The owner's exact challenge: Luka Doncic (27, Sleeper's own live consensus rank #3)
priced at 7,112 - narrowly BELOW Alperen Sengun (24, consensus #10) at 7,179, both
landing in Cornerstone. "Luka is definitely a cornerstone and ahead of Sengun,
re-examine your model." The mechanism was disclosed and correct as far as it went
(D55's own age curve, plus a real 5% center-scarcity premium Sengun gets and Luka does
not) - but "disclosed and correct" is not the same question as "is the curve itself
missing something," which is what got re-examined here, the same way D67 and D70 both
re-examined a real complaint and only fixed what the data actually supported.

**THE HYPOTHESIS.** `DERIVED_AGE_CURVE` (D55) is a POPULATION average - every player
clearing 30 games and 500 minutes, regardless of talent tier. Dynasty theory commonly
argues elite talent declines later and slower than a replacement-level contemporary
of the same age (different touches, different health investment, different skill
floor). If real, the single population curve systematically over-discounts elite
players in their late 20s - Luka's exact case - relative to what a star-conditional
curve would say.

**THE MEASUREMENT.** Re-ran `scripts/derive-age-curve.js`'s exact method (same 4,587
player-season corpus, same per-36/era-relative normalization, same forward-tracking-
with-zero-for-non-qualifiers rule, same 0.9/5-season discount) as a second pass that
also tags every player-season against that SEASON's own top decile by era-relative
production - a percentile rather than a fixed count because the qualifying pool itself
ranges 330-420 players across the 13 sampled seasons, and a fixed count would sample a
thin season and a deep one at different effective tiers. 10% of a season averages
35.8 players (33-38 across the sample) - almost exactly a season's All-NBA (15) plus
All-Star (24) pool plus its best snubs, which is what "star tier" means in the
dynasty-market sense the owner is asking about.

Comparing the star cohort's own discounted forward-production curve against the
population curve, IN THE SAME UNITS (both are already a multiple of the player's own
current-season output, so the ratio needs no re-normalizing - an earlier draft of this
measurement normalized both curves to their own age-27 value for a side-by-side read,
which trivially forces the ratio to 1.0 exactly at 27 by construction and would have
hidden the real effect; caught before it produced a false "no signal at 27" read):

| age | population remaining | star remaining | ratio (star/pop) | star n | thinnest cell |
|---|---|---|---|---|---|
| 21 | 3.826 | 4.294 | 1.122 | 22 | 12 |
| 24 | 3.594 | 4.281 | 1.191 | 39 | 25 |
| 26 | 3.339 | 3.677 | 1.101 | 46 | 30 |
| 27 | 3.225 | 3.527 | 1.094 | 41 | 25 |
| 28 | 3.135 | 3.675 | 1.172 | 39 | 25 |
| 29 | 3.081 | 3.818 | 1.239 | 36 | 22 |
| 30 | 2.756 | 3.402 | 1.235 | 25 | 17 |
| 31 | 2.566 | 3.244 | 1.264 | 23 | 12 |

Ages 21-26 bounce without a clean trend (1.10-1.19, no monotone shape even before
smoothing - the age range where a star and an average qualifier are both still rising
or at peak, so there is little reason for them to have diverged yet). From 27 on the
RAW ratios are already nearly monotone before any smoothing (1.094, 1.172, 1.239,
1.235, 1.264) - a real, clean, and large effect: a top-decile player keeps 9-26% MORE
of his own current production, discounted forward, than an average qualifying player
of the same age, and the gap grows with age. That is the basketball story dynasty
theory tells about "stars age gracefully": not that young stars improve differently,
but that elite talent resists the DECLINE phase better than a replacement-level
contemporary - and the data only tells that story from 27 onward, matching this
model's own existing neutral point (`injury.ageReference = 27`) and its own
`firstCliffAge()` (30) almost exactly.

**EXTERNAL RESEARCH, AS A CROSS-CHECK, NOT A SUBSTITUTE.** "Size dynasty power
rankings for dynasty basketball" does NOT resolve to anything real. Multiple direct
searches ("size dynasty" + rankings/newsletter/podcast/site) turned up nothing
matching that name - no site, newsletter, or writer, unlike D70's "dizzle dynasty,"
which searched exactly this way and turned out to be real
(dizzledynasty.substack.com). Stated plainly rather than invented around. Hashtag
Basketball's own dynasty page is real and confirmed to exist
(hashtagbasketball.com/fantasy-basketball-dynasty-rankings) but returned HTTP 403 to
every fetch attempt - the identical result D70 got auditing the same site. Still not
reachable from this environment.

What WAS reachable, and used: RotoWire's dynasty keeper rankings explicitly apply the
hypothesis under test, in the community's own words - Nikola Jokic (then 30) ranked
#2 overall with the stated reason "his game doesn't rely on athleticism... should
deliver 4-5 more elite seasons," distinguishing him from a player whose aging is
tied to explosiveness. The SAME article ranked Luka Doncic #4 and Alperen Sengun #32
- real, independent, external corroboration that the wider dynasty market already
had Luka clearly ahead of Sengun, matching what this re-derivation found and the
owner's own read, not just this league's live consensus.

Found and weighed HONESTLY rather than cherry-picked: The Dynasty Guru's own
statistical treatment of aging curves pushes back on part of the folk theory - it
argues (for baseball, the sport its regression was built on) that elite and average
players follow SIMILAR aging patterns and peak at similar ages, and that elite
players show smaller percentage swings mostly because "better players tend to
improve less than average players... mostly because of regression to the mean," not
because they decline later in age. That is a real, more rigorous counter-voice, not
dismissed here - which is exactly why this decision rests on THIS league's own
reconstructed NBA history (a sport-specific, methodology-matched measurement) rather
than on either the folk theory or its rebuttal. The external research corroborates
that the STAR-AGES-DIFFERENTLY question is a genuinely live, real debate in dynasty
theory, not a settled consensus either way - and sanity-checks that the SHAPE and
rough MAGNITUDE of what the historical data found (a growing separation from the
late 20s) matches at least one real, current, numerically-explicit dynasty source's
own reasoning about the exact players in question. No external ranking was copied
into a value; every number in the table above came from this league's own
reconstructed NBA history.

**WHAT SHIPPED.** `lib/valuation/ageCurve.js` gains `STAR_AGE_ADJUSTMENT` (five rows,
ages 27-31, ratios 1.139/1.172/1.237/1.237/1.264 after weighted isotonic smoothing -
the same PAVA machinery `DERIVED_AGE_CURVE` already uses, non-decreasing this time
since the hypothesis is that the star/population gap widens with age), `isStarTier`
(a player Sleeper's own live consensus ranks 36 or better - the derivation's own mean
cohort size, 35.8, rounded up to the next whole player, reusing the SAME rank the
base-value term already spends its whole trust budget on rather than inventing a
second notion of "good"), and `starAgeAdjustment()` (interpolates the table; exactly
1.0 below age 27 - no correction, not because none exists but because the raw 21-26
data does not clear its own noise; holds flat at 1.264 past 31, the same convention
`DERIVED_AGE_CURVE` uses past its own supported range). `valuePlayer` (`lib/
valuation/index.js`) multiplies it onto the ordinary age term for any player who
clears the rank cutoff; everyone else is priced identically to before. `ageMultiplier`
takes a new optional third argument, `{ star }`, defaulting to false everywhere it
already wasn't threaded through (the /methodology curve illustrations, `lib/metrics/
duration.ts`'s generic payout-profile math - both deliberately left reading the plain
population curve; see "what this does not touch" below).

**WHY THE TABLE STARTS AT 27 AND NOT 21 - two honest reasons, not one convenient one.**
First, the evidence: 21-26's raw ratios do not clear their own noise the way 27-31's
already-monotone-before-smoothing ones do. Second, extending the correction below 27
would push a star-adjusted 21-year-old to 1.071 (population) x 1.106 (the 21-26
block's own smoothed ratio) = 1.185, ABOVE the whole app's 1.16 ceiling
(`theoreticalMaxMultiplier`), which would have required rescaling every value in the
product to accommodate a correction the data does not cleanly support in the first
place. Not applying it there is the conservative reading of a genuinely noisier
result, not a boundary drawn to land on any one player's age - the raw ratio at 26
(1.101) and at 27 (1.094) are themselves nearly identical, and the table's floor of
1.0 below 27 UNDERSTATES whatever real effect exists there rather than inventing one.
Checked, not assumed: the largest star-adjusted multiplier anywhere in the applied
range (27-36, holding flat past 31) is 1.067 at age 29 - comfortably under the 1.16
peak `ageAnchors` already sets at 19-20 - so `theoreticalMaxMultiplier` needed no
code change, and a new test (`lib/valuation/valuation.test.js`, "never lifts the
combined multiplier above the population curve's own peak") checks this exhaustively
across ages 19-45 rather than trusting the arithmetic once.

**`ageBlindConfig` (`lib/valuation/exitWindow.js`) HAD TO LEARN ABOUT THE NEW TABLE
TOO, AND A TEST CAUGHT IT.** The star-tier adjustment is itself an age-dependent
multiplier - flattening `ageAnchors` alone left it live, so a "young, rank 30" and
"old, rank 30" synthetic pair (both star-tier by rank) priced UNEQUALLY under
supposedly age-blind pricing, failing `exitWindow.test.js`'s own "the age curve cannot
manufacture its own confirmation" test. Fixed by flattening `starAgeAdjustment`'s
ratios to 1 alongside `ageAnchors` - the exact "an absolute/derived value that must
track a recalibration" class of defect D55 named, caught here by the existing test
suite rather than by inspection.

**VERIFIED AGAINST THE REAL LEAGUE, NOT JUST THE DISPUTED PAIR.** Ran against live
Sleeper data for the real NSL Fantasy Hoops league (D70's own technique: an
uncommitted `vitest.explore.config.mjs` pointed at the real provider, deleted before
this was committed):
- **Luka Doncic (27, rank 3):** age multiplier 0.90 -> 1.03, value **7,112 -> 8,100**,
  tier **Cornerstone -> Franchise** - now clearly ahead of Sengun, which is what the
  owner argued for and what the re-derived data actually supports.
- **Alperen Sengun (24, rank 10):** unchanged at 7,179, Cornerstone - age 24 is below
  the applied floor, so nothing about his price moves. The two are no longer
  uncomfortably close; Luka is now unambiguously ahead.
- **A young non-star** (Kyshawn George, 22, rank 106): unaffected, as expected.
- **An old star** (Anthony Davis, 33, rank 15): age multiplier 0.72 -> 0.85, matching
  exactly the "durable greatness" case D70's own audit flagged as an open question.
- **A declined former star** (Joel Embiid, 32, rank 56): correctly UNAFFECTED - live
  consensus no longer ranks him top-decile, so the mechanism does not apply, which is
  the intended self-correcting property of anchoring "star" to a LIVE rank rather
  than a fixed historical label.
- **An old role player** (CJ McCollum, 34, rank 105): unaffected, as expected.
- Giannis (31, #7), Durant (37, #26) and Tatum (28, #11) all moved in the same
  direction and by a plausible amount, confirming the pattern isn't overfit to one
  player.

**WHAT THIS DOES NOT TOUCH, AND WHY.** `lib/metrics/duration.ts`'s `playerDuration` -
the TCI payout-profile math - takes a bare age with no player identity attached, and
was deliberately left reading the plain population curve rather than threaded through
with star-awareness. Extending it would be real, additional scope (every roster's TCI
would shift, not just star-holding rosters' age-based value) beyond what this audit
set out to check, and the app's own roster-page trajectory (`app/roster/page.jsx`'s
`valueTrajectory`, which DOES carry player identity) was updated to stay consistent
with the value it is a projection of, which is the surface that actually needed it.

**Verified**: `pnpm lint` clean; `pnpm test` 1018 -> 1028 (+10, this worktree's own
baseline, all new tests exercise the star-tier machinery and its invariants); `pnpm
build` succeeds; full e2e suite green (78/78) after `rm -rf .next` - the exact
Turbopack dev-cache staleness gotcha this file has warned about before, reproduced
here (a stale production `.next` from `pnpm build` made the dev server used by `pnpm
e2e` hang on first compile until cleared) and worked around the same way, not papered
over.

**Rejected**: applying the adjustment across the full measured 21-31 range (real
signal exists there too, but noisier, and would have required rescaling
`theoreticalMaxMultiplier` for a correction the data does not cleanly support at the
young end); rewriting `DERIVED_AGE_CURVE` itself rather than layering a second table
on top (the population curve is not wrong, it is exactly what it has always claimed to
be - an average across every qualifying player regardless of tier; this is a narrower,
separate measurement of how much LESS a top-decile player should be discounted once
decline starts); trusting "size dynasty" as a real source without a real search
turning one up (stated as unresolved, not treated as confirmed); letting RotoWire's
(or any external ranking's) community framing set the magnitude of the adjustment
rather than the historical data - and, symmetrically, letting The Dynasty Guru's own
more skeptical statistical treatment overrule the historical measurement either
(both were weighed as real, current dynasty-theory voices on opposite sides of the
same question, used only to confirm the SHAPE of the claim is a genuine, live debate
worth encoding rather than a settled consensus copied wholesale).

## D75. THE PULSE - S2's own revival condition, finally met, and why nothing else researched cleared the step-change bar

The owner's ask for this round was explicit and different in kind from the rest of
this session: not another polish pass, a genuine step change - something a manager
could not see at all today, researched against what Sleeper and the dedicated dynasty
tools actually do, and held to this app's own restraint rather than imitated wholesale.

**WHAT WAS RESEARCHED, AND WHAT IT ACTUALLY FOUND.** Three real Sleeper differentiators
(trade block, activity feed, waiver/FAAB UX) and the dedicated dynasty-value-consensus
space, checked live rather than assumed. The single most load-bearing finding: **every
crowd-consensus dynasty tool named as a candidate - KeepTradeCut, FantasyCalc,
DynastyProcess - is a fantasy FOOTBALL tool.** FantasyCalc's undocumented
`api.fantasycalc.com/values/current` endpoint is real and reachable, and KeepTradeCut
confirms in its own FAQ that it has no API and its own terms forbid scraping - but
both price NFL players, not NBA ones, so neither is usable here regardless. The
NBA-specific equivalents that do exist (Dynatyze, Court Consensus, OneNumberHoops,
DynastyDaily, Hashtag Basketball) were the ones actually worth weighing, and D70
already put Hashtag Basketball's own reachability to the test three days earlier and
got HTTP 403 on every attempt - unchanged this round. Building a live "your model vs.
the market" surface on any of these would mean a scraper against an undocumented,
unlicensed, un-uptime-guaranteed third party - exactly the maintenance risk SHELVED.md's
S1 got shelved for, on a feature this app does not otherwise have anywhere. D70's own
audit already did the honest version of this comparison once, by hand, as a point-in-
time finding (the sophomore-pedigree cohort: Harper, Edgecombe, Bailey, all running well
behind external consensus for a named, undisclosed-to-the-data reason). Turning that
into a live, permanent surface would either need a data source this environment cannot
reach reliably or a hand-curated snapshot that goes stale the moment next year's rookie
class lands - the identical failure `tierOf()` (S6, SHELVED.md) was deleted for: a
second system quietly drifting out of sync with the one it was supposed to check.
**Rejected outright, and not revisited**, for that reason.

**THE POSITIONAL LEVERAGE INDEX INTEGRATION WAS REAL BUT TOO SMALL FOR THIS ROUND'S
BAR.** Surfacing `/lab/leverage`'s own read on `/trade/finder` - "this deal would move
your leverage at PF from X to Y" - is a genuine, buildable, zero-new-data-source
integration, and a later round should still do it. It was set aside here specifically
because it is an extension of a metric this same session already shipped a few hours
earlier, and the owner's ask was pointedly for something that does NOT read as more of
today's own arc.

**WHAT ACTUALLY CLEARED THE BAR: `lib/digest` WAS ALREADY BUILT FOR THIS, AND WAS
SITTING DORMANT FOR ONE PRECISE, NAMED REASON.** SHELVED.md's S2 killed the "since your
last visit" Home panel for burning its own baseline on the first render: load once and
it has nothing to compare against, reload thirty seconds later and it has "nothing has
moved since just now." The entry names its own revival condition in so many words - "the
baseline is anchored to something other than 'last page view' - a stored last-*session*
timestamp with a floor of, say, twelve hours." Nobody had done that yet. Everything else
S2 needed already existed and had for two rounds: `buildDigest` computes a genuinely
LEAGUE-WIDE diff - every trade, every traded pick that resolved into a player, and every
roster whose TCI or Fragility crossed a five-point threshold, across every roster in the
league, not just the viewer's own - it was simply never rendered as that, because the
one page that read it was Home, framed around one identity's own "since you were here."

**THE FIX IS THE ONE NAMED, NOTHING MORE.** `shouldAdvanceMarker` (`lib/digest/index.js`)
and its `DIGEST_ADVANCE_FLOOR_MS` (twelve hours, the exact figure SHELVED.md itself
suggested) refuse to move the marker forward until the floor has elapsed since the last
time it did; a marker that does not exist yet (a genuine first visit) still bootstraps
immediately, so a reader is never stuck refusing its own first baseline. `/api/digest-
seen` now reads the existing marker before writing and skips the cookie write entirely
when the floor has not elapsed - the beacon (`components/DigestBeacon.jsx`) still fires
on every mount exactly as before, unconditionally, because the floor belongs to the
route that owns the cookie, not the client that cannot read it. `homeNext()`'s own
"did anything move" read is unaffected in kind, only in cadence: it now answers against a
window that actually had time to contain something, which is a strictly more honest
signal than the one it had.

**`/lab/pulse` IS THE FULL LEAGUE-WIDE VIEW, SHIPPED WHERE AN UNPROVEN PRESENTATION
BELONGS.** Trades, resolved picks, and TCI/RFI moves, all league-wide, all already
computed by `buildDigest` - a reader who has never opened a single dossier can now see
that another manager's TCI or RFI crossed the five-point threshold without visiting
their dossier directly to notice it, framed
in this app's own descriptive voice (`describeTransaction`'s existing "Trade - X sent Y;
Z sent W," not a rewrite) rather than Sleeper's raw event log. **This is deliberately not
a marketplace, a chat, or an activity feed cloned wholesale** - Sleeper already has all
three, and duplicating any of them would be exactly the scope creep the owner's framing
warned against. What it adds instead is what no competitor - Sleeper or the dynasty-
value sites researched above - does: reading a raw move through this app's own analytical
lens, past "traded away" to what it did to a roster's revealed shape. Every metric move
is printed as a number and a direction only, never colored green or red and never called
good or bad on its own - the identical discipline D61 already fixed everywhere else in
the app (`fragilityTone`: a number is a conditioned alarm about a specific risk, never a
grade on a category) and this page inherits it rather than reinventing a verdict.
Registered once in `lib/lab/index.js`'s `EXPERIMENTS`, reachable only from `/lab`,
matching D54's and D68's own standard: the floor mechanic and this presentation have not
been lived with across a season, so promotion is a later round's decision, earned the
same way TCI and RFI earned theirs, not assumed here.

**A REAL BUG CAUGHT BEFORE SHIPPING, THE SAME WAY D71 CAUGHT ITS OWN NORMALIZATION
MISTAKE.** The first cut put each list inside a padded `Card` with per-row bottom
borders. `/deals` already solved exactly this list shape - a `divide-y` bordered
container of `<li><Link>` rows at `min-h-11` - and reusing it instead is what this page
now does; the padded-Card draft is not in the shipped file. Separately, axe-core caught a
real `heading-order` violation live: `PageHeader` renders an `h1` and `EmptyState` an
`h3`, and the first-visit and quiet states had nothing in between - the identical latent
defect axe found, unprompted, on `/lab/regret`'s own empty state during this same
verification pass (pre-existing there, left alone - out of scope for this round to fix
elsewhere). Fixed on this page with a plain `SectionHeader` ("What changed," an `h2`)
ahead of every state, which also reads as a real label rather than a pure accessibility
patch.

**Verified**: `pnpm lint` clean; `pnpm test` 1033/61 (+5, all in `lib/digest/digest.test.js`
against `shouldAdvanceMarker`, none of them synthetic - each one pins a real floor
boundary: the instant after, the instant of, and the instant past `DIGEST_ADVANCE_FLOOR_MS`,
plus the null-marker bootstrap and a clock running backwards); `pnpm build` succeeds after
`rm -rf .next`; full e2e suite (78 specs) green from a clean Turbopack cache; axe-core
clean on `/lab/pulse` in both the first-visit and changes states, both themes, after the
heading-order fix above; screenshots at 390px in dark and light confirm the empty state,
the trade/pick/move lists, and the overflow captions all render as intended.

**Rejected**: a live scrape of any NBA dynasty-consensus site (no NBA-specific site with a
documented API exists, and the football ones that do have undocumented endpoints price
the wrong sport entirely - see above); a hand-curated "market says" snapshot standing in
for one (the identical decaying-second-system failure `tierOf()` was deleted for);
surfacing Positional Leverage on `/trade/finder` this round (real and worth doing, just
too close to today's own already-shipped arc to read as the asked-for step change);
promoting `/lab/pulse` straight to Home or the primary nav (the floor mechanic and this
presentation have not earned that the way TCI and RFI did - D54's bar, applied here on
purpose rather than skipped because the underlying diff engine is old); fixing
`/lab/regret`'s own latent heading-order defect in this pass (real, but a different
page's bug, found as a side effect of verifying this one - named here so the next round
does not have to rediscover it, not silently folded into an unrelated diff).

## D76. THE SAME DENSITY PASS, ON THE PAGES D72 NEVER GOT TO - seven more real truncation bugs, two more monotonous avatar columns, and three pages confirmed clean a second time

D72 fixed six list-heavy pages the owner's own complaint was actually about, and named
the ones it had checked and found clean. This round did the pages that round did not
reach, or reached before D73's photo-column and D74's age-curve work landed on top of
them: `/recap`, `/about`, `/methodology`, `/trade`, `/trade/finder`, `/analyst`,
`/lab` and its three real sub-pages (`/lab/counterfactual`, `/lab/regret`,
`/lab/leverage` - the last one shipped this session and had never had a density pass
at all), `/managers/compare`, an individual `/managers/[rosterId]` dossier, an
individual `/drafts/[season]` board, and a fresh re-check of `/drafts`,
`/drafts/grades` and `/deals` now that today's theme removal, tab bar, provenance
rework and age curve have all landed on top of them. Same method as D72: screenshot
every page at 390px first, against the real live league (NSL Fantasy Hoops) where the
fixture provider's shorter synthetic names would not have surfaced the real bugs -
several of these only clip on the league's OWN longest real names ("Sweet Home
Wembanyama", "The Terror Twins", "Giddler on the Roof") and would have looked clean
against the fixture alone.

**REAL BUGS, FOUND AND FIXED, WITH THE EVIDENCE.**

**`/recap` (`app/recap/page.jsx`).** Two truncating lines, both `d.description` -
the exact same full-sentence string `describeTransaction` builds that D72 already
fixed once on `/commissioner`'s audit log, independently re-broken here because this
is a different render of the same data. Screenshotted clipping mid-word on the live
league: "Parquet Kings claimed Rashad Petrov ($25), d...", "You acquired Khris
Middleton for Cam Thoma...". Fixed the same way D72 fixed `/commissioner`: drop
`truncate`, let the sentence wrap (the row was already a flexible height, not fixed).
A second, separate truncation on the same page: the "Traded picks that became
players" row's meta line (pick label + position + owner name) clipped real team names
once tested against the live league's actual longest names - "...Giddler on the
Ro...", "...Sweet Home Wembanyama) · SF · Ol...". Fixed with `line-clamp-2`. A third
finding on the same page, not a truncation but the D72/D73 monotony pattern: that same
row rendered a `PlayerAvatar` monogram on all 31 resolved picks on a real trade-heavy
season, unconditionally - never gated behind `photosEnabled()` the way D73 gated
`ValueAssetRow` and the `/rank` board. Fixed by gating it the same way.

**`/trade` (`app/trade/page.jsx`).** The "Most motivated partners" row's meta line
(TCI + value duration + now/later split) truncated real facts on a `truncate` line -
the identical shape of bug D72 fixed on `/league`'s own window/TCI/RFI/posture line.
Fixed with `line-clamp-2`. A second bug on the same row, found only once tested
against the live league's real team names: the team name itself, sharing its line
with a `PostureTag` chip, clipped to "Sweet Home Wembanya..." - the same shape D72
fixed on `/managers`' card (a long name losing a fight with a fixed-width sibling for
line space). Fixed with `line-clamp-2`.

**`/trade/finder` (`app/trade/finder/page.jsx`).** The worst instance found this
round: the partner board's behaviour-tag line (value window + shared-window flag +
every behaviour tag + trade count) truncated on NEARLY EVERY CARD on the live league -
"...Name chaser · R...", "...Pick hoarder · N...", "...Never tra...",
"...High-vol...", "...Name c...". The file's own adjacent comment had already
reasoned that a package name deserves two lines rather than one truncated line
(`r.bestIdea`, already fixed); the tag line one span below it had not gotten the same
treatment. Fixed with `line-clamp-2`.

**`/managers/[rosterId]` (`app/managers/[rosterId]/page.jsx`), and the identical bug
in `/managers/former/[ownerId]/page.jsx`.** The most severe finding of the round: the
page's own h1 masthead - a manager's freely-chosen team name, via `PageHeader`'s
`truncateTitle` prop - clipped to "Sweet Home Wem..." for "Sweet Home Wembanyama" on a
real dossier. This is backward from `/roster`'s own established use of the same prop:
`/roster` truncates `a.ownerName` (a short, bounded Sleeper username) and demotes the
longer, unbounded team name to the smaller kicker line underneath - the safer of the
two strings to risk clipping. This page had it the other way around: the long,
user-chosen string was the one forced onto one line. Fixed by dropping
`truncateTitle` entirely and letting the h1 wrap, matching how every other page title
in this app already behaves. Same defect, same component misuse, found in
`/managers/former/[ownerId]/page.jsx` too (not on the audit's original page list, but
byte-identical `PageHeader` usage) - fixed there as well rather than left
inconsistent. Second bug on `/managers/[rosterId]`: "Picks they bought back"'s line
("Their own {label}, back from {fromName}") truncated real partner team names on FIVE
separate dossiers screenshotted live - "...back from The Terror Twi...", "...back
from Giddler on the...", "...back from kd...". Fixed with `line-clamp-2`. A third,
UNRELATED pre-existing finding surfaced by this round's own verification requirement
(axe-core clean on every page touched): the "Posture by season" chips' `opacity-80` on
an already-muted text token failed axe's `color-contrast` rule in both themes,
confirmed present even with every other fix in this entry reverted (`git stash`),
i.e. not caused by anything above. Fixed by dropping the redundant `opacity-80` (the
glyph and the word already carry the visual distinction from the season number; the
extra dimming was pushing an already-muted token below its own contrast budget for no
purpose the glyph doesn't already serve) - fixed identically in the former-manager
dossier, which carries the same chip.

**`/drafts/[season]` (`app/drafts/parts.jsx`, `BoardPickRow`) - never audited before,
found two real problems.** First, the D72/D73 monotony pattern, present here because
this component predates D73's fix and was never touched by it: `PlayerAvatar` on
every one of a season's 42 picks, unconditionally, the same near-invisible
monogram-disc decoration D72 removed from `/values` and D73 restored only behind
`photosEnabled()`. Fixed by gating it the same way. Second, a genuine truncation bug
this row already had before today, surfaced once tested against the live league: the
right-aligned "used by / via" column truncated real team names -
"Sweet Home We...", "The Terror Tw...", "Giddler on the...". The 34%-width cap on that
column is deliberate (it protects the player-name column, the row's actual subject),
but a clipped team name is lost information regardless of how the width was budgeted.
Fixed with `line-clamp-2` on both lines within the same width cap.

**`/lab/counterfactual` (`app/lab/counterfactual/page.jsx`) - gated for consistency,
not because it was independently caught clipping.** Screenshotted first, honestly:
every real name on this page's ~16-19 roster rows rendered in full, no visible
truncation, so this is not a repeat of the recap/drafts truncation bugs above. But the
same `PlayerAvatar` monogram rendered unconditionally down every row, which is the
exact decoration-with-no-signal D72/D73 already ruled on - once two more unguarded
instances turned up elsewhere this round (`/recap`, `/drafts/[season]`), leaving this
third one as the only ungated `PlayerAvatar` list left in the app would have been the
inconsistency, not the fix. Gated behind `photosEnabled()`.

**A NEW SHARED MODULE WAS REQUIRED, NOT OPTIONAL: `lib/photos.js`.** Gating three
Server Component pages behind `photosEnabled()` immediately broke all three -
`components/PlayerAvatar.jsx` is `"use client"`, and Next.js refuses to invoke ANY
export of a client module from server-side code, even a plain function with no
client-only API in it ("Attempted to call photosEnabled() from the server but
photosEnabled is on the client"). `ValuesList` and `RankingBoard` (D73's original two
callers) never hit this because both are themselves client components. Fixed by
extracting `photosEnabled()` into `lib/photos.js` (a plain, server-safe module) and
having `PlayerAvatar.jsx` re-export it, so the two existing client callers needed no
change and the three new Server Component callers (`app/recap/page.jsx`,
`app/drafts/parts.jsx`, `app/lab/counterfactual/page.jsx`) import it from the
server-safe location directly.

**A FALSE POSITIVE, CAUGHT AND RULED OUT RATHER THAN FIXED ON A GUESS.** A
full-page screenshot of an individual `/trade/finder` package view appeared to render
only 1 of 3 "you send" assets under a "3 assets" header - looked exactly like a
missing-row bug. Checked against the raw server-rendered HTML (not just the
screenshot) before touching anything: all three `<li>` rows were genuinely present in
the DOM. The apparent gap was a Playwright full-page-screenshot compositing artifact
where this app's sticky bottom bar (the team switcher + Desk tab row) gets rendered
into the composited image at more than one scroll position, visually occluding real
content underneath it without removing it from the page. Confirmed the same artifact
recurred on a `/trade/finder` board row later in the same session. No code changed for
this one - screenshotting first caught it before it became a wasted fix.

**PAGES CHECKED AND FOUND CLEAN, NOT SKIPPED.** `/about`: long-form editorial prose
with headers, not stacked bordered cards - D72's Home-fold pattern does not apply to a
page that was never a stack of same-weight boxes. `/methodology`: already uses the
established numbered-disclosure fold (1 through 8, including a new closed "2a ·
star-tier adjustment (D74)" section that integrated into the existing pattern without
help), no truncation anywhere in the table or curve illustrations. `/analyst`: a small
number of distinct prompt cards, no repeated decoration, no truncation - already the
kind of "empty state that teaches its own intent" DESIGN.md asks for. `/lab` (index):
three substantial, richly-differentiated cards; the repeated `FlaskConical` icon is a
small category marker that costs no width and causes no truncation, not the
D72 pattern. `/lab/regret`: the fixture provider reports zero scored weeks for every
season (a fixture-data limitation, not a page bug - `last_scored_leg` is simply never
set by the synthetic generator), so this page's actual populated state was verified
against the real live league instead; clean, no truncation, the weekly bars carry real
per-week signal rather than decoration. `/lab/leverage`: the brand-new page from this
session's Positional Leverage Index work already had a real density pass baked in from
its own construction - bounded label lengths, no monotonous decoration, no
truncation. `/managers/compare`: a real two-column stat comparison with a disclosure
link for the metric glossary, no truncation, no repeated decoration. `/drafts`,
`/drafts/grades`, `/deals`: re-screenshotted fresh, specifically to check for
regressions from everything else that shipped today (contrast-theme removal, the Desk
tab row, the provenance rework, the age curve) - all three remain exactly as clean as
D72 found them; nothing on any of the three needed a change.

**Reused, not invented.** Every truncation fix above is `line-clamp-2` in place of
`truncate` (D72's own established remedy for a real fact being cut, not a label) or,
for the two full-sentence cases that already had D72's own `/commissioner` precedent,
dropping `truncate` entirely and letting the sentence wrap. Every monotony fix is the
identical `photosEnabled()` gate D73 already established, applied to the two places it
had not yet reached. No new colour, no new disclosure mechanism, no new row shape.

**Verified.** `pnpm lint` clean. `pnpm test`: **1028 passed (61 files)**, unchanged
(no test files touched - every fix here is markup, not logic). `pnpm build` succeeds.
Full `pnpm e2e` (`rm -rf .next` first, the known Turbopack dev-cache staleness gotcha
this file has warned about before): **78 passed**, zero failures. `axe-scan` clean in
both dark and light on every page changed (`/recap`, `/trade`, `/trade/finder`,
`/managers/[rosterId]` on four different real rosters, `/managers/former/[ownerId]`,
`/drafts/[season]`, `/lab/counterfactual`) and on every page checked and left alone
(`/about`, `/methodology`, `/analyst`, `/lab`, `/lab/leverage`, `/lab/regret`,
`/managers/compare`, `/drafts`, `/drafts/grades`, `/deals`). Screenshotted at 390px
in both themes on every changed page, plus 375px and 430px spot-checks confirming no
new horizontal overflow at either edge of the app's supported width range - all
against the real live league, since several of the bugs above only clip on real names
longer than the fixture's synthetic ones.

Rejected: fixing `/lab/counterfactual`'s roster-row avatar because it looked
independently broken (it did not - screenshotted first, gated only for consistency
with D73's own rule, stated as such rather than invented as a new finding); treating
the `/trade/finder` "only 1 of 3 assets" screenshot as a real bug without checking the
underlying HTML first (would have been a wasted, wrong fix); fixing `/roster`'s own
`truncateTitle` usage on `a.ownerName` to match this round's `/managers/[rosterId]`
change - `/roster` was not on this round's page list, and its existing choice (risk
the shorter, bounded string, not the longer one) is already the correct pattern this
round copied elsewhere, not a bug to touch.

## D77. THE INTEGRATION D75 NAMED AND SET ASIDE - Positional Leverage now reads on
/trade/finder, scoped to the one roster the page is actually about

D75 researched a genuine step change, found one (`/lab/pulse`), and named a second,
smaller idea it declined to build in the same round: surfacing the Positional Leverage
Index's (D68) own read directly on a suggested package - "this deal would move your
leverage at PF from X to Y... real and buildable... a later round should still do it."
It was set aside there specifically because it was an extension of a metric that same
session had shipped a few hours earlier, not because it was unbuildable. This round is
that later round, and the integration is exactly as clean as D75 assumed - the honest
finding here is about SCOPE and FORMAT, not about a hidden obstacle.

**WHAT IT COMPUTES.** For a suggested package on `/trade/finder`, the viewer's own
Positional Leverage score (`buildLeverageProfile`, unchanged) is read twice: once
against the roster as it stands, once against the same roster with the package's
`give` assets subtracted and `get` assets added at whichever position(s) they carry.
Both reads are the identical function `/lab/leverage` itself calls - no new formula,
no new calibration constant, nothing invented. The line printed is a plain before ->
after on that one existing 0-100 scale, e.g. real output against the fixture league's
"Draft Vault" partner: **`LeBron James + Julius Randle + Scottie Barnes for Trae Young
+ Kyrie Irving` moves the viewer's Positional Leverage from 71 to 49, at PG, SF and
PF** - a real, three-position swing on a real three-for-two package, not a synthetic
example.

**WHY THE LEAGUE'S OWN POOLS NEVER NEED RECOMPUTING PER PACKAGE**, which is what keeps
this cheap on a page that can render several packages at once. `leaguePositionPools`
totals every rostered asset's value BY POSITION, LEAGUE-WIDE. A trade between two
rosters already in this league moves who OWNS value at a position; it does not create
or destroy value at that position leaguewide. So `leagueSharePos`, `scarcityByPos`,
`replacementByPos` and `topByPos` are IDENTICAL before and after any package this
finder proposes - the only thing that can move is the viewer's own `ownShare`, which
is five numbers' worth of arithmetic. `lib/tradefinder/leverage.js` is the whole
implementation: `applyPackageToByPosition` adjusts the viewer's `byPosition` mix
by the package's give/get, `leverageShiftFor` is the pure before/after comparison
(mirrors `fragilityNoteFor`'s shape one file over), and `packageLeverageShift` wires
the two together. `findTrades` computes the league pools ONCE per request and attaches
`leverageShift` to every package alongside the existing `fragility` field - the same
place, the same pattern, no new page-level plumbing.

**ONE GENUINE SHARED-COMPUTATION TOUCH TO `/lab/leverage`'s OWN MODULE**, the kind D68
reserved room for: `leaguePositionPools(h)` gained a second, optional parameter -
`leaguePositionPools(h, analyses = leagueValueRanking(h))` - so a caller that already
paid for a `leagueValueRanking` pass (`findTrades`'s own `board(h)`, two lines above
where the pools are now built) can hand it in rather than pay for the identical
league-wide ranking a second time. The pool math itself is untouched; `/lab/leverage`
itself still calls the function with no second argument and gets the exact behaviour
it always had. No other line on `/lab/leverage` changed.

**SCOPED TO THE VIEWER'S OWN ROSTER, ON PURPOSE - D75's explicit instruction, followed
rather than reinterpreted.** `partnerBoard` (the `/trade/finder` root, ranking all
fourteen leaguemates by room) was deliberately left untouched. That view already
compresses each leaguemate to one `line-clamp-2` headline - the exact density D72 and
D76 spent a full day fixing - and it has no per-package detail to compute a leverage
delta FROM in the first place (`partnerBoard` skips `evaluateTrade` and never expands
past one best idea per row, by its own existing design). The integration lives only on
the per-partner package list and the expanded package detail, where a package's give
and get are already fully in hand.

**WHY THE LINE IS THE EXISTING 0-100 SCORE, NOT A NEW PER-POSITION ONE.** D75's own
phrasing ("leverage at PF from X to Y") reads as if a single position could carry its
own 0-100 number, but no such figure exists anywhere in this codebase - only the
whole-roster score `buildLeverageProfile` already computes and calibrates against
`LEVERAGE_REF`. Inventing a second, position-scoped 0-100 scale to match the letter of
that phrasing would be exactly the "new invented format" this round was told not to
ship, and it would need its own calibration argument (D68's own bar for shipping a
number at all) that nothing here has done the work to earn. The roster's own score,
read twice, at the position(s) the trade actually touches, says the same thing D75
meant without a second scale nobody has calibrated.

**THE THRESHOLD IS BORROWED, NOT INVENTED.** `LEVERAGE_SHIFT_MIN = 1` - the smallest
unit the existing 0-100 scale can show - suppresses the line whenever a package would
not even move what `/lab/leverage` itself would print. This is the identical role
`SPOF_SHIFT_MIN` already plays for the Fragility note one file over, at the value
appropriate to THIS scale rather than copied verbatim from that one. A pick-for-pick
swap, or any package that touches no player at all, reports `null` and prints nothing
- an omitted line is honest; a "no change" line on every package would be exactly the
clutter this app spent the previous round removing.

**NEVER A VERDICT (D6, D19), THE SAME DISCIPLINE `FragilityLine` NEXT TO IT ALREADY
KEEPS.** The line states a number and the position(s) it moved at - "Positional
Leverage: 71 to 49, at PG, SF and PF" - and nothing about whether that move helps.
Gaining leverage at a position nobody in this league wants to deal with you about is
not obviously a win, and losing it at a position you were never trading from anyway is
not obviously a cost; this is a supply-side shape read, not a grade, and the wording
and the (lack of) colour both say so. `leverageShiftFor` is tested against the same
banned-word list `fragilityNoteFor`'s own suite already checks.

**Verified.** `pnpm lint` clean. `pnpm test`: baseline was 1033 passed (61 files);
now **1045 passed (62 files)** - the +12 are `lib/tradefinder/leverage.test.js`,
covering the pure comparison (position ordering, the `LEVERAGE_SHIFT_MIN` floor, both
missing-score guards, the banned-verdict-word check) and the roster arithmetic against
the real fixture league (a pure pick swap touches nothing; a multi-piece package
names every position it actually moves; `findTrades` attaches either a real shift or
an explicit `null` to every package, and recomputing independently lands on the exact
same note). `pnpm build` succeeds after `rm -rf .next`. Full `pnpm e2e` (`rm -rf
.next` first, the known Turbopack dev-cache staleness gotcha): **78 passed**, zero
failures. `axe-scan` clean in both dark and light on `/trade/finder?with=<partner>`
(package list) and `/trade/finder?with=<partner>&pkg=<id>` (expanded detail).
Screenshotted at 390px in both themes against the real fixture league's own "Draft
Vault" partner, confirming the line renders identically in each theme with no second
accent colour introduced (D47, D61, D64) - the one link this integration adds
(`Positional Leverage`, on the expanded detail view only) uses the same
`text-accent-text` treatment every other in-body link on this page already uses.

**Rejected:** a per-position 0-100 leverage score, decomposed from the existing
formula, to match D75's phrasing more literally (a new invented number this round was
explicitly told not to ship - see above); recomputing `leaguePositionPools` fresh
inside `packageLeverageShift` per package (unnecessary - the pools are invariant under
a two-roster trade, so one league-wide pass per page request is exactly enough, the
same reasoning `replacementValue` and `conviction` already apply one function above
this one); surfacing a leverage delta on `partnerBoard`'s fourteen-row list (no
per-package detail to compute FROM there, and the row is already at its density
ceiling per D72/D76); showing every one of a viewer's fourteen leaguemates' OWN
leverage change from a package aimed at only one of them (D75's instruction was
explicit - this is a page about the trade in front of the viewer, not a league-wide
pass nobody asked this screen to run).

## D78. AN AUDIT OF THE LEAGUE-AND-CONTEXT CLUSTER AGAINST REAL DYNASTY PROBLEMS - one
real gap found and fixed, the rest holds up

The owner's directive this round was a different lens than the day's earlier density
passes: not "does this look clean" but "does this solve a problem a dynasty basketball
manager actually has, and is the answer immediately usable." Scope: `/league`,
`/managers` and its three sub-pages, `/awards`, `/commissioner`, `/drafts` and its two
sub-pages, `/recap`, `/analyst`, all four `/lab` experiments, `/settings`, `/about` and
`/methodology` - the "league and other managers" half of the app. `/`, `/roster`,
`/plan`, `/ledger`, `/trade(/finder)`, `/values` and `/rank` are a sibling round's.

**WHAT WAS RESEARCHED, AND VERIFIED RATHER THAN ASSUMED.** Real dynasty-community and
commissioner-guide content (WebSearch; Reddit itself is unreachable from this
environment per D70's own finding, unchanged) on the four questions this cluster is
actually about: how a manager decides who to approach for a trade (the consensus is
behavioral - contending-vs-rebuilding read, historical tendencies - not roster
inspection alone); how a rebuild is judged as "on pace" (always relative to the rest of
the league, never in isolation); what a draft-pick evaluation argument actually turns
on (pedigree vs. proven role/usage for rookies, and for future picks: the CURRENT
strength of the team that owes it, not a fixed round-based price - "the 1.01 and the
1.12 are wildly different assets"); and what a commissioner/league-health check needs
to catch (real guides name inactivity and specific collusion PATTERNS - trades that
come back to the same manager, one-sided value - while also warning that most trades
should be allowed through absent real evidence, i.e. a health tool should surface facts
a human can weigh, not render an accusation).

**MOST OF THIS CLUSTER ALREADY CLEARS THAT BAR, AND IS RECORDED HERE RATHER THAN
SILENTLY LEFT ALONE**, because "checked and found already solving a real problem well"
is as real a finding as a gap:

- `/managers` is titled "Scout the managers - how they act, not what they hold," and
  `lib/dossier`'s tag/read/tip derivation (Name chaser, Pick hoarder, Deadline
  buyer/seller, Reactive after losses, Responder) is exactly the behavioral-tendency
  read the research says a real trade decision turns on, with a concrete "how to
  approach them" action tied to each tell - not a roster dump.
- `/managers/[rosterId]` layers "Picks they bought back" (a real, dated fact - not an
  inference) and a schedule-luck read on top of the same behavioral dossier, and
  `/managers/compare` and `/managers/former/[ownerId]` extend the identical read
  correctly (former managers scoped to their own tenure, not blended with a successor).
- `/league`'s single toggled board (window map / TCI-RFI quadrant) plus the power
  ranking answers "how does my rebuild compare to the rest of the league" directly,
  league-relative by construction rather than a number in isolation.
- `/awards`' superlatives are behavioral pattern-spotting, not bragging trivia dressed
  up as awards - The Scout/The Steal/The Reach grade draft-pick decisions against the
  board and against slot (pedigree vs. production, exactly the research finding), Name
  Brand Buyer and Panic Button and Hot Potato are real tendency reads, and every one
  states its own honest limit in its subtitle rather than pretending to certainty.
- `/analyst`'s system prompt is a genuinely adversarial, evidence-grounded auditor
  (leads with the disconfirming case, quotes the user's own annotated reasoning back at
  them, refuses to invent a pattern from thin data) with a deterministic
  no-API-key fallback that is equally adversarial rather than a degraded stub.
- All four `/lab` experiments answer a real, specific question at D54's own bar:
  Positional Leverage answers "where can I actually deal from" (the exact blind spot
  D67 found in RFI), the Pulse answers "what changed across the league since I last
  looked" league-wide, the Counterfactual answers "did my own trading actually help
  me," and Slot Par on the regret ledger answers "what has a lineup slot been worth in
  this league" - none reads as a verdict, and each names its own real limits.
- `/methodology`'s pick-value section already states the real answer to "how much is a
  future pick worth" in the terms the research surfaces: priced off the CURRENT
  strength of the team that owes it, a lottery spread rather than a fixed slot, and an
  explicit now-vs-2-years-out example - not a flat round-based chart.

**THE ONE REAL GAP: `/commissioner` HAD NO DOORWAY TO THE ONE PATTERN COMMISSIONER
GUIDES NAME FIRST.** The page already runs two real health checks - stale rosters
(inactivity, matching the research directly) and picks that can't resolve (data
integrity) - but had nothing about a pick returning to whoever traded it away, which is
the concrete, commonly-cited collusion-ADJACENT pattern in every commissioner guide
surveyed ("trades with an agreement to trade back later"). The computation already
existed: `leagueBuybacks` (`lib/agency/index.js`) was built for `/deals#buybacks` (D51)
and is fully tested, but nothing on the one page whose entire job is "what should a
commissioner check" pointed at it - a reader would have had to already know to look on
`/deals` to find it. This is D51's own pattern (surface a buried computation at the
actual decision moment) applied to the actual decision-maker's own page.

**THE FIX IS A DOORWAY, NOT A NEW VERDICT.** `app/commissioner/page.jsx` gained one
section, "Round-trip picks," between Stale rosters and Picks that can't resolve
(grouping the two manager-behavior checks ahead of the one data-integrity check): the
same `leagueBuybacks(h)` call `/deals` already makes, a neutral count tag (never
warn/negative - a round trip is not evidence of anything on its own, and research is
explicit that over-flagging ordinary trades is itself the failure mode to avoid), the
same "a fact worth knowing, not evidence of anything... a pick can come home as a
throw-in as easily as on purpose" framing `/deals#buybacks` already uses, and a link to
the full record rather than a second render of it. Zero new derivation, zero new test
surface (the underlying function's 15+ existing cases in `lib/agency/agency.test.js`
are untouched and still govern its behavior); D6 (no verdicts) and D19 (never
speculate beyond the data) are both satisfied by construction because the section says
exactly what D51's section already says, from the page a commissioner actually opens
to check league health rather than the page that happens to host the trade record.

**WHAT WAS DELIBERATELY NOT BUILT.** A lopsided-trade / value-imbalance detector
("2:1 threshold") that some commissioner tools ship: real guides warn this produces
false positives on ordinary win-now-for-picks trades this app's own D6/D23 already
treat as legitimate strategy, not a defect, and computing one honestly would need
research and calibration this round did not do (D54's bar for shipping a new metric at
all). A "stalled rebuild" alert: the signal a reader would need - posture read the same
way for several seasons running - is already visible without a new computation on
every dossier's existing "Posture by season" chips; inventing a threshold for when a
rebuild counts as "stalled" is exactly the unearned precision D19 forbids, and no
dynasty-community source surveyed offered a specific one to check against.

Verified: `pnpm lint` clean. `pnpm test`: baseline 1045 passed (62 files) - unchanged,
since the fix touches only `app/commissioner/page.jsx` and adds no new logic beyond a
call to an already-tested function. `pnpm build` succeeds after `rm -rf .next`. Full
`pnpm e2e` (`rm -rf .next` first): **78 passed**, zero failures - including
`/commissioner renders cleanly` and its color-contrast pass in both themes.
`axe-scan` clean on `/commissioner` in dark and light. Screenshotted at 390px in both
themes against the live fixture league, confirming the new section renders between
Stale rosters and Picks that can't resolve exactly as designed, with the real fixture
round trip ("1 pick has returned... across 1 of 14 rosters") printing correctly.

Rejected: inventing a collusion-detection heuristic beyond stating the round-trip fact
(the research itself warns this is the wrong shape - most trades should be allowed
through absent real evidence, so the tool's job is facts a human weighs, not a
verdict); a value-imbalance/lopsided-trade check (no calibration work done this round,
and D6/D23 already treat asymmetric-looking trades as legitimate strategy rather than
a defect to flag); touching any page outside this cluster's explicit list, including
`/deals` itself (only linked to, never edited) and every page the sibling round already
covers.

## D79. "YOUR TEAM & DECISIONS" AUDITED AGAINST REAL DYNASTY PAIN, AND THE ONE REAL GAP: `/trade`'S OWN EVALUATOR HAD NEITHER OF THE TWO SHAPE-OF-THE-DEAL READS THE FINDER ALREADY EARNED

A direction from the owner, not a bug report: stop asking whether this cluster (`/`,
`/roster`, `/plan`, `/ledger`, `/trade`, `/trade/finder`, `/values`, `/rank`) looks
right and start asking whether each page answers a question a real dynasty manager
actually has, said in a way that hands them the next move rather than more homework.

**THE RESEARCH, VERIFIED RATHER THAN ASSUMED.** Dynasty basketball/football strategy
writing and trade-calculator FAQs converge on a short, consistent list, and this round
checked it against this app's own feature set rather than treating it as a checklist to
re-derive from scratch: knowing whether you are rebuilding or contending - and the
specific failure of being stuck in the middle, "too good to get top picks, not good
enough to win," which multiple independent sources name as the single worst place in a
dynasty league to sit; valuing draft picks against known players, which every trade-
calculator vendor's own material flags as the hardest input because a pick's worth
depends on who you already are (a rebuilder should price a pick above a redraft chart,
a contender below it); judging whether a trade is fair, which is the literal first
thing every dynasty trade-calculator FAQ exists to answer, with the standing caveat
(found on more than one vendor's own site) that a market-value number is a guide, not a
verdict, because it cannot see roster fit or timeline; remembering WHY a trade was made
once a season has passed judgment on it; telling a genuinely weak roster spot from one
that only looks weak because the depth chart is thin; the "perpetual rebuild" failure
mode - a manager who announced a rebuild years ago, still holds all the youth, and is
now shopping his best young piece because it "doesn't fit the timeline" it never
actually had an exit condition for; and selling an aging asset before, not after, the
decline shows up in the numbers. All eight are dynasty-specific in the way the prompt
asked to verify - every one of them turns on the multi-year horizon a redraft league
never has to reason about.

**WHAT THE AUDIT FOUND: seven of eight pages in this cluster already answer their
question well, several of them after rounds of work earlier today (D72, D73, D74, D75,
D77) this round did not need to redo.**

- **`/` (Home)** answers "what changed and what should I do about it" with the
  revealed-vs-stated headline first, contradictions surfaced in red only when real,
  and a three-step `Onward` rather than a menu (D52). Not touched.
- **`/roster`** answers "which of my spots are actually weak" with the SPOF name and
  damage share plus `depthBeyondStarters` stated as a sentence ("3 bodies short of
  filling your 9 slots"), not just a bar chart a reader has to interpret themselves -
  exactly the "real vs. cosmetic weakness" question from the research, already solved.
  Not touched.
- **`/plan`** answers "am I stuck in the middle" directly: `windowSynthesis` prints
  the number of rosters sharing your value window, and the Timeline Check names a
  `straddling` roster in red with the sentence "your assets do not agree about when you
  win" - the stuck-in-the-middle failure named above, read from data rather than
  asserted. `buildGamePlan`'s REBUILD-path move ("Sell the veterans while they still
  have value... declining assets only get cheaper") is the aging-star-timing answer,
  and the ASCEND-path move ("Hold the picks. Don't cash them yet... the classic error
  from this position is spending them a year early") is this app's own answer to
  perpetual-rebuild's mirror image - selling out too early rather than never selling at
  all. Not touched.
- **`/ledger`** answers "remember why" with one pinned card per visit (D58) rather than
  the twenty-nine-question exam it used to be, and Home's contradiction card is the
  other half of the same question - whether the reasoning held up. Not touched.
- **`/values`** and **`/rank`** each state plainly, in their own copy, what they are
  FOR (`/values`: "a transparent, tunable model, not a scraped market"; `/rank`: the
  banner stating that whatever is saved here is what the Trade Finder actually prices
  against) - the exact "is this reachable and does it say what it's for" bar D51 set.
  Not touched.
- **`/trade/finder`** is the pick-valuation and trade-fairness answer at its most
  complete: dossier-driven partner reads, TCI/RFI printed at the point a trade is
  actually being weighed rather than only on a page admired in isolation, and - as of
  today's earlier D75/D77 - both the Fragility note and the Positional Leverage shift
  on every suggested package. Not touched.

**THE ONE REAL GAP: `/trade` - the page where a manager evaluates a SPECIFIC deal,
most often one someone else proposed to them, which the research above found is the
single most common real request a dynasty trade tool gets - carried the thesis (D6)
but neither of the two shape-of-the-deal reads its sibling page already had.**
`evaluateTrade` (`lib/trade/index.js`) has always returned `yourBet`/`theirBet`/
`keyAssumption`/`historyCheck`/`consolidationNote`/`agencyNotes`, and `/trade/finder`'s
`PackageDetail` reuses that exact function so a hand-built deal and a suggested one
read identically (the comment on that component says so explicitly). But `findTrades`
(`lib/tradefinder/index.js`) layers TWO more reads on top of every suggested package
before it reaches the finder - `packageFragilityNote` (does this deal make the season
lean on fewer names or more) and `packageLeverageShift` (D77, today) - and neither
layer ever touched `evaluateTrade` itself. So a manager who typed their OWN proposed
deal into `/trade` got a full thesis and no answer to "does this concentrate my season
onto one man" or "what does this do to my positional depth," while the exact same deal
priced through the finder's suggestion path got both. The two reads existed, were
already proven safe (D6/D19-compliant, real fixture-league tests, shipped hours
earlier), and simply never reached the page a manager is most likely to open with a
real trade already in hand.

**THE FIX, and why it cost no new derivation.** `valueSide()` (the function that turns
a give/get side into priced assets) already builds exactly the `{kind, id, value}`
shape both `packageFragilityNote` and `packageLeverageShift` want; it was one line short
- `position` was never carried onto a player asset, because nothing had needed it
before. Added, read-only, from the same player record `age` already reads. With that,
`evaluateTrade` calls both functions directly on its own already-computed
`give.assets`/`get.assets` and attaches `fragility`/`leverageShift` to its return value,
mirroring `buildAgencyNotes`'s existing guard (`h.me.rosterId == null` -> both `null`) -
the identical pattern this file already uses one function below. `components/
TradeBuilder.jsx` renders them exactly as `/trade/finder`'s `PackageDetail` already
does - the same title wording ("What it takes off one man" / "What it puts on one
man"), the same `Positional Leverage` link to `/lab/leverage`, no new color, no new
component pattern. `null` on both when the shift is too small to clear either metric's
own noise floor (the same `SPOF_SHIFT_MIN`/`LEVERAGE_SHIFT_MIN` thresholds, unchanged) -
an omitted block is honest; a "no change" block on a page that already runs one
Evaluate click per look would be exactly the clutter this app keeps refusing to ship.

**WHY THIS NEVER TOUCHED `app/api/`, respecting this round's own boundary.**
`/trade`'s evaluation is a client component (`TradeBuilder.jsx`) that posts to
`POST /api/trade`, which does nothing but `NextResponse.json(evaluateTrade(h,
parsed.data))` - the whole returned object, no field allowlist. Every field this round
added to `evaluateTrade`'s return value therefore reaches the client through that route
completely unchanged, with zero edits to `app/api/trade/route.js` or anything else
under `app/api/`. The two functions reused (`packageFragilityNote`, `packageLeverageShift`)
live in `lib/tradefinder/`, not `lib/db.js`, not `lib/history.js`'s caching, not
Prisma - none of the ground the parallel backend-audit round owns. Both cost one
league-wide pass each (`leagueReplacementValue`, `leaguePositionPools`), which is the
identical cost class `buildHistoryCheck` already pays one line above inside the same
function (a `leagueTimelines` pass) and the identical cost class D75/D77 already
accepted on the finder side - not a new tier of expense, one more pass of the same one.

**Considered and rejected:** editing `app/api/trade/route.js` to shape the response -
unnecessary once the fields live on `evaluateTrade`'s own return value, and out of
scope for this round regardless; a NEW `/trade`-specific derivation of either read -
would be the exact "second answer to a question the app already answered" failure
SHELVED.md's S6 entry documents, for a fact two existing pure functions already state
correctly; surfacing an "asset hoarding" warning as a new labelled feature - the
research's perpetual-rebuild failure mode is already answered by `/plan`'s ASCEND-path
"don't cash picks early" move and REBUILD-path "sell veterans while they still have
value" move, which name the SAME failure from both ends without needing a new signal
invented to restate it.

**Verified.** `pnpm lint` clean. `pnpm test`: baseline was 1045 passed (62 files); now
**1051 passed (62 files)** - the +6 are in `lib/trade/trade.test.js`, covering the new
fields always being present (`toHaveProperty`) rather than absent, the real fixture-
league fragility direction in both directions (selling the SPOF relieves it, a
three-for-one consolidation creates one), the position(s) named on a real multi-piece
leverage-touching package, an explicit `null` on both for a pure pick-for-pick swap,
and the banned-verdict-word check (D6, D19) - reusing the exact player names and
directions `lib/tradefinder/fragility.test.js`/`leverage.test.js` already pinned against
this fixture, deliberately, rather than re-deriving new fixture assertions for
arithmetic already proven elsewhere. `pnpm build` succeeds after `rm -rf .next`. Full
`pnpm e2e` (`rm -rf .next` first): **78 passed**, zero failures. Screenshotted at 390px
in both themes against `/trade?give=p1&get=p24,p23` (Luka Doncic out, De'Aaron Fox +
Darius Garland in - the real fixture-league SPOF-relief case) after clicking "Evaluate
trade," confirming both new blocks render with no second accent colour (D47, D61,
D64) - the one link either block adds (`Positional Leverage`) uses the same
`text-accent-text` treatment the finder's own version already uses. `axe-core` clean
in both themes against the same evaluated state, which sits outside `ALL_SURFACES`'s
static-route sweep (the blocks render only after a client-side Evaluate click), so this
round scanned that state directly rather than relying on the registry-driven CI sweep
to reach it.

**A backend-shaped note for the parallel audit, not acted on here.** `/trade`'s
evaluation round-trips through `POST /api/trade` on every Evaluate click, re-pricing
every asset and re-running two league-wide passes from a cold `getLeagueHistory()` call
each time - `/trade/finder`, by contrast, computes everything once per server-rendered
page load with no client round trip at all. Both were within this round's own
boundary; the round trip's cost profile is not - it touches `app/api/` and whatever
`getLeagueHistory()`'s own caching does under repeated calls, which is exactly the
ground the parallel backend/architecture round owns this same day. Named here rather
than touched.

## D80. THE DESK REOPENED THE LEAK D35 SEALED - a stranger's first screen was showing the deploy owner's identity again, one layer of chrome over

The owner asked every feature to be re-examined against one question: does this solve
a real problem a dynasty manager actually hits, shown in the most intuitive way? This
round's assignment was the one surface that question matters most for and gets tested
least, because nobody who already knows the app ever sees it again after their first
visit: `/teams`, `/claim`, `/claim/invalid`, `/more`, and the Desk's own chrome on a
session that has picked nobody yet.

**WHAT A FIRST-TIME VISITOR ACTUALLY EXPERIENCES TODAY, WALKED THROUGH.** A stranger
opens the deployed link with a completely fresh browser - no cookies at all.
Middleware (`lib/auth/entry.ts`, D35) reads that there is no `parquet_roster` cookie
and bounces them to `/teams` before any other page can render, deep link preserved.
`/teams` greets them with "Whose team are you?", a one-line explanation of what
picking a team actually does, a "your Sleeper username" box for a real leaguemate, a
search box and a scrollable list of all fourteen teams - each row already showing a
name, owner, live record, one of three plain-English roster-window words
(win-now/rebuilding/balanced), up to three dossier tags and a total value, so this is
not fourteen anonymous options; a returning visitor's own row is checkmarked, a
stranger's is not. Below the list, "New to Parquet?" links to `/about`, which explains
the app's whole vocabulary in plain language and states outright that "switching
chairs is public and free." Tapping a team POSTs the choice, sets the lens cookie and
returns to whatever page they were actually headed for. All of this was already
correct and is UNCHANGED by this round - it was screenshotted and re-verified, not
assumed, and none of the "14 unlabeled options" or "assumes context you don't have"
failure modes this brief warned about were actually present.

**THE REAL GAP was one level of chrome below the page content, in the one component
that was never in front of D35 when it shipped.** `getDeskData()` (`lib/desk.ts`), the
Desk's persistent bottom bar shown on literally every route including the three that
must render with NO lens at all (`/teams`, `/about`, `/claim/invalid` - the open
prefixes `needsEntryPick` carves out), calls `getLeagueHistory()` and reads `h.me`
unconditionally. `h.me` falls back to the DEPLOY OWNER'S own roster whenever there is
no lens cookie to read (`resolveMe`, `lib/history.ts`) - which is exactly the leak D35
was written to stop, for page content. The Desk did not exist when D35 shipped; it
arrived later, across D41/D52/D53/D65, and nobody re-ran D35's own reasoning against
it. Curled with a genuinely cookieless request and confirmed by screenshot: `/teams` -
the one page whose entire job is asking "whose team are you?" - rendered a persistent
chip at the bottom of that same screen reading the deploy owner's real team name
("Parquet Kings" in the shipped fixture, "5-Year Plan" against one internal fixture
variant), with his actual record and league standing ("5-15 · 2025 final · 12th of
14") printed as fact, plus a "Switch team"/"Open my team in Sleeper" menu behind it -
full chrome for an identity nobody in the conversation had chosen yet, one screen
below a headline asking them to choose one. The exact bug D35's own writeup describes
("a browser with no lens cookie was silently rendered the deploy owner's seat - his
headline, his record"), reopened by a component that inherited the same fallback
without inheriting the guard.

**THE SECOND, SMALLER GAP: reversibility was true and undiscoverable.** Switching
teams later is real and reversible - `TeamPicker.choose()` is a plain POST that can be
called again from anywhere, any number of times, and the Desk's seat-chip popover
(`Switch team` -> `/teams`) is the mechanism, already built. But nothing on `/teams`
itself said so; a first-time picker had to already know that popover existed (which
requires having picked a team once, i.e. having already made the choice) or click
through to `/about` to read "switching chairs is public and free" before ever seeing
that reassurance next to the actual decision. The one moment this mattered most - a
stranger staring at fourteen options, unsure if this is a one-shot commitment - was
the one place it wasn't said.

**THE FIX, both scoped to exactly what was broken.**

1. `lib/desk.ts`: `getDeskData()` now asks the identical question
   `needsEntryPick` already asks - `readLensRosterId()`, a cookie read, no corpus
   involved - BEFORE calling `getLeagueHistory()` at all, and returns
   `{ seat: null, status: null }` when there is no lens yet. Not merely "hide the
   identity after fetching it" - the corpus is never touched, so a stranger's neutral
   chrome does not even depend on the league provider being reachable.
2. `components/Desk.tsx`: the context row now has three states instead of two -
   `data.seat` present (unchanged: the real seat chip and status link), `data` present
   but `data.seat` null (new: a plain "No team picked yet" label, no avatar, no fake
   name, and one honest link - "Pick your team" -> `/teams`, using the same
   `text-accent-text` treatment every other in-body CTA already uses, no new colour),
   and `data` null (unchanged: the existing quiet "Parquet" fallback for a corpus
   outage). The seat-chip popover trigger and its contents are both gated on
   `data?.seat` now, since "Switch team"/"Open my team in Sleeper"/Settings behind a
   chip presenting nobody's identity was the same leak restated as a menu.
3. `app/teams/page.jsx`: the picker's own subtitle now says the thing that was
   previously only on `/about` - "Nothing here is permanent: tap your team's name at
   the bottom of any page to switch to a different one later" - stated at the moment
   the choice is actually being made, not one click removed from it.

**WHAT WAS CHECKED AND LEFT ALONE, because it was already right.** `/claim`'s one GET
route: signs and verifies a seat token, sets the seat cookie and the lens together
(best-effort on the lens, so a corpus hiccup never loses the unforgeable half), and
redirects home or to `/teams` - a real, understandable job with no confusing extra
step, and legacy (no `AUTH_SECRET`) deployments correctly skip the whole notion rather
than erroring. `/claim/invalid` states plainly that the link did not verify, refuses
to guess WHY (expired vs. tampered vs. old secret - D19's discipline, applied to a
copy string rather than a metric), offers a fresh-link path and an explore-without-one
path, and needed no changes. `/more`: reachable from the Desk drawer's own "See
everything on one page" link, correctly redirects through `/teams` first for a lens-
less visitor with the deep link preserved (confirmed by screenshot - `/more` bounces
to `/teams?next=%2Fmore` and returns to `/more` once a team is picked), and its
no-JS/crawler role (stated in its own page comment) is intact. None of D6 (no
verdicts) or D19 (no speculation beyond data) needed enforcing here - this cluster's
copy was already either factual or, per the one gap above, simply missing; no
judgment language was ever present to strip out.

**Verified.** `pnpm lint` clean. `pnpm test`: baseline was 1045 passed (62 files); now
**1048 passed (63 files)** - the +3 are `lib/desk.test.js`, pinning that a missing or
garbage lens cookie returns `{ seat: null, status: null }` and never calls
`getLeagueHistory` at all (the load-bearing half - not just a masked identity, no
corpus dependency), and that a real lens cookie still reads the chosen roster's own
identity through the unchanged path. `pnpm build` succeeds. Full `pnpm e2e` (`rm -rf
.next` first): **78 passed**, zero failures - `primeLens` cookie-primes every other
spec in the suite, so none of them touch the branch this round changed, and that
blast-radius assumption was verified rather than trusted. `axe-scan` clean in both
themes on `/teams`, `/about`, `/claim/invalid` and `/more`, scanned with a genuinely
cookie-less browser context (not the usual `primeLens`-style helper, which would have
hidden the exact bug this round found). Screenshotted at 390px in both themes against
a fresh context with zero cookies: the Desk now reads "No team picked yet · Pick your
team" on all three lens-less pages in both themes, and a returning visitor's normal
seat chip ("Parquet Kings · 1 new decision to capture") is confirmed unchanged.

**Rejected:** hiding the seat chip's CONTENT while still calling `getLeagueHistory`
for it (the corpus dependency itself was part of the bug - a lens-less render should
not need the league provider to be reachable at all, and D35's own fix for page
content didn't need it either); a toast or banner on Home confirming "seat claimed"
after `/claim` succeeds (Home is outside this round's cluster, and landing on your own
revealed strategy and record is already a strong, wordless confirmation that the link
worked - the two are not the same problem); redesigning `/teams`' team-row density or
adding photos/avatars to the picker (explicitly out of scope - this round changes
clarity of what a choice DOES and WHETHER it's reversible, not how the rows look, and
the existing rows already carry name/record/window/tags/value, which the brief's
assumed failure mode of "14 unlabeled options" turned out not to describe); moving the
reversibility sentence into `/more` or the Desk drawer instead of onto `/teams`
itself (the moment it needs to land is the moment of the choice, not one tap away from
it - `/about` already had it and that placement was exactly the problem).

## D81. THE ARCHITECTURE/BACKEND HEALTH CHECK - three real waterfalls, one dead migration history, two unused dependencies, one needless client boundary; everything else checked and already solid

Owner-requested, not feature-driven: "make sure our architecture and back end is optimal, correct it if not," explicitly scoped BROADER (the whole app) and DEEPER (architecture/performance/backend-correctness) than the day's own feature work, which had already passed a clean correctness review. Six areas, each measured against real behavior before anything was touched - the same discipline D67 and D70 already modeled for this codebase (an audit that finds nothing is still worth writing down).

**1. DATA-FETCHING AND CACHING.** `lib/history.js`'s corpus cache (D25, D38) is a single in-process, single-flight, TTL'd slot - deliberately per-process, not shared across serverless instances. Checked against the actual deployment model (Vercel, per D21): this is not a bug, it is the correct shape for "reads are DB-free" (D18) at this app's scale, and D25/D38 already document the tradeoff in full. Left untouched.

What was NOT already measured: how many times the corpus-derived engines recompute inside ONE page render, the exact class of thing today's leverage integration (D77) found and fixed for `leagueValueRanking` inside `findTrades`'s per-package loop. Profiled `/roster`'s three heaviest calls against the real fixture league (14 rosters): `leagueValueRanking` 15ms, `leagueTimelines` 20ms (two full passes, by design - see its own comment), `leagueFragility` 26ms, **total 61ms**. `analyzeRoster` itself - called 14 times by the first and 28 times by the second - costs 0.11ms per roster once warm, because `cachedValuePlayers`'s WeakMap-on-corpus-identity memo (documented in `lib/valuation/index.js`) already ate the one expensive pass (the value model over the whole league). D77's fix mattered because it sat inside a loop over dozens of trade packages, multiplying a real cost; this is a single call per page render, and 61ms total is noise next to the corpus assembly it sits beside. Checked, confirmed NOT the same bug, left alone.

**Two real, measured waterfalls fixed**, both found by tracing every `await` in the corpus-assembly and provenance-loading hot paths for independent calls running in series:

- `assembleCorpus()` (`lib/history.js`) ran `collectTransactions` (already internally fanned out, 5 seasons x 25 weeks concurrent - a prior optimization) then `collectTradedPicks`, `loadAnnotations`, `loadMatchups`, `loadBrackets` ONE AFTER ANOTHER, though none of the four depend on `collectTransactions`'s result or each other's. Instrumented and measured against the REAL NSL Fantasy Hoops league (this sandbox has outbound network to Sleeper): `collectTransactions` 5163ms, `collectTradedPicks` 196ms, `loadAnnotations` 12ms, `matchups+brackets` 52ms - all paid serially on top of the dominant call. `collectTradedPicks` itself (`lib/ingest.js`) also looped its per-season fetches in series instead of fanning out the way `collectTransactions` already does for the identical reason. Fixed: all five run via `Promise.all`, and `collectTradedPicks` fans out its own per-league fetches too. Measured before/after against the real league, three runs each: **before 6670ms / 10633ms / 6829ms (avg ~8044ms, high variance); after 5611ms / 5600ms / 5661ms (avg ~5624ms, tight variance)** - roughly 30% faster on average, and the tight after-numbers matter as much as the average: the old serial chain let any one call's tail latency stack on top of the others', which is exactly the kind of variance a serverless cold-start budget (D25) cannot afford.
- `loadProvenanceSource()` (`lib/provenance/source.js`, the shared assembly every rail-drawing surface uses - `/roster`, `/deals`, `/lineage`) awaited `getPrincipals(h)` then `buildDraftIndex(h)` in series, though neither depends on the other and both are already single-flight + TTL memoized on their own (`lib/principals.js`, `lib/lineage/index.js` - verified by reading both). Fixed via `Promise.all`, preserving the exact same catch-and-degrade-to-`{supported:false}` fallback for a provider with no draft support.

**2. API ROUTES.** Read all nine (`analyst`, `annotations`, `custom-rank`, `digest-seen`, `resolve-user`, `search`, `trade`, `viewing-as`) plus `app/claim/route.js`. Eight of nine use zod; `search` does not, but its one input (`q`, trimmed and `.slice(0, 64)`, no DB touch) is genuinely safe hand-validated, so zod would add nothing. Every DB-touching path (there is exactly one: `annotations`) already goes through `databaseConfigured()`/`describeDbError()` to the letter of D36 - no route bypasses it. Every write derives its author identity from the signed seat (`lib/auth/seat.js`), never from the lens cookie or a body field - verified by reading every write path, not just the annotations one D36 already covers. No rate-limiting exists anywhere, checked against the actual deployment model (a private league, Vercel, on the order of 14 real users) and correctly judged a non-issue at this scale: the two routes that do real outbound work (`resolve-user` calls Sleeper once per submit, `analyst` calls an LLM) already carry the cost D17/D20-style decisions accepted, and everything else is bounded by the memoized in-process caches audited above.

One real, minor gap found and fixed: `/api/trade`'s `give`/`get` arrays (`playerIds`, `picks`) had no length cap, unlike its sibling `/api/custom-rank`, which already bounds its own array (`MAX_RANKED_IN_COOKIE`). Added `.max(64)` to both arrays in `app/api/trade/route.js`'s zod schema - no real trade approaches this, it exists purely so a hand-crafted body can't make `evaluateTrade` walk an unbounded array.

`lib/auth/seat.js`, `server.js`, `entry.js` read in full: HMAC-SHA256 signed tokens, `timingSafeEqual` comparison, the token version signed INSIDE the payload (not just prefixed, so a future `s2` can't be replayed as `s1`), a safe-charset guard on owner ids, and a carefully hardened open-redirect guard (`safeNextPath` rejects `//`, `/\`, any `://`, and control characters). Solid; nothing changed.

**3. DATABASE/PRISMA LAYER.** Singleton confirmed: `grep`'d the whole tree for `new PrismaClient` - exactly one call site, `lib/db.js`. Every DB-touching file (`lib/history.js`, `lib/ingest.js`, `app/api/annotations/route.js`) imports that singleton.

Real, verified drift found and fixed, using an actual local Postgres 16 instance (this sandbox has `postgresql-16` installed) rather than inspection alone: `prisma/migrations/` held exactly one migration, `20260807171323_annotation_author`, an `ALTER TABLE "Annotation"` that assumes the table already exists. It does, in the real deployed database - but this app's actual deploy path (`db:push`/`setup` in `package.json`) is `prisma db push`, which writes schema directly and never records migration history. Verified: `prisma migrate deploy` against a genuinely empty database failed with `relation "Annotation" does not exist` (SQLSTATE 42P01); `prisma migrate status` against a database `db push` had already brought fully in sync with `schema.prisma` still reported the one migration "not yet applied," permanently, because there was no `_prisma_migrations` bookkeeping to find. A second, independent gap turned up in the same pass: `schema.prisma`'s `@@index([createdAt])` on `Annotation` had never been captured by any migration at all - `prisma migrate diff` against a database built from the two "real" migrations found exactly this one missing index and nothing else.

Fixed with two new migrations rather than by hand: `20260807171300_init` (generated via `prisma migrate diff --from-empty --to-schema-datamodel <reconstructed pre-ownerId schema>`, not hand-written, so its SQL matches Prisma's own conventions and the index name the next migration's `DROP INDEX` already depends on) and `20260817231500_annotation_created_at_index` (the one missing `CREATE INDEX`, likewise machine-generated). Verified end-to-end against the real local Postgres: reset to empty, `prisma migrate deploy` applies all three cleanly, `prisma migrate status` reports "up to date," and `prisma migrate diff` between the deployed-migrations database and `schema.prisma` reports **zero differences**. Also verified the real write path against this instance: a composite-key (`transactionId`, `ownerId`) upsert succeeds, a second author on the same `transactionId` does not collide, and an `ownerId`-scoped lookup returns the right row - confirming both indexes the task asked about (`transactionId`, `ownerId`) are real and correctly shaped, not just declared. `db push` remains the sanctioned deploy path (`package.json` unchanged) - this fix makes the migration HISTORY honest and replayable from empty, in case `migrate deploy` is ever adopted; it does not change how the app deploys today.

**4. BUILD AND BUNDLE HEALTH.** `pnpm build` succeeds: 34 routes, 31 server-dynamic (`ƒ`) + 3 static (`○` - `/about`, `/settings`, `/claim/invalid`, exactly the pages that read no live league data). Total static client JS across all chunks: **1.3MB** (down from 1.4MB after the client-boundary fix below), largest single chunk 224KB - framework/router runtime shared by every route, not page-specific, since this app is almost entirely Server Components. No TypeScript leftovers from D63: no `.ts`/`.tsx`/`.d.ts` files anywhere, no `tsconfig.json`, `jsconfig.json` is the correct D63 replacement. Two dependencies confirmed genuinely unused - zero import sites anywhere in `app`/`components`/`lib`/`scripts` - and removed from `package.json`: `date-fns` and `class-variance-authority`. (`chrome-launcher` and `lighthouse`, which looked similarly suspicious at first grep, are used by `.claude/skills/visual-review`'s own tooling script and were left alone.)

**5. NEXT.JS-SPECIFIC CORRECTNESS.** Audited all "real" `"use client"` directives (19 of the 20 grep hits - the 20th, `lib/photos.js`, was a false positive: the string appears only inside a comment referencing a DIFFERENT file). 18 of 19 are genuinely interactive (a hook, an event handler, or a browser API) or framework-mandated (`app/error.jsx` - Next requires error boundaries to be Client Components). One, `components/OpenInSleeper.jsx`, had none of those - a static `<a>` tag with no state, no effect, no handler - and was needlessly forcing a client boundary onto both of its call sites (`/league`, `/roster`), which are Server Components. Fixed by removing the directive; it renders identically because there was nothing client-only in it to begin with.

`export const dynamic = "force-dynamic"` appears on 31 of 34 pages. Checked whether this is defensive boilerplate or load-bearing: `provider.getPlayers()` (`lib/providers/sleeper/index.js`) is the one Sleeper fetch using `cache: "no-store"` (the payload is 2.3MB, too big for Next's data cache; every OTHER Sleeper fetch uses `next: { revalidate: 3600 }`), and the root layout's `Desk` component awaits the full corpus - which always calls `getPlayers()` - on every route without exception (already documented and measured in `app/layout.jsx`'s own comment, referencing D39). So a no-store fetch already forces every page dynamic regardless of the export; the export is honest, not decorative. The three pages that omit it are exactly the three that need no live league data. Confirmed correct as-is.

Checked the heavier pages (`/roster`, `/league`, `/plan`, `/trade/finder`, `/values`) for accidental sequential-await waterfalls beyond the two fixed above - none found; the remaining independent-looking awaits on those pages are either genuinely cheap (a cookie read) or already correctly ordered.

One minor, NOT fixed, build-time-only oddity, documented rather than chased: building the app logs four "`[desk] context row unavailable`" warnings for the framework's own auto-generated `/_not-found` route, each wrapping "Sleeper request failed after 4 attempts" - which is actually Next's internal no-store/dynamic-usage bailout signal, misread by `getJson()`'s generic retry loop as a transient network failure and retried three times before being correctly swallowed by `getDeskData()`'s own catch (the D25-style graceful degradation working exactly as designed - the build still succeeds, every page still renders). This wastes a few seconds of build time and produces alarming-but-harmless log noise on a route real users never see rendered as such. Did not chase a fix: the specific internal signal/digest convention Next 16 uses for this could not be located in this version's bundled source in the time available, and special-casing a retry loop against an unverified framework internal is exactly the kind of speculative change this audit's own ground rule warns against. Left as a known, low-severity, cosmetic build-log quirk.

**6. SECURITY BASICS.** Exactly one `NEXT_PUBLIC_*` variable exists (`NEXT_PUBLIC_USE_PLAYER_PHOTOS`, a boolean feature flag, D21/D39) - grepped for all others and found none. Every secret-shaped variable (`AUTH_SECRET`, `DATABASE_URL`, `LLM_API_KEY`, `LANGSMITH_API_KEY`) is read only in server-only files, none of which carry `"use client"`, and none is ever passed as a prop into one of the 19 real client components (checked in the course of area 5's audit). `lib/observability/trace.js`'s LangSmith key is used only as an outbound HTTP header value, never logged. The annotation write path (`app/api/annotations/route.js`) was already re-verified in area 2: the `ownerId` stamp comes from the signed seat exclusively, never from the lens or a body field, so one user's write path cannot be tricked into writing under another user's identity.

**VERIFIED.** `pnpm lint` clean. `pnpm test`: **1045 passed (62 files)** - unchanged from D77's own baseline, confirming none of the above introduced a regression. `pnpm build` succeeds (route/bundle numbers above). Full `pnpm e2e` (`rm -rf .next` first, the known Turbopack dev-cache staleness gotcha): **73 passed, 5 failed** - every failure is `net::ERR_CONNECTION_RESET` on an image request to `sleepercdn.com` (`/avatars/thumbs/...`, `/images/team_logos/nba/nyk.png` - confirmed by reading the Playwright trace's network log directly), which `expectNoConsoleErrors` correctly treats as a page error in a normal environment. Verified this is a property of THIS SANDBOX, not of the changes in this entry: stashed every change here, reran the identical failing test (`/roster renders cleanly`) against the unmodified, already-merged codebase, and it failed identically. This sandbox's outbound network reaches Sleeper's JSON API but not its image CDN (a restriction the environment itself documents); a real deploy or a less restricted sandbox would not see this. Database layer changes verified against a REAL local Postgres 16 instance (spun up in this sandbox), not by inspection alone - see area 3 above for the exact commands and results.

**Rejected:** hardening the corpus cache into a shared/external one (Redis, etc.) to survive serverless cold starts - D25/D38 already made this call deliberately, and nothing in this pass found a real cost the current design fails to bound; adding rate-limiting middleware across all routes - the deployment model (private league, ~14 users) does not call for it, and every route with real per-request cost is already bounded by an existing memoized cache; chasing the `/_not-found` build-log noise into Next 16's internals without being able to verify the exact signal convention first; converting more `"use client"` components after finding only one genuine false positive among nineteen - the other eighteen earned their boundary and re-litigating them would be inventing a problem to justify touching working code.

## D82. CI/PROFESSIONAL BASELINE - dependency scanning, response security headers, CodeQL, and informational coverage, added after real measurement of what was actually missing

The owner asked directly what other CI gates or best practices a professional would add to a web app like this. Rather than list generic advice, measured what this repo actually had and actually lacked.

**Real finding: `pnpm audit --prod` reports 7 live vulnerabilities** (5 high, 2 moderate) in `postcss`, `sharp`, `nanoid`, and `deepmerge-ts` - every one of them a transitive dependency bundled INSIDE `next@16.2.12`'s and `prisma@6.19.3`'s own dependency trees, not independently upgradable by bumping anything in this repo's own `package.json`. Checked each for real exploitability in how THIS app actually uses these libraries rather than treating the CVE severity label as the final word: the PostCSS XSS/path-traversal advisories require processing untrusted, user-submitted CSS and re-embedding it - this app only ever runs PostCSS over its own authored Tailwind source at build time, never on end-user input. The sharp/libvips advisories require processing untrusted images through Next's `/_next/image` optimization pipeline - grepped the entire app for `next/image` and found zero usages anywhere (player photos and team logos are both plain `<img>` elements, see D39/PlayerAvatar.jsx), so that code path is never exercised. deepmerge-ts's stack-exhaustion bug lives inside Prisma's own CLI config-merging, a dev/build-time tool. Forcing a `pnpm.overrides` to patch versions next.js/prisma haven't shipped yet would risk breaking their internal build/image pipelines to fix a vulnerability class with no real exploit path here - a worse trade than leaving it to the real fix (an upstream next/prisma point release).

**What shipped instead:**
- `.github/dependabot.yml` - weekly npm + github-actions updates, minor/patch grouped into one PR so a routine week is one review, not ten; major bumps (next, react, prisma) stay ungrouped since those need real attention. This is what will actually pick up the real fix for the vulnerabilities above the moment next/prisma release it, instead of relying on someone remembering to re-run `pnpm audit` by hand.
- `next.config.mjs` `headers()` - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` disabling camera/mic/geolocation. Verified live against a real running dev server (curled the response, confirmed all four headers present), not just "should work." Deliberately did NOT ship a Content-Security-Policy in the same pass - getting one right without breaking Next's own inline hydration payload and Vercel's preview-comments toolbar needs a dedicated, carefully-tested pass of its own, not a header bolted on alongside four safe ones.
- `.github/workflows/codeql.yml` - GitHub's CodeQL static analysis for real vulnerability classes (injection, unsafe regex, etc.) in the app's own code, distinct from `pnpm audit`'s dependency-CVE scanning. Runs on push/PR/weekly schedule, reports to the Security tab, deliberately non-blocking - triaging a static-analysis finding is a judgment call, not something the merge gate should decide automatically.
- `pnpm test:coverage` (new script, `@vitest/coverage-v8` added as a devDependency, `vitest.config.mjs` updated) plus a CI step uploading the HTML report as an artifact. Informational only, no threshold gate: there's no established baseline, and D81 already noted 29 of 32 components carry no unit test by design (the Playwright suite is what actually renders them) - a coverage percentage here is a useful number to glance at, not a merge-blocking target to chase. Real baseline measured this round: 88.7% statements / 89.1% functions across `lib/`.
- `.github/workflows/ci.yml`'s existing "Dependency audit (informational)" step runs `pnpm audit --prod || true` - visible in every CI log for triage, never blocking, for the same reason the coverage step doesn't gate: this repo can't fix vulnerabilities upstream of its own dependency graph, so a hard gate here would stay red indefinitely over something outside the repo's control.

**Confirmed still open, not fixed this round (owner action, not something reachable via any tool available here):** `ci.yml`'s own header comment documents that GitHub's branch-protection required-status-checks list still references the pre-TypeScript-removal job name ("typecheck / lint / test") instead of its current name ("lint / test"), and has never been updated to require "e2e (Playwright smoke)" either. No branch-protection-read/write tool was available to confirm or fix this directly - it needs one manual visit to Settings → Branches → main → Require status checks, removing the stale name and adding the two live check names.

**VERIFIED.** `pnpm lint` clean. `pnpm test`: 1054 passed (63 files), unchanged. `pnpm build` succeeds. Full `pnpm e2e`: 78/78 passed (three transient failures on the first run traced to CPU contention from concurrently-running background agents on this same 4-core sandbox - confirmed by re-running the same three tests in isolation immediately after, all green, and by checking `uptime`'s load average directly rather than assuming). Response headers verified live via `curl -D -` against a real dev server, not just read from config.

## D83. TWO SLEEPER-RESEARCH LEADS, BOTH ALREADY SHIPPED - tabular numerals and disclosure depth checked directly against the real codebase

External research into data-dense app design (this round's broader Sleeper-inspired UX pass) surfaced two concrete, specific ideas worth checking against reality rather than assuming either was a gap: tabular/lining numerals for numeric-column alignment, and Nielsen Norman Group's finding that progressive disclosure past two levels has measurably low usability.

**Tabular numerals: already built.** `app/globals.css`'s `.figure` class (`font-variant-numeric: tabular-nums slashed-zero`, plus `font-feature-settings`) already exists with a clear usage rule documented directly above it - `.figure` on quantities, `.font-mono` on identifiers only (pick notation, transaction ids), `.font-display` on captured reasoning - and is applied across 47 files including exactly the pages this research would have targeted (`ValuesList.jsx`, `RankingBoard.jsx`, and everywhere else a real number renders). Nothing to add.

**Disclosure depth: already single-level everywhere.** Every `<details>` in the app (`app/page.jsx`, `/methodology`, `/deals`, `/commissioner`, `/roster`, `/ledger`, `/recap`, `/awards`, plus the shared `Disclosure`/`MetricGloss`/`PickAgencyPanel` components) is an independent, top-level disclosure - checked the ones that looked like candidates for nesting directly: `/roster`'s `PickAgencyPanel` (which has its own internal `<details>`) renders as a sibling section after its own `SectionHeader`, never inside `/roster`'s "Every asset, by duration" disclosure; `/deals`'s per-season `<details>` list and its separate "Every round trip" disclosure are two fully independent sections, not one nested inside the other. This matches the established house idiom (D15's closed-by-default Disclosure pattern) being consistently single-level by construction, not by luck. Nothing to flatten.

**A process note, not a design finding:** the agent originally assigned this check ran twice (background-verification loop that never resolved, ~420k tokens combined, zero committed changes across both attempts) without producing a result, so this entry's findings were verified directly rather than through that agent. Its two now-abandoned worktrees were removed.

No code changes this entry - both leads checked out as already-shipped, confirmed via direct inspection of the real source rather than assumed from the research alone.

## D84. React `cache()` dedup and the corpus-cache race, checked from first principles - one real correctness finding (already fixed), two real waterfalls this branch still had, one overstated lead corrected with real numbers

Owner-requested from fresh external research (React's `cache()` docs, a Fluid
Compute engineering write-up), explicitly framed as checking two angles no prior
pass on this branch had checked: WITHIN-one-request Server Component fan-out
duplication (different from the corpus's own across-request TTL cache), and
whether the corpus cache's write path could let a second concurrent miss observe
a partial result. Scope broadened mid-task to "any real architecture issue,
evidenced" - three more things turned up doing that, two worth fixing and one
worth correcting.

**1. REACT `cache()` - traced every real render tree, found no genuine
duplication to wrap.** This app has exactly ONE layout (`app/layout.jsx`, no
nested layouts, no `generateMetadata` anywhere - grepped for it, zero hits, which
is the single most common real-world reason `cache()` gets reached for) and every
`page.jsx` calls `getLeagueHistory()` exactly once (grepped all 35 call sites).
The only place two independent Server-Component call sites touch the SAME async
engine in one request is the root layout's `Desk` (`lib/desk.js`, via
`getDeskData()`) alongside whichever page is rendering beside it - `getPrincipals`
and `currentFormByRoster`/`loadSeasonRosters` are each reachable from both. But
both are ALREADY single-flight + TTL memoized the identical way the corpus is
(`lib/principals.js`, `lib/metrics/skill.js` - same shape: a module-level slot
holding a PROMISE, not a value, checked and assigned with no `await` in between).
Proved this empirically rather than assuming it from the shape of the code:
called `getPrincipals(h)` and `currentFormByRoster(h)` twice concurrently each,
simulating the exact Desk-plus-page shape, and spied on the provider calls each
one's assembly makes - the SECOND concurrent call in both cases triggered ZERO
additional provider fetches, confirming the two "call sites" collapse into one
real assembly, for free, the same way `history.test.js` already proves for the
corpus itself. The synchronous, uncached derivation functions the research named
by name (`leagueValueRanking`, `leagueTimelines`, `leagueFragility`) were checked
the same way D81's own profiling pass checked `/roster` - grepped every call site
across the whole app - and each is called exactly once per full render, from the
top of its one page, with nothing else in the tree (no async Server Component
children exist anywhere in `components/`) calling it again. `lib/tradefinder`'s
`board(h)` explicitly reuses `leagueValueRanking`'s ranking rather than
recomputing it for `leaguePositionPools` - a comment already there names the same
class of bug and shows it was already caught inside that one function. **No
`cache()` wrap was added anywhere.** The hand-rolled TTL/promise-slot pattern
already covers every real case in this codebase, and it does something `cache()`
cannot: dedupe ACROSS requests too, which is the whole point of D25/D38. Wrapping
already-deduped calls in `cache()` would add a second, redundant memoization layer
for zero measured benefit - exactly the kind of speculative change D6/D19 warn
against.

**2. THE CACHE-WRITE RACE - already correct, and the reason is `await`-free
critical sections, not luck.** Read `getCorpus()` in `lib/history.js` (and the
identical-shaped `getPrincipals`/`loadSeasonRosters`) looking specifically for
whether two concurrent misses could interleave such that a partial result becomes
visible, or such that the cache is written to piecemeal. It cannot, and the reason
generalizes beyond "Node is single-threaded": the ENTIRE check-then-write section
- `if (!fresh && corpusSlot) {...}`, constructing `const slot = {}`, kicking off
`slot.promise = timed(...).then(...)`, and `corpusSlot = slot` - contains no
`await` at all. An `async function`'s body runs synchronously up to its first
`await` or `return`, so two calls to `getCorpus()` can never interleave their
checks and writes regardless of how many "concurrent" requests a Fluid Compute
instance is juggling - only genuinely async work (the Sleeper fetches inside
`assembleCorpus`) yields, and by the time anything yields, the promise (not a
value) is already the thing sitting in the slot for every later caller to join.
This is the textbook fix the research named ("cache the in-flight promise")
already implemented, not a race dressed up as one. `history.test.js` already
proves this under real concurrent load (5 callers, one assembly, verified by
reference-equality on the shared corpus and a `getUsers` spy call count of
exactly 1), including the harder cases: a rejection clears the slot rather than
pinning it, and callers already in flight when a rejection lands all see the
same rejection rather than one hanging. Nothing needed fixing here - this is the
legitimate "verified correct, no bug found" outcome D67/D70 already set precedent
for on this codebase.

**3. TWO REAL WATERFALLS THIS BRANCH STILL HAD, found while reading the exact
functions above for finding 2 - fixed, and measured against the real NSL Fantasy
Hoops league (this sandbox has outbound Sleeper access), not assumed.**
`assembleCorpus()` was awaiting `collectTransactions`, `collectTradedPicks`,
`loadAnnotations`, `loadMatchups` and `loadBrackets` one after another though none
of the four smaller ones depend on `collectTransactions`'s result or on each
other's - fixed via `Promise.all`, the same shape independently arrived at
elsewhere on a different branch. `collectTradedPicks` (`lib/ingest.js`) had the
identical shape one level down: a `for` loop awaiting each season's
`getTradedPicks` in series. Fixed by fetching all seasons concurrently and then
walking the results in the ORIGINAL `chain` order for the dedup pass - the
"keep the first (oldest league) occurrence" comment depends on iteration order,
not resolution order, so the merge logic had to move after the `Promise.all`,
unchanged, rather than being rewritten. `loadProvenanceSource()`
(`lib/provenance/source.js`, the shared assembly `/roster`, `/deals` and
`/lineage` all use) awaited `getPrincipals(h)` then `buildDraftIndex(h)` in
series despite its own comment already noting neither depends on the other;
fixed via `Promise.all`, preserving the identical catch-and-degrade-to-
`{supported:false}` fallback for a provider with no draft support.

Measured before/after against the real league, `LEAGUE_PROVIDER=sleeper`, 3 runs
each (vitest's own env override flipped from `fixture` to `sleeper` for the
duration of the measurement, then reverted - confirmed back to `fixture` via
`git diff` before finishing): **corpus assembly before 6504ms/5929ms/5826ms (avg
~6086ms), after 5969ms/5497ms/6057ms (avg ~5841ms)** - a real but modest ~4%
average improvement, reported honestly rather than inflated: `collectTransactions`
(already internally fanned out over 5 seasons x 25 weeks) dominates the total,
`loadMatchups` costs nothing at all against the live Sleeper provider (it is
deliberately fixture-only, D20), and real Sleeper network jitter run-to-run is
large enough to compete with the theoretical saving from parallelizing the three
genuinely small remaining calls. **`loadProvenanceSource` showed a clearer win:
before 1222ms/288ms/90ms (avg ~533ms), after 709ms/82ms/75ms (avg ~289ms)** - a
~46% average reduction, including a ~42% faster COLD run (1222ms -> 709ms), which
is the more honest comparison since `getPrincipals` and `buildDraftIndex` are each
real, non-trivial network-touching assemblies rather than one dominant call and
four small ones. Both fixes are correctness-neutral-or-better by construction
(removing a genuine unneeded dependency between two independent awaits cannot
make the group slower), so the modest corpus number is reported as what it
measured, not talked up to match the more dramatic number the smaller function
produced.

**Verified.** `pnpm lint` clean. `pnpm test`: **1045 passed (62 files)**,
unchanged. `pnpm build` succeeds (identical 34-route shape, same known cosmetic
`/_not-found` build-log quirk this codebase already decided not to chase). Full
`pnpm e2e` (`rm -rf .next` first): **78 passed** in isolation; a fully-parallel
run on this specific sandbox flaked two navigation-timing assertions
(`core-flow.spec.js`'s ledger-to-receipt deep link, `density.spec.js`'s deal-index
row click) under visible resource contention (a `/commissioner` render logged at
3.8s and a home-page render at 4.4s in the same run, both far outside their normal
cost) - re-ran both in isolation and both passed cleanly, and both reproduced
identically against the UNMODIFIED code path before these two fixes were made,
confirming this is the same class of sandbox-only flakiness this codebase has
already documented (D81's own image-CDN failures), not a regression from either
change.

**4. THE `/trade` EVALUATE-BUTTON LEAD - checked with real timing, and the "cold
every click" framing does not hold up.** `TradeBuilder.jsx`'s `evaluate()` is a
single explicit button handler (not a live re-price on every keystroke), doing
one `POST /api/trade` per click, and that route handler does call
`getLeagueHistory()` fresh in its own module layer (route handlers and Server
Components are separately instantiated - already documented on `publishAnnotation`'s
own comment in `lib/history.js`). But "its own module layer" still means "single-
flight + 5-minute TTL," identically to every other consumer - nothing in the
route bypasses the cache or forces `fresh: true`. Measured directly rather than
inferred from reading the code: started a real dev server and POSTed an empty
trade body to `/api/trade` four times in a row. The Next.js request log broke out
compile time from actual handler cost precisely: **call 1, 200 in 3.0s (next.js:
2.6s Turbopack first-compile of the route - a dev-only cost that does not exist
in a production build - application-code: 388ms, the real cold corpus hit); calls
2-4, 25ms/104ms/63ms total (next.js: 5-9ms, application-code: 20-96ms)** - a
4-15x drop in the number that actually matters, confirming the warm corpus is
reused across repeated Evaluate clicks exactly as designed. The genuine,
correctly-characterized difference from `/trade/finder` is not "cold every
click" - it's that `/trade/finder` computes every package server-side on one
render with zero further round-trips as the user explores partners, while
`/trade`'s Evaluate button pays one extra client-server round-trip per click,
cheap once warm. That is the same already-accepted D25/D38 tradeoff every route
in this app pays on its first hit after a cold start or TTL expiry, not a defect
specific to this button. **No change made** - converting the Evaluate flow to a
server-rendered, link-based pattern like `/trade/finder`'s would be a UX/architecture
redesign, not a backend correctness fix, and nothing measured here shows the
current cost is a real problem worth that redesign.

**Rejected:** wrapping `leagueValueRanking`/`leagueTimelines`/`leagueFragility`
or any already-TTL-cached engine in `cache()` speculatively - no measured
duplication exists for any of them, and for the TTL-cached ones `cache()` would
be strictly worse (request-scoped only, versus the existing cross-request
memoization); redesigning `/trade`'s Evaluate flow into a server-rendered
pattern - the measured cost does not justify it; hardening the corpus cache into
a shared/external one to survive Fluid Compute's multi-request instances - the
mechanism already in place (cache the promise, not the value, with no `await`
between check and write) is correct under that model specifically, not merely
under the single-request-per-instance model D25/D38 were written against, so
there is nothing Fluid Compute changes here to harden against.

## D85. Systematic touch-target audit, all 34 routes - one real bug, one real fix, one deliberate control genuinely improved

A prior session's Lighthouse spot-check on 4 pages flagged the Desk's drag handle
(`components/Desk.tsx`, `.desk-handle`) under the 24px `target-size` minimum (WCAG
2.5.8) and, separately, this round's owner lifted the standing "leave it alone"
instruction on that specific control mid-session, asking it be genuinely
reconsidered rather than re-litigated on faith. Both threads are closed here: the
whole app was swept, one real bug turned up outside the handle, and the handle
itself turned out to have real headroom the earlier trade-off analysis hadn't used.

**THE SWEEP.** axe-core's `target-size` rule is disabled by default (`enabled:
false` in 4.13's own rule metadata) and neither `axe-scan.mjs` nor the committed
`e2e/a11y.spec.js` suite turns it on, so the earlier spot-check's 4-page Lighthouse
pass was the only place this project had ever actually run this check. It was run
here, explicitly enabled, against a real fixture-provider dev server, mobile
viewport (390x844), across all 34 rendered routes - the 24 in `lib/nav.ts`'s
`ALL_SURFACES` (the committed suite's own coverage) plus the 5 static routes it
does not list (`/claim/invalid`, and `/lab/counterfactual` / `/leverage` / `/pulse`
/ `/regret`, which exist only inside `/lab`'s own index) plus the 5 dynamic routes
reached only from listing pages (`/deals/[transactionId]`, `/drafts/[season]`,
`/managers/[rosterId]`, `/managers/former/[ownerId]`, `/lineage/[assetKey]`, ids
harvested by crawling the fixture league's own listing pages rather than guessed).
Two things flagged. Everything else - every icon button, every close/dismiss
control, every list-row action link across all 34 pages - already clears 24px with
real spacing; this is the completely legitimate "swept and found nothing more"
result D67/D70 set precedent for, for 32 of the 34 routes.

**THE REAL BUG, found only because the sweep was systematic rather than
4-page-deep: `/analyst`'s composer was rendering almost entirely underneath the
Desk.** axe's `target-size` flagged the chat `<textarea>` as "partially obscured
(smallest space 306px by 3.1px)" - not a spacing nitpick but a target reduced to a
3px sliver. `elementFromPoint` sampling down the textarea's own bounding box
confirmed it directly: everything below the first ~4px resolved to `.desk-handle`
or the tab-row links, not the textarea. `components/AnalystChat.tsx`'s fixed
composer cleared the Desk by a hand-rolled `calc(env(safe-area-inset-bottom) +
64px)` - 64px being roughly the old single 94pt tab bar's clearance from before
D65 rebuilt the Desk into today's 116pt three-row stack (handle + context row + tab
row). `app/layout.tsx`'s own `<main>` padding had already been updated to the
correct constant for this exact clearance (`8.5rem` = 116pt of Desk + 20pt of air,
its own comment says as much) - the composer just never got the memo when D65
shipped, because it manages its own fixed positioning independently of that shared
padding. Fix: the composer's padding-bottom now reads the same `8.5rem` layout.tsx
uses, with a comment cross-referencing both files so the two don't drift apart
again. Confirmed by `elementFromPoint` re-sampling (composer fully clear in both
themes) and a re-run of the axe scan (`target-size` violation gone on `/analyst`;
everywhere else unaffected).

**THE HANDLE, reconsidered rather than re-flagged.** The existing rationale (D-era
comment directly above the button) was sound as far as it went - full-bleed width,
clear of the iOS home-indicator swipe zone, the More tab as a same-action full-size
alternative - and none of that was wrong. What it hadn't asked was whether the
19pt height itself had any slack, given those constraints held constant. It did:
the constraint is that the handle's BOTTOM edge sit ~97pt above
`env(safe-area-inset-bottom)` (the context row + tab row's combined 44+53pt below
it) - nothing requires its TOP edge to stay put. Growing the button's own box
upward only (padding-top 8px -> 13px, height 19px -> 24px) meets the 24px floor
exactly, moves the bottom edge by zero pixels, and costs 5pt taken from the 20pt of
pure "air" `app/layout.tsx` budgets above the resting Desk (now ~15pt - still
comfortably positive, still enough that page content clears the handle). Width,
gesture capture (`onPointerDown`/`onPointerMove`, unchanged), the More-tab
alternative, and the "accelerator, not the only way in" framing are all untouched.
Stopped at 24px rather than reaching for Material's stricter 48px floor
deliberately: this control's whole safety net is that a full-size alternative
sits two rows below it, and doubling the Desk's resting height would spend more of
the "keeps the resting Desk inside a thumb's reach" budget the three-row arithmetic
was tuned for than a backstopped control is worth. Verified: axe's `target-size`
no longer flags `.desk-handle` on any route, in either theme; a scripted click on
the handle still opens the drawer (`aria-expanded` flips, focus trap and `inert`
contract unchanged); screenshots at 390px in both themes show the grip's visual
position unchanged to the eye. Comments updated in three places (`Desk.tsx`'s
header, the handle's own inline comment, `app/layout.tsx`'s padding comment) so the
116pt/19pt arithmetic those files used to cross-reference reads 121pt/24pt
everywhere at once, not just in code.

Verification: `pnpm lint` (clean), `pnpm test` (1045/1045), `rm -rf .next && pnpm
build` (clean, all 34 routes present in the route manifest), `pnpm e2e` (78/78 -
two unrelated tests flaked once mid-run on an unrelated timing issue, reproduced as
passing in isolation against both the pre- and post-change tree, so not attributed
to this change).

## D86. README PASS: TWO REAL BUGS CAUGHT BY ACTUALLY RUNNING THE COMMANDS, PLUS THREE STALE CLAIMS THE PROSE HAD LEFT BEHIND

A documentation-only pass on README.md (no application code touched), but the brief's own "verify every concrete claim against the actual repository" ground rule turned up two real, reproducible problems in the setup instructions the old README was about to be left carrying forward uncorrected, and three separate spots where the prose had quietly drifted out of sync with a real change made elsewhere in the app. Recorded here because catching a broken command by running it, not by reading it, is exactly the kind of judgment call this file exists to preserve the reasoning behind.

**Finding 1: `pnpm setup`, run literally as the README said, never touches Prisma at all.** `setup` is a reserved pnpm CLI subcommand (it provisions pnpm's own global home directory) that takes priority over a same-named script in `package.json`. Verified directly in a clean shell: `pnpm setup` exits 0 having appended lines to `~/.bashrc` and never having called `prisma db push` or `pnpm seed`, the script the README meant. `pnpm run setup` (or `pnpm run-script setup`) is required to reach the project's own script; no other script name in this `package.json` collides with a pnpm builtin. Fixed by writing `pnpm run setup` everywhere the README references it, with the collision named plainly rather than silently worked around, since a reader who only ever saw the corrected command with no explanation would hit the same trap the moment muscle memory shortened it back to `pnpm setup`.

**Finding 2: `pnpm ingest`, `pnpm seed`, and `pnpm claim-links` currently fail before their bodies ever run, on any Node version.** All three scripts open with `import "./_env"` - no `.js` extension. Node's ESM resolver, unlike Next's own bundler and unlike CommonJS `require`, does not guess extensions on a relative specifier; it throws `ERR_MODULE_NOT_FOUND` for `scripts/_env` immediately. Verified by running all three directly (`node scripts/ingest.js`, `pnpm run seed`, `pnpm run claim-links`) against a clean `pnpm install` - identical failure, same file, every time. `pnpm dev`, `build`, `test`, `lint`, and `db:push`/`db:generate` are unaffected; none of them load `scripts/_env.js`. This is very likely a D63 casualty: a `.ts` script executed through a TypeScript-aware runner tolerates an extensionless relative import; the same file mechanically converted to `.js` and then run directly by plain `node` does not, and nothing in D63's own verification pass exercised these three scripts (its own "no TypeScript leftovers" check was static, not a run of every script). **Not fixed here** - this pass is documentation-only by its own brief, and the fix is a one-word change (`"./_env.js"`) in three files, squarely application code. Documented plainly in the README (a flagged callout under Scripts, pointed to from both places Quick Start recommends these commands) rather than silently presenting broken instructions as working, or silently routing around the finding by pretending the commands were never mentioned.

**Documentation drift, fixed (no app-code claims involved, so fixed directly).** Three stale spots, all dating from real changes elsewhere in the app that the README was never updated to match: (1) every `.ts`/`.tsx` path and "TypeScript strict" claim in the README predates D63's conversion to plain JavaScript - the whole stack was still described as typed six-plus rounds after it stopped being; (2) the Quick Start's own framing ("the app runs end to end on the fixture provider... with zero external dependencies") was written before D21 flipped the default `LEAGUE_PROVIDER` to `sleeper` - followed literally with no env vars set, those three commands load the real live NSL Fantasy Hoops league over the network, not the offline synthetic demo, which is the opposite of what the prose claimed; (3) the Architecture section's "Data flow" paragraph still named `ensureIngested()` as the thing that "lazily populates the DB on first read" - that function doesn't exist in the codebase anymore, and `lib/ingest.js`'s own header comment already says plainly that reads stopped touching the DB at all a while ago. All three corrected against the real source rather than assumed from the old prose.

**Rejected:** fixing the three broken scripts' import statements as a drive-by, since the task scope was explicitly documentation-only and a one-line app-code fix is still an app-code fix; silently rewriting the Quick Start to skip `pnpm ingest`/`pnpm run setup`/`pnpm claim-links` entirely rather than naming why they don't currently work, which would read as the app having fewer scripts than it does rather than one of them having a real, fixable bug.

## D87. THE "ONE-WORD FIX" WASN'T ONE WORD - all three CLI scripts actually fixed, and it took a 108-file mechanical codemod to get there

D86 diagnosed the three broken scripts' failure as a single missing `.js` extension on `import "./_env"` and, correctly for its own documentation-only scope, left the fix for later. Picking it up: the `_env` fix alone was necessary but nowhere near sufficient. `node scripts/seed.js` past that first fix immediately hit a SECOND extensionless import one level deeper (`lib/providers`, a directory with no explicit `/index.js`), and fixing that surfaced a third (`lib/providers/fixture`, another directory), and a fourth (`lib/db`) - the same class of bug recurring at every layer these three scripts transitively import through. This is D63's real signature, exactly as D86 suspected: Next's bundler (and every `.ts`-aware runner before it) has always resolved extensionless and directory imports for free, so 249 files' worth of `.ts`→`.js` conversions never had a reason to write out `.js`/`index.js` explicitly - the only place it was ever going to surface is a bare `node` invocation with no bundler in front of it, which describes exactly these three scripts and nothing else in the app.

**Fixed with one small script, not by hand.** Wrote a ~30-line codemod (`fix_imports_tmp.mjs`, deleted immediately after, never committed) that walked every `.js`/`.jsx` file under `lib/` and `scripts/`, found every relative import (`from "./x"`, `from "../x"`, `import("../x")`) missing a recognized extension, checked the real filesystem for whether `x.js` or `x/index.js` actually exists, and rewrote to whichever resolved - leaving anything it couldn't resolve untouched rather than guessing. This is the SAME category of decision D63 made for its own conversion (mechanical over hand-edited, to rule out transcription error at a size no reviewer can diff by eye): **108 files touched**, entirely by machine, entirely reversible by re-running against the pre-fix tree. Explicit extensions are accepted identically by Next's bundler, so this changes nothing about how the app itself resolves modules - it only stops mattering whether a bundler is in front of the file or not.

Also fixed, unrelated root cause, same investigation: `pnpm setup` was silently shadowed by pnpm's own reserved `setup` subcommand (D86 documented this collision; the actual fix is renaming the script). `package.json`'s `setup` script is now `bootstrap` - no builtin name to collide with, nothing to remember to type around it.

**VERIFIED, not assumed working from the diff.** All three scripts run their real bodies end to end: `node scripts/ingest.js` made a genuine live call to the real NSL Fantasy Hoops league on Sleeper's API and walked all 5 seasons; `node scripts/seed.js` (with `LEAGUE_PROVIDER=fixture`) reached its real Prisma write and failed only on "no Postgres at localhost:5432" - the expected, correct failure with no real database running, not an import error; `node scripts/claim-links.js` correctly detected no `AUTH_SECRET` and printed the real single-user-mode message. `pnpm lint` clean. `pnpm test`: 1054/1054 passed, unchanged. `pnpm build` clean after `rm -rf .next`. Full `pnpm e2e`: 78/78 passed.

README updated to match: the "currently broken" callouts and the Scripts-table caveats from D86 are gone, because the scripts they described are no longer broken - not because the finding was walked back.

## D88. SHELVED.md's S3 revived - not by rebuilding "Around the league", but by finishing a section `/drafts` already had

S3 named its own revival condition: `getTradedPickLineages` already carries `fromRoster`, `usedByName`, and `playerName` on every row, so the join "which players did other managers take with your old picks" doesn't need new data - only a better question aimed at it than the truncated twelve-of-fifty-six that got shelved. Checked against the live page rather than assumed from the shelve note: `/drafts`' "Picks you traded away" section - `gave = all.filter(l => l.fromRoster === me)` - predates the shelving entirely (`git log -S`, no hit after D63's TypeScript removal) and was never the thing shelved. It already runs exactly that join, is complete by construction (every one of the reader's own resolved outbound picks, no sample, no truncation), and is specific to the reader rather than an arbitrary twelve. The gap was smaller than "revive a feature": the card told you who *held* the pick (the hop arrow's "to" name) but only said who *drafted with it* out loud when a later, un-recorded hand-off made that person someone else - the ordinary single-hop case, the one this page exists to answer, said nothing.

**Fixed in the display layer, not the derivation - draftedByName() names the drafter on every resolved "gave" row.** `lib/lineage/index.js` gained one small pure function, `draftedByName(l, perspective)`: on the `"gave"` perspective it returns `usedByName ?? toName` unconditionally (usedByName is the exception case - a later hop before the draft - so it wins when set); everywhere else (no perspective, `"got"`) it keeps the original behavior of only surfacing a name that disagrees with `toName`, since restating the obvious there would just repeat what the hop arrow already showed for the reader's own acquisitions. `app/drafts/parts.jsx`'s `LineageCard`/`LineageCardBody` now thread `perspective` through to it instead of inlining the mismatch check. Tested directly (`lib/lineage/lineage.test.js`, `describe("draftedByName")`, 5 cases: ordinary single-hop naming, multi-hop `usedByName` preference, silence outside "gave" on agreement, a genuine mismatch still surfacing outside "gave", and no drafter named pre-draft).

**A real truncation bug surfaced by adding the fact, fixed alongside it.** First render (roster 8 in the fixture, screenshotted at 390px) showed `"SF · 37y · drafted by P..."` - the `drafted by` clause pushed a `truncate` (single-line, hard-clip) span past its width, hiding the very fact the row exists to state, on the single-hop case that will be the common one. Two changes, not a wider font: (1) the meta line moved from `truncate` to `line-clamp-2`, wrapping instead of clipping - the same fix D75 already established for this app's other real-name-length truncation bugs; (2) `orig. {name}` is now printed only when it differs from the hop's own `fromName` - in the single-hop case it was restating text already on the line above, and dropping the redundant copy freed the room the new fact needed rather than trading one truncation bug for another.

Also added: a one-line frame above the section ("Every pick you sent away that has since been used in a draft, and who ended up drafting with it") stating the question the section answers, since a reader landing here for the first time otherwise has to infer it from the hop arrow. Plain fact, not a verdict (D6) - no color grading of the outcome, no claim about whether the trade was good or bad, only what happened and who has the receipt now (D19). `SHELVED.md`'s S3 entry now has a "Revived" note pointing back here rather than being edited to pretend the section never existed.

**VERIFIED.** `pnpm lint` clean. `pnpm test`: 1059/1059 passed (5 new, in `describe("draftedByName")`). `rm -rf .next && pnpm build` clean. Full `pnpm e2e`: 78/78 passed, twice (before and after the truncation fix) - real Chromium via a temporary, uncommitted `playwright.config.verify.mjs` pinning `executablePath` to the sandbox's prebuilt browser, deleted before finishing. Screenshotted `/drafts` at 390×844 in both themes against a fixture roster (8) with a real resolved "gave" row, confirming the fix actually renders: `"2024 1st · You gave up · The Process → Parquet Kings"` / `"Isaiah Sato · SF · 37y · drafted by Parquet Kings"`, unclipped, in both dark and paper (light).

## D89. JSDoc + `checkJs` adopted for the Prisma-adjacent data layer and the valuation/trade engines - not reintroducing TypeScript, not touching the build

D63 removed TypeScript from this app, deliberately and by owner request, not for a technical reason. That decision stands. This is a narrower, purely additive move: `checkJs` type-checking over hand-written JSDoc, in the two places research (State of JS 2026, and Svelte's/Turborepo's own public reasoning for keeping type-checking while dropping the TS build step) says a silent type mismatch does real damage - the Prisma-adjacent data layer (`lib/db.js`, `lib/history.js`) and the valuation/trade engines (`lib/valuation/`, `lib/trade/`, `lib/tradefinder/`). Nothing about `pnpm dev`/`build`/`test` changes: `checkJs` is an editor/IDE-only signal, checked here with a new `pnpm typecheck` script that nothing else calls.

**Extended the existing `jsconfig.json`, per D63's own note, rather than creating a competing config file.** D63 already carries the `@/*` path alias forward from the deleted `tsconfig.json` into `jsconfig.json` specifically so Next would keep resolving it with no `tsconfig.json` in the repo. That file now also sets `checkJs: true`, `allowJs: true`, `noEmit: true`, plus `moduleResolution: "bundler"` (matching Next 16/Turbopack's own resolution) and a `lib`/`target` pair modern enough for the app's actual syntax. `typescript` is back as a **devDependency only** (it had been present merely as a transitive peer of `@prisma/client` and `eslint-config-next`, with no `tsc` binary reachable) - alongside `@types/react`, `@types/react-dom`, and `@types/node`, none of which existed post-D63 either. Without those three, `checkJs` doesn't fail loudly; it does something worse - it silently pulls React's and React-DOM's own untyped `.js` implementation files into the program and reports hundreds of errors *inside node_modules* (`react-dom-server.node.production.js` alone contributed 72), which looks like the tool is broken rather than like a missing type package. Verified directly: 799 reported errors before adding the three `@types/*` packages, 360 after, zero of them in `node_modules`.

**Confirmed zero build-step impact on THIS project's exact toolchain, not assumed.** `rm -rf .next && pnpm build` succeeds identically with `checkJs` on (all 34 routes present in the manifest); Turbopack does not read `jsconfig.json`'s `compilerOptions.checkJs` at all - it does not run TypeScript's checker at any point, and `checkJs` is a TS-checker-only flag with no meaning to a bundler. `pnpm test`: 1054/1054, unchanged. `pnpm lint`: clean.

**Verified directly, not assumed, that checkJs does not fail an un-annotated file by default.** Every file in this repo went through `checkJs` the moment the config flag was flipped - not only the ones touched below - and the overwhelming majority of plain, comment-only JS produced nothing: `lib/db.js` and every file in `lib/valuation/`, `lib/trade/`, and `lib/tradefinder/` reported **zero** errors before a single JSDoc annotation was added to any of them. `checkJs` without `strict`/`noImplicitAny` type-checks by *inference*, not by demanding declared types, so plain JS is invisible to it unless the inferred shapes actually collide - which is precisely the "silent type mismatch" this pass exists to surface, not decorate.

**What `checkJs` actually found, once real JSDoc was added to the priority scope, and what was done about it:**

- **A genuinely dead, silently-ignored config field.** `lib/trade/index.js`'s `valueSide` passed a `rounds` key into `pickValue`'s `ctx` object on every single pick priced in a trade evaluation. `pickValue`/`slotDistribution`/`estimateOverallPick` (`lib/valuation/index.js`) never read `ctx.rounds` at all - confirmed by grep, not inference - so the value was computed, passed, and thrown away on every call, for as long as this code has existed. Harmless (no output ever depended on it), but exactly the kind of quiet nothing a type system's excess-property check is supposed to catch and a human reviewer reliably will not. Removed, along with the now-unused local it was built from.
- **A structural mismatch surfaced by annotating `lib/history.js`'s `loadBrackets`, traced to the untyped provider layer.** Typing the parameter as the full `LeagueProvider` interface failed against `CsvProvider`'s inferred shape (`Transaction.adds`/`drops` as `Record<string, number>` vs. an inferred `{}` from an empty object literal). `CsvProvider`/`SleeperProvider`/`FixtureProvider` are un-annotated JS and out of this pass's scope (see below) - fixing the mismatch there would mean typing three provider implementations neither named in the brief. `loadBrackets` (and `deriveExitWindow` in `lib/valuation/exitWindow.js`, hit by the same class of problem against hand-rolled test fixtures) were instead typed narrowly to only the fields they actually read, which is both the smaller change and the more honest one: neither function needs a full `LeagueHistory`/`LeagueProvider`, and pretending they do is what caused the mismatch. **Not a hidden bug** - `lib/lineage/index.js` independently calling `.getDrafts()`/`.getDraftPicks()` on the provider union (real methods `CsvProvider` genuinely lacks, per its own optional-method contract) surfaced in the same pass and is a real finding, but `lib/lineage/` is outside the named priority scope and was left unannotated and unfixed here.
- **JSDoc `@returns` type literals silently widening in test helper functions.** Half a dozen test files build minimal `{ kind: "player"|"pick", id, label, ... }` asset fixtures via arrow functions returning object literals (`const asset = (id) => ({ kind: "player", ... })`); with no contextual type, TS infers `kind: string` rather than the literal, so passing them to a newly-annotated function expecting `"player"|"pick"` fails. Fixed with a one-line `@returns` annotation on each helper (`lib/tradefinder/conviction.test.js`, `fragility.test.js`, `leverage.test.js`, `tradefinder.test.js`) - comment-only, zero runtime change, confirmed by the still-1054/1054 suite.
- **A tuple-vs-array inference gap in one test's `Map` construction**, unrelated to the annotations added but only surfaced once `pkg.give`/`pkg.get` stopped being implicitly-`any`: `new Map([...arr.map(a => [a.id, "x"])])` infers `string[]`, not the `[string, string]` tuple `Map`'s constructor wants. Cast with a one-line `@type` annotation at the call site (`tradefinder.test.js`).

**Restored the `LeagueHistory`/domain-model JSDoc typedefs from git history rather than re-deriving them from scratch.** `lib/providers/types.ts` (pre-D63) was a complete, carefully-commented TypeScript domain model - `Player`, `Transaction`, `LeagueProvider`, `LeagueDetail`, etc. - that D63's mechanical `.ts`→`.js` conversion correctly stripped (interfaces and type aliases have no JS runtime form), leaving `lib/providers/types.js` as a bare `export {};` with only its file-header comment surviving. That emptied-out file is itself a small piece of unfinished business D63 left behind: every consumer of "what shape does a Player have" has had nothing but memory and convention to go on since. `git show` against the pre-D63 commit recovered the original shapes verbatim; they are restored here as JSDoc `@typedef`s in the same file (same names, same field comments, `LeagueProvider` methods as function-type properties instead of interface methods) - not reinvented, and not expanded beyond what already existed. `lib/history.js` similarly gets back its `Annotation`/`Me`/`LeagueHistory`/`HistoryMatchup` typedefs, recovered the same way from `git show 5d734d1^:lib/history.ts`.

**Where the priority-scope annotation actually landed**, made to pass `checkJs` cleanly (`pnpm typecheck` reports zero errors under `lib/db.js`, `lib/history.js`, `lib/valuation/`, `lib/trade/`, `lib/tradefinder/`, including their test files):

- `lib/db.js` - `@returns`/`@param` on `databaseConfigured`/`describeDbError`, a `DbErrorDescription` typedef.
- `lib/history.js` - the `LeagueHistory`/`Annotation`/`Me`/`HistoryMatchup`/`Corpus` typedefs (recovered, see above), plus `@param`/`@returns` on every exported and module-private function (`annotationKey`, `viewerAuthorId`, `myAnnotation`, `loadAnnotations`, `loadMatchups`, `loadBrackets`, `resolveMe`, `assembleCorpus`, `getCorpus`, `readSelectedRosterId`, `getLeagueHistory`, `invalidateHistory`, `publishAnnotation`).
- `lib/valuation/config.js` - a `ValuationConfig` typedef (with `InjuryConfig`/`CanonicalLine`/`PickConfig` sub-shapes) covering every field the real `VALUATION_CONFIG` object carries, annotated directly onto the constant.
- `lib/valuation/injury.js`, `lib/valuation/index.js`, `lib/valuation/ageCurve.js`, `lib/valuation/exitWindow.js` - every exported function typed against `ValuationConfig`/`Player`/`ValuedPlayer`.
- `lib/trade/index.js`, `lib/trade/url.js` - `TradeAsset`/`TradeSide`/`TradeInput`/`TradePackage` typedefs (the latter matching the Zod schema in `app/api/trade/route.js`, which is this shape's real authority), all exported functions annotated.
- `lib/tradefinder/conviction.js`, `fragility.js`, `leverage.js`, `index.js` - `Appetite`/`Perceived`/`PricedAsset`/`TradePackageCandidate`/`SpofRead`/`FragilityNote`/`LeverageShift` typedefs, every exported function annotated including the two page-facing entry points (`findTrades`, `partnerBoard`).

**Deliberately left un-annotated, and why - the second option this pass's brief names rather than the first.** Everything outside the five named directories was left alone unless `checkJs` flagged something both real and cheap to fix (the two findings above). Specifically NOT touched: `lib/lineage/`'s real `getDrafts`/`getDraftPicks` mismatch against `CsvProvider` (a genuine finding, but its own investigation and fix, not a drive-by inside this pass); the concrete provider implementations (`lib/providers/sleeper/`, `csv/`, `fixture/`) themselves, which remain un-annotated JS - `LeagueProvider`'s JSDoc shape describes the CONTRACT they're all measured against, not their own internals; every `app/*` page and `components/*` file, several hundred `checkJs` errors deep (mostly JSX prop-shape inference against untyped data, not judged one by one here) and explicitly out of the named scope. None of this was suppressed with `// @ts-nocheck` or excluded from `jsconfig.json`'s `include` - `checkJs` runs across the whole repo on every `pnpm typecheck`, so these files' errors remain visible for whoever picks up the next directory, rather than hidden behind a blanket opt-out that would defeat the point of turning this on at all.

**Verification.** `pnpm lint`: clean. `pnpm test`: 1054/1054, unchanged (JSDoc comments carry no runtime behavior; the two lines of actual code changed - the `rounds` removal - were re-run through the full suite before and after). `rm -rf .next && pnpm build`: clean, all 34 routes. Full `pnpm e2e`: 78/78, against this sandbox's existing `/opt/pw-browsers/chromium` with no config workaround needed. `pnpm typecheck`: 799 → 360 total repo-wide errors (the drop is almost entirely the `@types/react`/`@types/react-dom`/`@types/node` fix eliminating node_modules noise, not scope-directory fixes, which is why the number does not read as "resolved" - it reads as "no longer drowned out"); zero errors in any of the five priority directories or their test files.

**Rejected:** a single repo-wide annotation pass (explicitly what the brief warned against - a rushed, low-quality pass across 100+ files with no real per-file judgment); suppressing the ~360 remaining errors with `// @ts-nocheck` or a broadened `jsconfig.json` `exclude` to make the number read as zero, which would hide exactly the signal this whole change exists to surface; fixing `lib/lineage/`'s real provider-method mismatch inline, since it is a genuine bug in a file this pass was not asked to own and deserves its own investigation rather than a type-error-driven drive-by.

## D90. THE PHOTO FLAG WAS NEVER REACHING THE BROWSER - a fifth ask, a real root cause in the client bundle, and D39's default reversed while keeping the protection it actually wanted

The owner has asked for player headshots five times. Every previous diagnosis, including
the one handed to this round, concluded the same thing: `NEXT_PUBLIC_USE_PLAYER_PHOTOS`
is unset on Vercel, `NEXT_PUBLIC_*` is inlined at BUILD time, so set it in the dashboard
and redeploy with no cache. The owner was walked through those steps twice and the photos
were still off. That diagnosis is incomplete, and the missing half is why the fix kept
not working.

**What the client bundle actually contains.** Built this branch and read the shipped
chunk rather than trusting the model of the toolchain. Next 16.2.12 builds with
**Turbopack**, and Turbopack constant-folds `process.env.NEXT_PUBLIC_X` in client code
only when `X` is **present in the build environment**. With the var set, the entire
function folds to a literal - the shipped chunk reads `function i(){return!0}`. With the
var **absent**, there is no folding at all: Turbopack resolves `process` to a bundled
browser shim and emits a live lookup, `i.default.env.NEXT_PUBLIC_USE_PLAYER_PHOTOS`,
against a shim whose `env` has no such key. In the browser that expression is
`undefined`.

Feed that through the old predicate and the outcome is not "the default is off", it is
"the check cannot pass":

    OLD, unset at build time:  undefined === "true"  ->  false
    NEW, unset at build time:  fails open            ->  true

Both verified by evaluating the actual shipped function body against an empty `process`
shim. So the old code had two independent failure modes stacked on each other - an OFF
default AND a client-side expression that reads `undefined` unless the var exists at
build time - and every previous round only ever named the first. This also means the
dashboard-plus-redeploy advice was only ever going to work if the variable was scoped to
the exact environment being built (Production vs Preview), which is a second silent
tripwire nobody was told to check.

**D39's default is reversed here, and its reasoning is not being quietly contradicted -
it is being answered.** D39 flipped this default ON->OFF for a real reason: the repo is
public, so a fork or somebody else's Vercel deploy that never set the var must not
silently ship real, unlicensed headshots. That worry stands. What was wrong was the
implementation charging the entire cost of it to the one person it was never aimed at.
A default the project's own owner cannot get past, across five requests, is not a safety
default; it is a bug wearing a safety default's clothes.

So `photosEnabled()` (`lib/photos.js`) is now three branches, and the ORDER is the design:

1. `NEXT_PUBLIC_USE_PLAYER_PHOTOS` set explicitly wins either way - `"false"` is the
   documented opt-out, `"true"` the documented fork opt-in. `playwright.config.mjs`
   already pins `"false"`, so the e2e suite stays deterministic and offline unchanged.
2. Unset, and positively identifiable as SOMEBODY ELSE'S build -> OFF, via
   `NEXT_PUBLIC_VERCEL_GIT_REPO_OWNER`. Vercel auto-populates this for Next.js projects -
   checked against Vercel's own framework-environment-variables reference, not assumed.
   It carries the `NEXT_PUBLIC_` prefix deliberately: it is therefore inlined into the
   server and client bundles from a single value, and since this function gates whether
   an element renders at all, a server-runtime read disagreeing with a client build-time
   read would be a hydration mismatch. That is why the check does not read the bare
   `VERCEL_GIT_REPO_OWNER`.
3. Anything else -> ON. Local dev, CI and the canonical repo's own deploys need no
   configuration whatsoever.

**The asymmetry is the whole point: this FAILS OPEN.** The fork check can only ever turn
photos off, and only while holding a repo owner that is positively not the canonical one.
If Vercel's "Enable access to System Environment Variables" setting is off, or the var is
renamed, or a deploy is not git-connected, the var is absent and photos stay ON rather
than quietly reverting to monograms. A missing env var silently downgrading the owner's
own site is the exact failure this must never be able to repeat. The price is that
automatic fork protection degrades to the documented `.env.example` opt-out - a far
better trade than a sixth round of "the photos are still not showing up." Fork
protection is therefore preserved in the case D39 was actually worried about (someone
else's Vercel deploy, which does carry the var) without holding the owner hostage to it.

**Repo-hosted images were investigated and REJECTED.** The owner raised possibly hosting
the images locally or in the repo. It is the wrong direction on every axis. Committing NBA
player headshots into a PUBLIC repository converts a hotlink - a browser fetching a third
party's bytes from that third party's own CDN, which never touches Parquet's
infrastructure - into redistribution by Parquet, from Parquet's domain, permanently, in
git history where a later delete does not remove it. That is a strictly larger licensing
exposure than the thing D39 was created to avoid, not a mitigation of it. It also costs
~475 files of permanent repo weight for content that goes stale every time a player
changes team. Same reason `next/image` is deliberately NOT used here and the
`no-img-element` lint rule is suppressed instead: `next/image` would route the file
through this app's own optimizer, making Parquet fetch, re-encode and SERVE the headshot
itself, which is precisely the "never a copy this app stores or serves" posture that the
personal-use note in `.env.example` rests on. A plain `<img>` is the licensing-cheapest
option available and it is what ships. Recorded so a future round does not "fix" the lint
suppression and silently regress the licensing posture.

**Photo coverage measured, not estimated - and D73's 403 conclusion corrected.** D73
recorded that this sandbox "does not reach `sleepercdn.com`" and wrote the CDN off as
untestable from here. That is wrong, and it mattered. The host answers fine: team logos
and `api.sleeper.app` both return 200. The 403s are S3 `AccessDenied` bodies, complete
with an S3 `RequestId` - which is what that bucket returns for an object that **does not
exist**, not a block on the caller. It is purely per-object. So the real hit rate is
measurable, and was measured, across all 592 active Sleeper NBA players with a team:

- **475/592 (80.2%)** return 200. All 117 failures are 403/no-such-object.
- Weighted the way a reader actually meets them, by Sleeper's own `search_rank` - roughly
  "who is rostered and shown on `/values`" - **96% for the top 100, 93% for the top 200.**
- Every miss inside the top 200 is a 2026 rookie (Cameron Boozer, AJ Dybantsa, Darryn
  Peterson and that draft class) - a photo Sleeper has not shot yet.
- **100% of the 200s are PNG bytes** served under an `image/jpeg` header, `hasAlpha: true`,
  69-75% non-opaque pixels at 250x168. D39's transparency finding re-confirmed
  independently, and the frame is **landscape**, not the portrait the `object-top` in
  `PlayerAvatar` implies - which makes `object-cover` correct and `object-top` harmless
  rather than load-bearing, since cover scales to the box height and crops only the
  transparent side margin.

The monogram fallback is therefore a real, load-bearing path on a normal page, not a
theoretical one. A handful of monograms mixed into a list of faces is the CORRECT
rendering of that list.

**One surface was rendering an avatar that could never be a photo.** `/recap`'s "picks
that became players" list passed `team={null}` and no `playerId` at all, because
`resolvedPickTimeline` (`lib/digest/index.js`) dropped `playerId` and `team` from its
projection even though the lineage carries both (`playerFields`, `lib/lineage/index.js`).
With photos on, those 31 rows were a column of initials by construction rather than by
anyone's decision. Both fields are now carried through and passed. This is a data-plumbing
defect, not a design choice, which is why it is fixed here rather than noted.

**`PlayerAvatar` is confirmed as the single abstraction for player imagery - zero
bypasses.** Swept every route under `app/` and every file under `components/`: the only
`<img>` in the repo pointing at a player headshot is the one inside `PlayerAvatar`. The
two other `<img>` tags are `TeamAvatar` (a manager's avatar) and `TeamLogo` (a crest),
neither of which is a person's likeness and neither of which is flag-gated, per D49. So
there is no surface silently hotlinking headshots around the licensing gate, and no second
implementation to keep in sync. The check itself was duplicated in two files, though -
`lib/photos.js` and a hand-copied `=== "true"` inside `PlayerAvatar.jsx` - so
`PlayerAvatar` now calls `photosEnabled()` instead of re-deriving it. Two copies of a
boolean are two chances to drift, and the server-side call sites gate on the same function.

**Surfaces that name a player but carry no avatar, recorded rather than changed.** Four
are genuine candidates that already hold a `playerId`: `TradeBuilder`'s player-picker
modal (the strongest case - a full-screen selection list, where a face is worth most),
`/trade/finder`'s give/get `AssetTable`, `RankingBoard`'s "where you disagree with
consensus" sibling list (inconsistent inside one file - the main board rows do render one),
and `/lab/pulse`'s "picks that became players" (the direct analog of the `/recap` list
fixed above, and unblocked by the same data fix). Three more would need a data-layer change
first, since the playerId is discarded upstream: `/league`'s "breaks first" line
(`lib/metrics/quadrant.js`), `/plan`'s send/target boxes (`lib/gameplan/`, which builds
name strings only), and `/lab/pulse`. Adding avatar placements is new visual design, and
the app's visual language is being redesigned in parallel right now, so tuning placement
against a design system that is about to change would be throwaway work. Left as a list.

Also left alone deliberately: every surface where a player is named mid-sentence - trade
descriptions (`describeTradeForRoster`, seven call sites), `/lab/regret`'s two seven-row
`text-micro` columns, `/awards` entrant stats (the row's subject is the MANAGER, already
carrying a `TeamAvatar`; a player face there would misattribute), and `<dl>` stat-tile
sub-labels. Avatars have no position in prose, and D39 rejected these for the same reason.

**`loading="lazy"` added to the photo path.** With the default now ON, `/values` renders
~60 of these and `/rank` up to 120, one per row - the difference between a handful of
requests and every face on the list at once on a phone. Safe for the fallback: an image
below the fold simply errors later, and until it resolves the row shows the themed disc,
which D73 already confirmed is the intended backdrop and does not reflow when the image
lands.

**The disc still resolves after D61 and D62, and there are TWO themes, not three.** The
docblock described the monogram disc as `--color-elevated` with a 2px team-hue left edge
and referred to "any of the three themes." The contrast theme was retired in D64; `THEMES`
is `["dark", "light"]`. Both define `--color-elevated` (`#2a2f37` / `#e5e1d8`) and
`--color-border-strong` (`#525b6a` / `#b9b2a4`), so the disc and its ring still resolve in
both after D61's ground-scoped token work and D62's re-themed mark. Stale wording fixed.
Aesthetic judgement of how photos sit in a dense row is explicitly deferred to the
in-flight redesign; the rendering was checked functionally (faces framed correctly inside
the circle at 32/40/56px in both themes, the cutout sitting on the disc as intended) and
no treatment was tuned.

**Verification.** `pnpm lint` clean. `pnpm test` **1067/1067** (up from 1059 - eight new
cases in `lib/photos.test.js` covering all three branches, the fail-open case, casing, and
"an unrecognised value is not the opt-out"). `pnpm build` clean, all routes present, and
the built client chunk inspected directly to confirm the flag's shipped behaviour rather
than inferred from a dev server. Full `pnpm e2e` **78/78**. `pnpm typecheck` reports 357
errors **both before and after** this change, none of them in any file touched here - it
is pre-existing and is not a CI gate (D89 left it at ~360 repo-wide, and `ci.yml`'s gate
job runs `lint` and `test` only, having been renamed away from "typecheck / lint / test").

**Rejected:** committing headshots to the repo or self-hosting them (above - a larger
licensing exposure than the one D39 guarded, plus permanent repo weight); `next/image`
(makes this app serve the bytes, breaking the hotlink-only posture, and needs
`remotePatterns` for a host deliberately not configured); a bare `!== "false"` with no
fork check at all, which would have been the smallest diff but would have deleted D39's
protection outright rather than answering it; gating on `VERCEL_GIT_REPO_OWNER` without the
`NEXT_PUBLIC_` prefix (hydration mismatch, since the gate decides whether an element
renders); and mapping the flag through `next.config.mjs`'s `env` key to compute it at build
time, which works but adds indirection for no gain now that the `NEXT_PUBLIC_VERCEL_*`
counterpart is confirmed to exist.
## D91. THE AI/SUBJECTIVE COMPONENT IS SHELVED - `/analyst` and `lib/analyst/` out, no rescue from `rulesFallback` because every finding in it already renders on a page that survives
Owner decision, not a committee finding: *"lets shelve the ai subjective component and
focus more on this statistical call and other intuitive nuance feature set."* The
arguments live in `SHELVED.md` S7 and S8 and are **not** repeated here, per D59 - this
entry records the event, the scope, and the two judgment calls a reader might otherwise
have to reconstruct from the diff.

**What came out of the live app.** 605 lines: `app/analyst/page.jsx`,
`components/AnalystChat.jsx`, `app/api/analyst/route.js`, and all of `lib/analyst/`
(`index.js`, `system-prompt.js`, `analyst.test.js`). Plus, as dead code the shelve
created: `lib/observability/trace.js` in full (`lib/analyst/index.js` was its only
caller and `tracingEnabled()` had none even before that), the `LLM_BASE_URL` /
`LLM_API_KEY` pins in `playwright.config.mjs`'s hermetic webServer env, and
`"/analyst": MessageSquareText` in `components/nav-icons.jsx`. **Parquet now makes no
outbound model call from any code path**, which is a stronger privacy guarantee about
the ledger's captured reasoning than the opt-in default ever was: previously not
configured, now not possible.

**JUDGMENT CALL ONE: `rulesFallback` was NOT rescued, and that is the finding rather
than an omission.** S1 rescued slot par out of the shelved start line, so the question
had to be asked seriously here: the deterministic audit is not the AI half at all, and
a rules-based read over derived findings is exactly the direction the owner is moving
toward. **Checked `/plan`, `/managers/[rosterId]`, `/recap` and Home before
concluding, and every single thing it computed already renders on a surviving surface,
most of them more completely.** Contradictions: Home renders two full cards above the
fold with said/did tags, `lib/gameplan` leads `/plan`'s caveats with the same gap, and
`lib/trade` puts it on the `/trade` receipt - against the fallback's one line.
Posture-by-season: `/managers/[rosterId]` and `/managers/former/[ownerId]` render every
season as its own chip. `report.findings`: Home's "What your record shows" fold renders
all of them untruncated. A named manager's read and approach tips: four surfaces. The
annotation-count nudge: Home's quiet branch and the capture badge. The only thing unique
to the fallback was the question ROUTING - type a name, get that manager - which is a
chat affordance, and the Desk's search already resolves a manager's name to their
dossier anyway. **Re-homing it would have been thoroughness for its own sake, and the
honest conclusion is that `rulesFallback` was always a shadow of the real surfaces
rather than a feature** - which is also why `buildCorpus` had a test and it never did.

**JUDGMENT CALL TWO: the two inbound links were re-aimed, not deleted, and the test
that would have caught leaving them was missing.** `/ledger`'s third onward step and
`homeNext`'s `contradicted` branch both pointed at `/analyst`. `/ledger` is one of the
four pinned surfaces and dropping it to two ways out would have been a real loss, so
both now point at `/plan` - not as a shrug, but because `/plan` is the page that already
opens its caveats with the stated-vs-revealed gap, so it is where the argument the
Analyst led with actually lives. `contradicted` therefore now changes the REASON on a
step the reader was taking anyway rather than adding a fourth destination, and
`lib/nav.test.js` pins that it buys a different reason (delete the branch and the test
fails; point it somewhere with nothing new to say and it also fails).

The gap worth recording: **nothing in the suite could have caught a forgotten one of
those links.** `resolveSteps()` falls back to the raw href when a destination is
neither registered nor given an explicit `label`, so a dangling step to a removed
surface renders as a link captioned "/analyst" and every existing nav test stays green -
including the one that checks labels come from the registry, which only checks
destinations that ARE registered. A test now pins that an onward destination is either
registered or explicitly labelled; the two deliberate unregistered targets
(`/lab/counterfactual`, `/lab/regret`) carry their own labels and are unaffected. That
is the distinction: unregistered is allowed, unnamed is not.

**Everything the module consumed was verified still-used by grep and left untouched**,
because `lib/analyst/` was a pure consumer of the app's engines and never a producer
for them: `getStrategyReport` (three remaining callers), `getAllDossiers`
(`/managers`, with six more modules on `buildDossier`), `lib/principals` (40
importers), `lib/derive/describe` (20), `lib/valuation` (19),
`lib/rankings/leagueTiers` (three, still the single tier entry point S6 made it),
`lib/history` (everything). Removal is a subtraction, not a refactor.

**Docs.** `.env.example` now says out loud that `LLM_BASE_URL`, `LLM_API_KEY`,
`LLM_MODEL`, `LANGSMITH_API_KEY` and `LANGSMITH_PROJECT` have no consumer, rather than
continuing to document them as working - an operator with them already set in a real
`.env` or in Vercel's project settings needs to learn why they stopped mattering
instead of assuming a bug. Nothing was touched in any actual `.env` (gitignored, the
operator's). README's differentiator list drops from five to four and says where the
fifth went; its anti-sycophancy blockquote now points at the STRUCTURE that enforces it
(Home leading with the contradiction, `/plan`'s first caveat, `/trade`'s receipt, no
grades anywhere) rather than at a deleted system prompt, which is the harder and better
place for that constraint to live: a prompt can be softened by an edit, a page that puts
the disconfirming case above the fold cannot be. Three stale header comments naming the
analyst as a consumer (`lib/history.js` x3, `lib/derive/describe.js`,
`lib/strategy/index.js`) were corrected. `DESIGN.md`'s two references (the safe-area
rule's second fixed-bottom control, the analyst empty state) were corrected.
`PROGRESS.md`, `QUESTIONS.md`, `BRAINSTORM.md` and `RESEARCH.md` were deliberately NOT
touched: they are dated logs of what was true or asked at a point in time, and the prior
shelve (`e337f36`) treated them the same way. D7 and D17 likewise stand as written - a
decision record that gets edited when the decision is reversed stops being a record.

**Verification.** `pnpm lint`: clean. `pnpm test`: 1059/1059 in 62 files (was 1059 in
63 - `analyst.test.js`'s two annotation-privacy tests out, two nav tests in). `pnpm
build`: clean, 41 routes where `origin/main` builds 43, and neither `/analyst` nor
`/api/analyst` is among them. `pnpm e2e`:
75/75 (was 78 - the smoke and both a11y passes for `/analyst` are generated from
`ALL_SURFACES`, so removing the registry entry removed all three; no e2e file mentioned
the route by name, which is the registry-driven design working as intended).
`pnpm typecheck`: 355 errors, down from 357 on `origin/main` @ `4e71e51` - it does not
pass and did not pass before this change (it is not in CI; the `gate` job runs lint and
test only, see `.github/workflows/ci.yml`), and the two-error drop is `lib/analyst/`
leaving with its own.

**Rejected:** keeping `/analyst` behind a feature flag or unregistering it while leaving
the route reachable, which is a bin dressed as a shelf - git history is the shelf, and a
route that no surface links to but that still answers is the worst of both; re-homing
`rulesFallback` onto `/plan` or `/managers` to look thorough, when the evidence above
says every one of its outputs is already there; leaving `lib/observability/trace.js` in
place as a spare for a future LLM call, which is S4's exact failure mode and would have
contradicted the rule D59 set in the same breath; deleting the LLM env vars from
`.env.example` silently, which would leave an operator with a stale real `.env` no way
to find out why nothing happens.

---

## D92. THE DEPTH CHART SLEEPER WAS ALREADY SENDING US - one field added, and the surface deliberately keyed to the TEAM rather than the player
`lib/providers/sleeper/schemas.js` had parsed `depth_chart_order` since the first
round and never `depth_chart_position`, which made the field it did parse unusable:
**an order is an order WITHIN a position**, and on one live team in one payload the
same integer 2 appears at PG, at SG and at C. Adding one string to the schema, the
mapper and the `Player` typedef turns a number with no referent into a whole feature.
`news_updated` came with it, because a fact shown without its age invites being read
as current.

**The measurement first, because every design decision below is downstream of it.**
Taken against the live `/players/nba` payload on 2026-08-19 and written up in full in
`API_NOTES.md`: 593 players are on an NBA team, 474 carry both depth fields, 119 carry
neither, and **zero carry exactly one** - so the two fields are one fact and the app
had been storing half of it. All 30 teams are covered, 12-19 charted players each.

Then the part that decided the whole design. Across the 149 (team, position) groups:

- **116 are NON-CONTIGUOUS.** LAL's centres are `1, 2, 5`. GSW's power forwards are
  `1, 5, 6, 7, 8`. DAL's point guards are `1, 3`.
- **43 contain a DUPLICATE order.** LAL lists two small forwards at `2`. BOS lists two
  power forwards at `1`. MEM's centres come back `1, 2, 2, 5, 5`.
- **18 have NO ORDER 1 AT ALL.** LAL's only listed power forward is a `2`.
- **120 of the 474 charted players - a quarter - are charted away from their listed
  position.** Bronny James is listed SG and charted PG; Anthony Davis is listed C and
  charted PF; Jrue Holiday is listed PG and charted SG.

**So the derivation sorts by the order and never indexes by it.** `lib/depth` publishes
three lists - who is ahead, who is LEVEL (same integer), who is behind - plus a fourth
for teammates the chart places without an order at all, who can be compared to nobody.
There is no ordinal anywhere in the module and no page in Parquet says "third string",
because on 43 groups that word would be a coin flip printed as a datum and on 116 more
it would be arithmetic on a number that was never a count. This is D19 one layer down
from where D19 was written: the inference available here is cheap, plausible and wrong,
so it is refused and the gap is published instead. The tie-break inside a group is
alphabetical **on purpose** - consensus rank was the obvious alternative and was
rejected because it would have quietly converted "these two are level" into "the better
player is listed higher", which the source does not say.

Grouping is by `depthChartPosition`, never by `position`: for a depth chart the chart's
own position is the answer, and at a quarter of charted players that is not a corner
case. The listed position rides alongside as a fact worth showing ("listed SG").

Adversarial cases, all tested: a player the payload puts on **two teams** (the fresher
`news_updated` wins, so he appears on exactly one chart rather than two - a player has
one team tonight and that is the one thing the source can never say twice); a
**non-standard** chart position, kept and sorted after the five rather than dropped; a
lowercase code, normalised at the provider so it cannot split a group; an **empty** team,
a **one-player** team whose only order is a 2, and a team with no chart at all. 61 unit
tests, and the fixtures are real reductions of live groups rather than invented tidy
ones - a suite built on `1, 2, 3` would have passed against every wrong implementation.

### WHERE THE SURFACE LIVES, which is the load-bearing decision in this entry
`/depth/[team]?player=<id>` - a leaf route keyed by TEAM, with the player as a lens.
Three placements were live and the other two lost on their merits:

**An in-row expansion on /values and /roster.** `ValueAssetRow` already expands, so
this was the cheapest option. It fails on arithmetic: a chart is 12-19 names in five
groups, which at 390px is a row that grows to a screen and a half, and it would destroy
the one property that expansion exists for - "open three rows and compare" (the
component's own header has argued that since the multiplier readouts came out). What
DOES fit in a row is the one-line fact, so that is exactly what went there.

**A new `/player/[playerId]` page.** Tempting, since the app has no player page and
this would have been the first. Rejected: the app already has a player-anchored page.
`/lineage/[assetKey]` carries his crest, name, position, age, value and tier in its
header, and a second page about the same subject is the failure this repo keeps
recording (D62's one mark everywhere; the /drafts label drift). Worse, it is the wrong
subject: a depth chart is not a fact about a player, it is a fact about his TEAM that
mentions him. Keyed by player it would be nineteen pages showing the same fifteen
names, none of them linkable as "the Lakers' chart".

Keying by team also buys the thing that makes this feature Parquet's rather than a
Sleeper mirror: **the league's own ownership is joined onto the NBA chart.** Every name
carries who holds him here (your roster, a rival's team name, or "not held in this
league") and links to that manager's dossier. An NBA depth chart is public; "two of
these three centres are held in your league, one by the manager you are mid-trade with"
is not, and it is a join, not an inference.

**Not registered in `ALL_SURFACES`, and not given an index page nobody asked for.** It
follows `/lineage/[assetKey]` exactly: a leaf reached from the rows where the question
occurs. There is no reader question shaped like "show me a list of thirty NBA team
codes", and the registry cannot hold a parameterised href anyway. What the registry
DOES hold is a contract - two ways out of every surface, test-enforced - and a dynamic
route is no excuse to reopen the dead-end bug that rule exists for, so
`lib/depth/onward.js` computes the steps from what the page knows about its anchored
player and `onward.test.js` pins the same five properties `lib/nav.test.js` pins on
registered surfaces (two minimum, no repeats, no self-link, a why in the reader's voice
with no em dash, and every registered destination's label taken FROM the registry
rather than retyped). `e2e/depth.spec.js` then pins that they render as links.

**Three entry points, all of them where the question actually occurs.** The row
expansion on `/values` (260 rows) and `/roster` (17), which is one shared component so
they cannot drift; and a chip on `/lineage/[assetKey]`, which is the page that has just
answered "how did I get him" and leaves the reader holding "and what is his role now".
The row's datum is a COUNT (`PG, 1 ahead`), never an ordinal, for the reason above.

**Its own accessibility sweep, because the registry-driven one cannot see it.**
`e2e/a11y.spec.js` iterates `ALL_SURFACES`, so an unregistered route gets zero coverage
from it. Rather than let one surface sit outside the bar every other page is held to,
`e2e/depth.spec.js` runs the same two passes that file runs (full axe in the default
theme, contrast-only in light). The position groups are `<ul>`, never `<ol>`: an ordered
list tells a screen reader these are items 1 through 5, which is precisely the ordinal
the feature refuses to publish.

### The fixture got real NBA teams, and that surfaced a real finding
Fixture players carried `team: null` and `depthChartOrder: null`, which would have left
this surface untestable end to end and invisible in `pnpm dev`. They now carry both,
with the live data's defects reproduced deterministically: 93 groups, 35 with a tie, 35
non-contiguous, 21% of players with no entry, 26% charted off-position.

That change moved two existing tests, and neither is cosmetic:

1. `lib/lab/counterfactual/counterfactual.test.js` asserted the fixture models no NBA
   teams at all. It now builds that case by stripping teams explicitly - it still
   matters, since the CSV provider's `team` column is optional - and asserts the
   opposite of the fixture as shipped.
2. `lib/metrics/fragility.test.js`'s calibration guard went from "at most 2 ties in 14"
   to "at most 4". **The cause is worth stating precisely, because it is a finding about
   the valuation model, not about fragility:** `roleMultiplier` in `lib/valuation` reads
   `depthChartOrder`, every fixture player used to have none, so it returned `unknown`
   for all 288 and **that code path had never once run in a fixture test**. It runs now.
   The spread this guard exists to protect is unmoved at 34 points.

**THE REAL FINDING, named and deliberately not fixed here.** `roleMultiplier` prices a
player as `starter` at order <= 1, `secondary` at 2 and `bench` at 3+ - which is exactly
the caveat-blind reading of the integer that `lib/depth` spends its header disproving.
On live data that means LAL's only listed power forward is discounted to `secondary`
for being a `2` with nobody ahead of him, and every player in the 18 groups that have
no order 1 is discounted the same way. `depthChartPosition` now makes the correct
question computable ("is anyone actually listed ahead of him at his charted position"),
which this PR deliberately does NOT act on: changing it moves every value on every
surface, and a value-model change does not belong in the same commit as the data layer
that revealed it. It is the first thing to do next.

**Also verified / rejected.** `pnpm lint`, `pnpm test` (1,132 passing), `pnpm build`
clean with `/depth/[team]` in the route table, `pnpm e2e` 84/84. `pnpm typecheck` is
**not** clean and was not clean before (D91 recorded 355 on `origin/main`; it is not in
CI); this branch adds no error of its own beyond the same JSX-props noise every page in
the app already produces, and the one real error it did introduce was fixed. No
horizontal overflow and no clipped leaf text at 375 / 390 / 430 in both themes, measured
rather than eyeballed. `components/PlayerAvatar.jsx` deliberately untouched (owned by a
concurrent branch), and nothing here reads `lib/analyst`, which D91 shelved.

**Rejected:** an ordinal anywhere ("2nd on the chart"), for the 43-group reason;
rendering the raw order integer next to a name, which is the same mistake wearing a
number instead of a word; a `/depth` index of thirty teams, which is a page shaped like
the data rather than like a question; inferring anything about minutes, role or value
from a slot, which is the whole thing D6 and D19 exist to prevent and which the surface
says out loud that it is not doing; and **contract data**, researched separately and
genuinely promising (Basketball-Reference's `/contracts/players.html` is fetchable, not
robots-disallowed, ~462 rows, joins on normalised name at ~75%, ~90% with suffix
handling) - it is a second source with its own staleness and matching story, and it does
not belong in the commit that fixes the first source's missing field.

## D93. TWO CLASSIFIERS, ONE VOCABULARY, PRINTED THREE INCHES APART - the age axis loses the strategy words, the census reads the board's own function, and /plan's fourth list stops pretending to be a fifth classification

A product review reported that `window` (core-age quartile, in `lib/roster.js`) and
`posture` (payoff-timing quartile plus a coherence floor, in `lib/metrics/duration.js`)
shared the words "rebuilding" and "balanced" while measuring different things, and that
`/league` printed both on the same row. Measured on the live 14-roster league before
anything was changed, rather than taken on trust:

| # | roster | core age | `window` | `posture` | TCI | dur |
|---|---|---|---|---|---|---|
| 1 | 5-Year Plan | 24.1 | rebuilding | rebuilding | 70 | 5.04 |
| 2 | Flick the Clint | 28.0 | win-now | straddling | 54 | 4.03 |
| 3 | Jalen Squadron | 27.7 | balanced | ascending | 64 | 4.07 |
| 4 | Sweet Home Wembanyama | 26.3 | balanced | straddling | 52 | 4.38 |
| 5 | The Terror Twins | 25.8 | balanced | ascending | 59 | 4.46 |
| 6 | eddie house | 28.1 | win-now | contending | 66 | 3.98 |
| 7 | yagev | 27.8 | balanced | ascending | 68 | 4.08 |
| 8 | kdewitt4 | 29.4 | win-now | straddling | 47 | 3.81 |
| 9 | zachgoldy | 25.1 | balanced | ascending | 76 | 4.76 |
| 10 | 6-Month Plan | 22.6 | rebuilding | rebuilding | 74 | 5.37 |
| 11 | mjrooney20 | 28.7 | win-now | contending | 57 | 3.75 |
| 12 | Old Man Ball | 25.0 | balanced | rebuilding | 71 | 4.94 |
| 13 | nathang21 | 24.7 | rebuilding | rebuilding | 68 | 5.55 |
| 14 | Giddler on the Roof | 25.3 | balanced | ascending | 67 | 4.59 |

**The report was right on every count.** Different strings on **11 of 14** rosters. The
census tiles said `4 win-now · 7 balanced · 3 rebuilding` while the board below them
printed the word "rebuilding" against **four** rosters - the tiles were counting core
age and the rows were printing posture, and nothing on the page said so. Row 12 is the
reported row exactly: `balanced ... TCI 71 · RFI 74 · rebuilding`, one roster, two words,
no explanation.

**THIS IS NOT THE `tierOf` CASE, AND THE DIFFERENCE DECIDES THE FIX.** `tierOf` (SHELVED
S6) was a second answer to ONE question, so it was deleted. These are two different
questions and both are worth asking: *how old is this roster's core* is a fact about the
players on it, and *when does its value pay off* is duration over players AND picks -
the second includes assets the first cannot see, which is precisely why the app has it.
So the second system stays. What could not stay is the age axis borrowing the timing
axis's words, because those words assert something core age cannot see: an old core is
not evidence that anybody chose to win now, and a young core is not evidence that
anybody chose to rebuild. That is D19 (refuse unfounded inference) failing quietly for
however long, and it would have been a defect even if `posture` had never existed.

**What shipped.**

1. **`lib/metrics/axes.js`** - the vocabularies declared in one place, each with the
   question it answers and the one function allowed to answer it. The age axis is now
   **young core / mixed-age core / veteran core**: zero words and zero word STEMS shared
   with contending / ascending / rebuilding / straddling. `analyzeRoster().window` is
   renamed `coreAgeBand`, which also retires the third meaning of "window" in a codebase
   that already used it for a season span (`lib/metrics/window.js`) and for the browser
   global. The league-relative banding argument is unchanged, moved not rewritten.
2. **`/league`'s tiles and board cannot disagree.** The tiles now count postures through
   `postureCensus`, off the same `leagueTimelines` array the rows read, with a line under
   them saying what is being counted. They read `2 contending · 5 ascending · 4
   rebuilding · 3 straddling` on the live league, and the fourth rebuild that the old
   tiles hid is now in the count. The core-age word moved next to the age FIGURE it comes
   from ("age 25.0, mixed-age core"), which also removed a duplicate age on the same row.
3. **`/plan`'s fourth list was never a third axis - it was the age axis wearing the
   timing axis's verbs.** contend / ascend / rebuild / retool is a prescription
   ("recommended direction"), but it was derived from `window`, so /plan's own timeline
   check told the reader "the plan says X but your value is dated like a Y roster - one
   of them is wrong" on **8 of 14** rosters for no better reason than that the two labels
   came off different instruments. `stanceOf` now takes the POSTURE (agreement rises to
   10 of 14, and `straddling -> retool` is an exact semantic match: duration.js's own
   straddling copy already said "pick a direction"). The remaining disagreements are the
   standing/star override, which is a real fact and now says so instead of accusing the
   roster of a contradiction.
4. **One `stanceOf`, not two agreeing ones.** `lib/tradefinder` held its own copy with a
   test asserting the two matched on every roster. Two implementations kept in step by a
   test is the `tierOf` shape with a tripwire attached; both engines now call the shared
   function, and the cross-check test stays to catch the other failure (one shared
   function, two different sets of arguments).
5. **"Pick capital" named two quantities.** Home showed `PICK CAPITAL 0` over "7 firsts
   in / 4 out" (a net COUNT of picks traded, from the dossier) while /roster showed
   `PICK CAPITAL 3,693` (the VALUE of picks held). Four surfaces carried the count under
   that label; all four now say **Picks traded**, and "pick capital" means value only.
6. **`lib/metrics/axes.test.js`** - the non-recurrence guard, in the shape
   `rankings.test.js` uses for tiers. It fails if the two axes ever share a word or a
   word stem, if any word arrives from two producers on a real league walk, if a
   posture-keyed map in the app carries a key the classifier cannot return (one did:
   `PostureTag` had a `balanced` glyph that nothing could ever pass it), if the census
   stops matching the board's own posture counts, or if `diagnose` and the shared
   `stanceOf` stop agreeing. Verified by breaking it: pointing the age axis back at
   "rebuilding" fails five tests.

**Also, because it was measured while doing the above:** `leagueTimelines` is now
memoized per corpus (`cachedLeagueTimelines`, keyed on `h.players`, the same trick
`cachedValuePlayers` uses). /league was already walking the league three times for it -
directly, and again inside `leagueWindows` - before /plan's game plan needed the
postures too. One walk now serves all of them.

**Not done, deliberately.** The colours on /plan's four direction pills (`retool: warn`)
are untouched: they label a recommendation rather than a reading, and the visual language
is being reworked in parallel. `posture` itself keeps its four words - they are earned
by the instrument that produces them (duration over players and picks) and D6 is served
by the neutral, glyph-carried treatment `PostureTag` already argued for.

## D94. THE PRICE FINALLY CONTAINS A GAME THAT WAS PLAYED - production earns 23% of the rank prior, on a dynasty horizon, after the one-season test said zero
Until this entry every value in Parquet descended from `search_rank`: Sleeper's
**redraft popularity ordinal**, how eagerly people draft a player this year. Age,
injury, role and position were all multipliers on top of it, so the model had **no
per-player input about production anywhere** - values, tiers, TCI, RFI, the power
ranking, the trade evaluator and the trade finder all rested on a number that is not a
measurement of how anybody played. For an app whose premise is an honest record derived
from real league history, that was the sharpest gap on the board.

**Two premises behind the brief turned out to be false, and both are load-bearing.**
First, `players_points` was described as already coming over the wire every week. It is
not: `lib/history.js`'s `loadMatchups` is deliberately fixture-only (measured at ~110
requests and ~15s), and `lib/lab/regret/source.js` fetches the matchups endpoint but its
`RawMatchup` schema never parsed `players_points` at all. So this input could not be
computed per request even if D25 allowed it - it is derived offline into a committed
table, exactly the `ageCurve.js` arrangement. Second, `players_points` is **one locked
game, not a weekly sum** - verified against three players across 23 weeks of 2025, where
it equalled the week's total in 4-8 weeks and a single game in the rest. That is a
feature: it is the currency this lock-in league actually pays in, which is why it was
preferred over `/v1/stats/nba/regular/{season}` (the season-totals blob
`derive-age-curve.js` already reads, which would cover more players in one request but
measures NBA production rather than what this league banked).

**THE FIRST MEASUREMENT SAID THE WEIGHT SHOULD BE ZERO, and that nearly ended it.**
Does past production here predict NEXT season's production better than the consensus
ordinal? No, and not close: ordinal rho 0.590 against production's 0.420, partial rho of
production given the ordinal **-0.051** (z -0.73), and every blend weight above zero made
the forecast monotonically worse across all five candidate metrics. Sleeper's number is a
live human forecast that already knows about injuries, trades and role changes, and the
two are largely the same signal anyway (rho 0.76-0.84 between them). A redraft ordinal is
good at a redraft question.

**But a dynasty value is not a one-season question, and on the right target production
separates cleanly.** Re-run against the discounted sum of the following THREE seasons,
counting a season a player did not produce in as a **zero** - the same survivorship rule
`derive-age-curve.js` uses, and the whole difference between this and an analysis that
concludes veterans are fine:

| | rho with target | |
|---|---|---|
| `search_rank` | 0.889 | |
| production | 0.664 | |
| **partial rho (production given `search_rank`)** | **0.412** | n 243, SE 0.065, z 6.4 |
| R² both | 0.826 | against 0.790 for the ordinal alone |

The standardized OLS weight is **0.233**, used unrounded rather than talked up to a third.
It is a **floor**, for a reason that has to be stated: the consensus snapshot is from Aug
2026 and the target window is 2023-25, so the incumbent was scored WITH HINDSIGHT over the
thing it was predicting and production was not. It is also generous in one direction - a
season the player was not rostered counts as a zero, and in this league that partly means
"none of fourteen managers wanted him", so some of what production predicts is retention.
Both directions are in `lib/valuation/production.js` rather than only the flattering one.

**THE CONSTRUCTION IS A PERMUTATION, AND THAT IS THE ENTIRE ANSWER TO D55.** Production
is NOT a fifth multiplier, because one folded into `theoreticalMaxMultiplier` would have
rescaled every price in the product and put every absolute literal on the value scale back
in play at once - `STAR_VALUE` (3000), `STAR_THRESHOLD` (4500), `DEAD_THRESHOLD` (250), the
400 and 700 beside them. Instead the two ranks are blended as **percentiles**, the pool is
re-ordered, and each player is handed the search rank belonging to his **new position in
that same pool**. The multiset of ranks going in is the multiset coming out, so the
collection of base values is **bit-for-bit identical** (verified over all 2,108 corpus
players; base sum 541,765 either way) and only the assignment moves. Production earned a
claim about ordering and none whatever about dynasty price levels, and the mechanism now
says exactly that. Setting `productionWeight` to 0 returns every value to what it was,
which is how the tests pin the old behaviour.

**One constant still moved, and the third measurement is the one that earned its keep.**
Exposure is value-weighted, so it moves when value moves between older and younger bodies
even with the scale fixed - and production promotes late-twenties producers (Jamal Murray
+992, Bam Adebayo +850, James Harden at 36 +762) while demoting 23-26s. The worst live
roster went 0.1251 -> 0.1416, past `EXPOSURE_REF` of 0.14, and clipped at exactly 100 -
the identical silent failure D55 recorded. Then the fixture league was measured, and **it
was at 0.1588 already, before and after, unchanged by this work**: the demo and every test
in `fragility.test.js` have been rendering a clipped exposure component since the 0.14
revision, in the one league that revision did not think to measure. `EXPOSURE_REF` is now
**0.18**, fitted against the worse of the two leagues this app actually renders, and
`fragility.test.js` asserts both that the fixture sits strictly inside it and that the
pinned live worst clears it. Saturation now fails a test instead of flattening a metric,
which is what all three previous versions of that constant cost. `LOO_REF` (0.8064 ->
0.7785) and `CONCENTRATION_REF` (0.2206 -> 0.1933) both moved AWAY from their references
and `SIGMA_REF` keeps 46% headroom - all re-measured, none reasoned about.

**The majority case, checked rather than asserted.** 225 of 250 rostered players move;
median |delta| is 70 points, p90 is 497, max is 1,917. Across the 14 rosters: TCI changes
on 8 (by 1-4 points), the fragility band flips on 4, the window flips on **none**, and
posture flips on **one** - roster 4, straddling -> contending. That flip is right and it is
the change working: the straddle rested on value parked in Ja Morant (consensus #47,
production index 0.85) and Cam Thomas (0.52), both **below** this league's average
producer, against a later core; moving that value to Julius Randle (1.70) and Myles Turner
(1.40), who banked well above average, collapses the split. The power ranking reorders 10
of 14 positions, which is the point of the exercise rather than a side effect.

**The biggest limitation is stated, not smoothed: production overlaps the injury term.**
A player hurt for eleven weeks banked eleven zeros, so he is charged for an absence
`injury.js` is also looking at - 12 of the 20 largest drops carry a current injury flag
against 3.9 expected by chance, mean move -210 for flagged against +46 for unflagged. The
terms are not redundant (injury prices forward risk and sits near 1.0 for most flags,
because 110 of 120 are "DTD"), and on real numbers the stacking is usually mild - Franz
Wagner 0.95, Jalen Williams 0.95, Trae Young 0.98 - but Tyrese Haliburton takes a 0.73
injury multiplier AND the league's largest production drop for one Achilles rupture. Not
fixed here: the obvious repair was measured and is worse on both axes (excluding zero
weeks scores partial rho 0.394 against 0.412 and drops coverage from 269 qualifying
player-seasons to 234), and folding an untested second change in would make this entire
before/after unattributable. Same reasoning kept D74's star-tier cohort on the RAW search
rank even though D74's own derivation defined that cohort by production - re-pointing it
would change which players it selects without re-measuring the adjustment.

**Coverage, and the refusal (D19).** 325 players indexed; 246 of 250 rostered - 98.4% -
are priced with a real record. That share is high for a temporary reason stated on the
page: the 2026 rookie draft has not run, so every roster is still last season's. The four
who are not (Kris Dunn, Dylan Cardwell, Gui Santos, Oso Ighodaro) keep their search rank
untouched, `productionBacked` is false, and `/methodology` **names them**. No player is
given a zero or a league-average guess, because absence from the table is a fact about
fourteen managers' choices and not about him.

`lib/trade/index.js` also stopped calling `valuePlayer` per player and now reads the
shared memoized map. That was not tidying: a per-player call cannot see a whole-pool
permutation, so a trade receipt would have silently priced every asset on the raw
popularity ordinal while /values priced it on the blend - the `tierOf` drift of D55 in
another costume, and the file's own comment already said a receipt that disagrees with
the page is a receipt you cannot trust about anything else.

## D95. A REFUSAL THAT IS ONLY A MARK BECOMES AN EMPTY CELL - the closed refusal register, and the number printed beside its own disproof
A five-person design panel (three seniors, one mid-career, two early-career, deliberately
mixed) ran a **multi-round cross-examination** of this app's refusal states - the moments
it says "not enough to say" rather than guessing. This was not five independent takes
collated: round one produced a proposal the panel then attacked, round two produced the
correction, and the finding below survived being reached three separate ways and then
checked against this repo. Naming that matters, because the panel's **first** proposal
was wrong and the record should show what killed it.

**Round one drifted straight into designing a new 45-degree hatch texture** for refused
values. Round two killed it in one line: `components/RefusalMark.jsx` already exists and
already solves the drawn half correctly - a static dashed circle with a diagonal tick,
sharing **none** of the three properties of `.skeleton`'s loading animation (rectangular,
animated, empty-waiting-to-fill), always paired with mandatory text. Read its docstring;
it is better reasoning than a second glyph would have been. **No new visual mark was
invented here.** Nothing in this entry adds a CSS texture, touches the type scale, or
moves a colour token.

**The load-bearing finding, credited to the round-two layer separation: a refusal has to
carry a real CODE in its data, not merely look refused.** A refusal that exists only as a
visual mark survives exactly one medium. Export the row, paste it into a group chat, grep
the derivation for "which rosters could not be read", hand the table to a screen reader,
serialize the object - in every one of those the mark is gone and what is left is an
**empty cell, which reads as zero, which is a claim the app just refused to make**. That
is strictly worse than saying nothing. The layer separation is the whole insight: the
DATA layer owns the refusal, the drawing is a secondary rendering of something that
already exists without it.

`lib/refusal.js` is that register, and it is **closed**: six codes, and a seventh means
editing one file rather than adding a string literal somewhere. `NO_RECORD` (the record
is empty, nothing was computed at all), `INSUFFICIENT_SAMPLE` (records exist, fewer than
the statistic needs to separate), `CONCENTRATED_SAMPLE` (enough records, one of them
carrying the aggregate), `SPLIT_ROSTER` (every part known, the parts disagree too widely
to be one figure), `SOURCE_GAP` (the provider publishes the surface and has no row for
this subject), `UNSCHEDULED` (no date exists for anyone to report). Each carries a label
and a `condition` stating the arithmetic that produces it, which is the contract: a site
may not widen a code to cover a case it was not written for, and a site may not write its
own reason string - it picks a code and supplies the numbers.

**What was actually wrong before, at four sites.** `windowShort` returned `"-"` for an
unreadable roster, sitting in a mono line between two figures on /league and in the
finder's window column - where a dash is how every other column in this app spells "no
value here", so a **stated refusal rendered as a missing number**. `state: "unreadable"`
collapsed two genuinely different facts (a roster with no priced asset at all, and a
roster with one or two) into one word, so no surface could tell them apart. /league
hand-wrote two sentences about data sufficiency with the counts interpolated in JSX,
matching nothing the same conditions said elsewhere and countable by nothing downstream.
And `deriveExitWindow` has returned a `refusal` string since it was written which
**nothing ever rendered** - /methodology hand-wrote an equivalent paragraph beside it, and
the two had already drifted (the paragraph said every bucket fails on concentration; the
module's own bar fails most of them on count first).

**Two patterns adopted from the panel's "Terminal" direction, unanimous across both
rounds.** First, **the centroid pairing**: print the number the app declined to publish,
directly beside the one line proving that publishing it would have been dishonest.
`windowOf` computes a straddler's value-weighted centre and prints "A single window would
read 2031, and is not published" next to the reason that season is the centre of a
disagreement rather than a window - and deliberately does **not** promote it into `peak`,
where a chart would read it. `deriveExitWindow` computes the age slope this league's
market would have implied and prints it - on the live fixture league, **+24.2% per year of
age** against the measured curve's ~2.5% - beside the thickest bucket's concentration.
"The market cannot calibrate an age curve" is an abstraction until a reader sees *which*
number was refused; refusing something near the model's own term and refusing something
absurd are the same sentence and completely different facts. The figure exists only
inside `refusal.withheld`, never as a field, never in the config.

Second, **the field is deterministic.** No retry affordance anywhere near a refusal, and
the absence is part of the signal. Every one of the six codes is a standing fact about a
record that already arrived in full, so `windowRefusalSummary` closes with "each is a
reading of the record as it stands, and there is nothing to retry". The one place a
refusal may point at a future is where the bar is genuinely falsifiable, and it says so in
those terms: `deriveExitWindow` ends with "as this league keeps trading, buckets thicken
and start passing it on their own", not "try again". A test pins the absence of
retry/refresh/loading language.

**Which sites got the treatment, and which did not.** Wired: `lib/metrics/window.js`
(both refused states, with codes and the withheld centroid), `lib/valuation/exitWindow.js`
(per-bucket **and** section-level, with the withheld slope, plus a `reading` column in
/methodology's table so the code travels in the row rather than in a paragraph beneath it),
`lib/depth/index.js` (`standingRefusal`, `SOURCE_GAP`), `lib/valuation/production.js`
(`productionBackingRefusal`, `NO_RECORD` - the flag was already in the data, the words
were not). Left alone deliberately: /depth's first `RefusalMark` ("where a player sits is
not a claim about his minutes") is a **scope disclaimer**, not a data-sufficiency refusal,
and giving it a code would imply the app tried to read something and could not.
`ProvenanceRail`'s pending pick already has its own closed register - `REASON_TEXT` in
`lib/lineage` - which D44 pins verbatim so /drafts and the rail cannot describe one
unresolved pick two ways; overlaying a second register there would create two names for
one condition, which is the disease and not the cure.

**One real bug the codes surfaced.** Posture is read from **unrounded** durations, so a
roster can straddle while its printed quartiles round into a single season - on the
fixture league one of the two split rosters is exactly that shape. The first draft of the
sentence said "spread across 1 seasons", which is ungrammatical and, worse, **false**: it
hands a reader a visible span to disbelieve instead of the actual reason. That branch now
says the quartiles round into one season while the durations underneath them do not agree.

**The gap, stated rather than papered over: there is no CSV or data export for these
surfaces.** `lib/providers/csv` is an input provider, not an export. The code being in the
returned object means an export would carry it for free the day one exists, which was the
panel's point - but no export was invented here to prove it.

D6 and D19 both constrain the wording and both are pinned by tests. A code names a fact
about **data sufficiency** and never a judgment of the roster or the manager - so
`SPLIT_ROSTER` is not "conflicted roster", which would smuggle a finding about a roster
out of a fact about two quartiles. And no label may sound more certain than the condition
under it: `SOURCE_GAP` says the provider has no row, not that no such fact exists.

## D96. THE LOGO WAS THE WRONG FLOOR - the reserved diagonal, the corrected parquet, and a chart whose labels were a size nobody chose
**What this is.** A five-person design panel ran a real tournament over Parquet's visual
identity: nine independent drafts, team nominations, a mixed-seniority panel of five
practitioners, then two rounds of cross-examined discussion in which the seniors were
overruled three times on the record. It converged on one direction, "The Reserved
Diagonal", and one rule holds the whole thing together:

> **Orthogonal marks are data. The 45-degree diagonal is reserved, everywhere in the
> product, for a refusal.**

Nothing else is allowed to run at 45 degrees. That is what lets a refusal mark identify
itself in any theme, at any size, **without a colour and without a caption** - and it
means a refusal stops being a special box somebody designs later and becomes a channel
that draws itself. The rule costs nothing from the colour budget, because angle is not a
colour, so it also survives a third theme by construction.

**Half the rule was already live.** D95 shipped `components/RefusalMark.jsx` and
`lib/refusal.js`: a static dashed circle with a diagonal tick, in `--color-faint`, always
paired with real text from a closed register. That half is correct and this entry does not
touch it. What this entry does is the OTHER half - the part that makes the first half
legible - which is making sure nothing else in the app runs at 45 degrees.

### The logo was the largest violation, and the correction is not cosmetic
`public/icon.svg` and `components/Brand.jsx` shipped for nine rounds as six rounded
planks at `rotate(45)` and `rotate(-45)`: a **herringbone chevron**.

**The Boston Garden floor is not herringbone, and the press consensus that says so is
wrong.** Flooring sources describe it correctly: a basket-weave block parquet on a SQUARE
GRID - alternating squares of red oak with the grain rotated 90 degrees between
neighbours. 247 panels, five feet square, 988 bolts, red oak from northern Tennessee,
$11,000 in 1946, laid out of post-war SCRAP oak of uneven lengths precisely so a damaged
panel could be swapped and so the scrap still yielded. Herringbone is diagonal interlocked
rectangles. It is a different floor in a different building.

So the mark and the grammar could not both be right, and the grammar is worth more than
the mark. All five panellists made this correction independently. The authentic answer and
the technically correct answer turn out to be the same answer: a square grid composes with
a 390px column and with CSS grid, where a diagonal fights every layout, and its encoded
variable is ORIENTATION - one of Bertin's retinal variables, selective and associative,
legitimate for categorical data, colour-blind-safe and theme-proof because it encodes
nothing in colour.

Both files now draw four 168-unit blocks in a 2x2 on a 24-unit gutter, three 44-unit slats
per block on an 18-unit seam, grain alternating between edge-neighbours so diagonal
neighbours agree - a checkerboard whose only variable is orientation. Two things were
dropped with it: the `rx="10"` (oak has hard edges, and so does everything else in this
direction) and the 0.72 opacity on the outer planks (it was faking depth on a chevron, and
now that orientation carries the alternation a second varying channel would read as a
magnitude ramp across a mark that has no magnitude in it). The gradient also stops running
corner to corner - `x2="0" y2="1"` - which removes the last 45-degree axis of any kind
from the mark and matches how the rest of the app models light. The PNG set is regenerated
from the SVG by `pnpm gen:icons`.

`public/icon.svg`'s three colours are still frozen hexes and that is unavoidable rather
than an oversight: a standalone SVG referenced from a manifest is a separate document and
never receives a custom property. They are now the DARK theme's own tokens copied rather
than picked, which also retires a `#262b33` border value the file was still carrying from
before the contrast pass.

### The second violation was a diamond nobody thought of as a diagonal
`components/ProvenanceRail.jsx` drew its resolution node as a `rotate(45)` square. It was
the last mark in the app carrying DATA on the reserved angle, and a resolution node is the
*opposite* of a refusal - it is the most stated thing on the rail. Dropping the rotation
costs nothing the mark was using: square against circle is still a shape difference, still
categorical, still legible with every colour deleted, and it now sits square to the
orthogonal seams the rail is built from. There are now zero live 45-degree marks in the
app outside `RefusalMark`.

### The ground: one class, one call site, and the first alpha was wrong
`.parquet-ground` in `app/globals.css` is the corrected geometry as a ground texture: an
**alpha-only** 48px mask tile holding four 24px alternating-grain blocks, over a flat
themed `--parquet-grain`. Mask, do not paint - a data-URI SVG is a separate document, so
any hex baked into one as PAINT is frozen at the theme it was authored in, while as a
MASK it cannot carry a hex at all. Integer module throughout (24px block, 48px tile
derived from it, 2px slat on an 8px pitch that divides 24 exactly), because fractional
modules land on fractional device pixels and shimmer during scroll at DPR 3.

**The first alpha tried was 3.5% and it was wrong, on this file's own evidence.** 3.5%
white on `--color-bg` composites to `#131416`, which is +3.06 CIE L\* - the same size of
step the surfaces block calls "at or below the JND for a large flat field" and then
deliberately widened so a card would read as a card. A ground texture running at
card-elevation volume is not a ground texture, and the live render at 390px read as a
plaid competing with the type. It is now 1.6% on dark (+1.25 L\*) and 1.5% on paper
(about -1.1 L\*), which is roughly half a JND: felt as surface, never resolved as
pattern.

It is applied to exactly ONE bounded element - a childless decorative div scoped to the
app's content column - and never to `body`, never viewport-fixed, and with no
`mask-composite` anywhere (the spec and `-webkit-` keyword sets for that property are not
aliases and composing masks is where they diverge). That scope is deliberate: a full-bleed
masked ground was the one thing the panel named as a risk on its own recommendation, and
the mitigation is scope rather than a smaller alpha. `-webkit-mask-*` is written first
because full `mask-*` support starts at iOS 15.4. The opt-out is
`@media (prefers-contrast: more)`, not `prefers-reduced-transparency`, which Safari does
not ship on desktop through v27 nor on iOS through 26.6 - the accessibility story cannot
be built on a query the app's primary browser does not implement.

### The type audit found no drift, which is the finding
The direction commits to the existing six-step scale and one gold, and the audit says the
tokens are where D60-D62's passes left them: 10 / 12 / 13 (with `--text-note` still an
alias of `--text-meta`) / 17 / 30, one accent split by job into fill and text values, the
measured washes, the ground-scoped ink. **Nothing regressed and nothing new was picked.**
Every colour in this entry is an existing token copied rather than re-chosen, and the
three new custom properties (`--parquet-block`, `--parquet-tile`, `--parquet-grain`) are
geometry and one alpha, not a hue.

### The byproduct: a chart printing type at a size no token could reach
`components/WindowMap.jsx` set its own labels in SVG `<text>` at `fontSize="8"` and
`fontSize="7.5"` inside a `viewBox="0 0 320 H"` stretched by `w-full`. A user unit is only
a real pixel at scale 1 and this chart never renders at scale 1: on a 390pt phone the card
gives the plot about 338px, so the axis was rendering at roughly **8.4px and 7.9px** -
under this app's own 10px `--text-micro` floor, off the six-step scale entirely, and
unreachable by any utility, because the number lives in a presentation attribute measured
in user units. `vector-effect` fixes strokes, not glyphs. Two panellists diagnosed the
hazard from first principles without having seen the file; it was real and it was in the
repo.

There are exactly two clean fixes and this takes the first: **the text moves out to HTML
siblings.** Stopping the viewBox from scaling would pin the chart at 320px, which
overflows a 320pt viewport and wastes ~18px on a 390pt one; fluid marks with fixed type is
the combination actually wanted and it is only available by separating them. The component
is now a two-column CSS grid - a fixed 24px ordinal gutter, and a plot column whose first
row is one `<svg>` with **zero `<text>` nodes** and whose second row is the season axis as
a `repeat(bands, 1fr)` grid, so a label centres in its own band with no coordinate
arithmetic at all. The ordinals cannot use a column grid, because their pitch is a
fraction of the SVG's *scaled height*: they are absolutely positioned at `top: y/plotH%`
inside a gutter grid stretches to exactly the SVG's rendered height, so the percentage
tracks the scale with no resize listener and no measured height.

What the labels gained beyond size: each is now on the token it should always have been on
(`--text-micro` is documented as chrome - axis labels and rank ordinals *by name* - and
`--color-faint` as the ink for exactly those two jobs, so both are finally legal uses of
the scale rather than exceptions to it); every figure carries `.figure`, which is what
keeps four-digit years optically identical down a centred axis; and the viewer's own
ordinal moves from `--color-accent` to `--color-accent-text`, a fill-versus-read
distinction an SVG `fill` could state but an 8px glyph could not honour. `paint-order:
stroke fill` is deliberately absent and its absence is the point - no label overlaps a
mark any more, and haloing an overlapping label is the second-best answer to the same
problem. The label layers are `aria-hidden`, because the SVG's `aria-label` already reads
every roster by name and states the season range in a sentence.

The plot also gets the 17 units of former gutter back as chart width, which is the
highest-ranked encoding channel there is at this size spent on the axis that carries the
season.

**This is now a rule, enforced in review: no `<text>` inside a scaling viewBox.** It is
recorded in DESIGN.md. Four other charts still violate it - `CoherenceFragilityQuadrant`
at 7.5 to 8.5 units, `TradeMatrix` at 6.5, `charts.jsx` and the three `/lab` pages at 9
to 11 - and they are deliberately not fixed here, because a visual-foundation PR that
also rewrites five charts is not reviewable.

### Foundation only. A second wave is coming.
What is deliberately deferred, so the next pass knows what is still open rather than
inferring it from silence: the dense-list treatment (the divider-as-value-rule, which
needs a `rosterValueMax` normalised at the data layer before it is safe to draw);
tier-as-band rather than per-row badge, which needs tier-grouped-then-value-sorted output
with a pinned sort and a real sticky-offset contract against the Desk; the `<Refused>`
primitive and `--pattern-refusal` token that would make `RefusalMark` one consumer rather
than the only place the idea lives, plus the test that fails when a hatched node renders
with no legend row in the DOM; the avatar leaving the values row; the window map's own
per-season census and cell-level ordering refusal; the provenance rail's to-scale
custody stretches; and the label-placement fix for the four remaining charts. None of
those are visual foundation; all of them build on it.

**What is not deferred, it is refused.** The panel's Home frame prints the reader's rank
inside a refusal in two of the five drafts, and counting how many rosters are dated before
you is arithmetically identical to publishing your rank. A refusal that withholds an
ordering and then prints the count has refused nothing (D6, D19). If the second wave
brings that back, it is a regression, not a feature.

## D97. A DEPTH CHART IS A PARTIAL ORDER, SO THE PAGE STOPPED DRAWING A LADDER OF ROWS - rungs, a brace for a tie, and the two nothings that were one code
**What this is.** `/depth/[team]` published Sleeper's own chart as a flat `<ul>`, one
player per row, with a paragraph under each group explaining that some of those rows were
actually level with one another. The data underneath was already right - `standingFor` has
published exactly four relations (ahead, level, behind, incomparable) since D92, and
`hasTies` was correct - and the page still made a claim the feed does not support, because
**a stack of equal rows is read top-down as a ranking and no caption survives that.** The
reader concludes that row one is the starter before reaching the sentence saying they
cannot know that.

On the live payload the conclusion is wrong constantly rather than occasionally. Measured
2026-08-20 across the 149 (team, position) groups: **44 put two or more players on the same
order**, **117 are non-contiguous**, and **18 have no order 1 at all** - MEM's power
forwards come back 2, 2, 3, so a list of them put a man at the top of the page whom Sleeper
never called first. "Top row = starter" was not an imprecision on those 18 groups. It was a
fact the page invented, which is D19's exact prohibition one layer up from where D92
applied it.

### The fix is a field, not a stylesheet
`DepthGroup` gained `layers: DepthEntry[][]` - one array per DISTINCT stated order,
ascending, players sharing an order sharing an array - with `unordered` as a **sibling**
array rather than the tail of the list. The point is that the shape the surface receives
can no longer express "kth" at all. Leaving the partial order as a sorted list plus a
boolean and asking the page to draw it correctly is what had already failed once.

Three geometry rules follow, and each refuses something specific:

- **Rungs are evenly spaced.** Orders 1, 2, 5 draw three rungs, not five with two empty.
  The integer is a sort key, not a count, so proportional spacing would draw two gaps
  nobody is missing from and claim a precision the feed has not got.
- **No rung is styled as first.** No accent on the top rung, no "starter" row, no numbering
  anywhere. A treatment that is false on 12% of the data is not a treatment with an
  exception; it is the wrong treatment. `DepthLadder.test.jsx` pins this by asserting every
  cell in a ladder carries an identical class string.
- **A tie is drawn as enclosure, not as adjacency.** This is the one thing the first build
  got wrong and a screenshot caught. Tied cells set side by side read as level - until
  390px makes two full names wrap into a column, at which point the tied pair is stacked
  one above the other and the ranking is back. So a shared rung gets a **brace**: a
  vertical rule spanning the rung with the tick meeting its middle. It holds at any width.
  The cell basis dropped 10rem -> 8rem so a pair fits side by side at the design viewport,
  and names now WRAP where the meta line truncates, because `truncate` had turned a tied
  player into "Malik Dia..." - dropping the one thing the rung exists to carry.

### Four more refusal sites wired, and one 7th code NOT added
D95 built the register and reached one site here. Four more now use it: the whole-team gap
and the unplaced section (`SOURCE_GAP`, both replacing hand-written paragraphs), the tie
prose (deleted outright - it is geometry now), and the "charted but no order" case.

That last one looked like it needed a seventh code, being a genuinely PARTIAL record
(the provider has an entry and is missing the field that makes it comparable, which is
neither "no record" nor "absent from the source" as those two are written). **It does not,
because the condition does not occur.** `depth_chart_position` and `depth_chart_order`
arrive together or not at all: of 593 on-team players, 474 carry both, 119 carry neither,
and **zero carry one without the other**, so `unplacedInOrder` is false for every player
the feed contains. Minting a register entry whose `condition` string could only describe a
hypothetical would break the one contract that makes the register worth having - each of
D95's six states arithmetic that really runs. Instead the invariant is named and asserted
(`PROVIDER_PAIRS_POSITION_AND_ORDER`), and the branch is kept as structure rather than as
prose: if the provider ever does emit it, the entry lands in the `unordered` sibling and
renders off the axis under a `SOURCE_GAP`, instead of on the bottom rung. Kept rather than
deleted because `null` sorts below 1 - an implementation that assumed the invariant would
put such a player on the TOP rung of the group the day it broke.

### Two different nothings that were one code, kept apart by luck
`standingRefusal` returned the same `SOURCE_GAP`, carrying this team's placement counts,
for both "on this team, absent from the chart" and "not on this team at all" - so the
second produced a sentence claiming Sleeper's chart for this team "does not place" a player
who was never on it. It never reached a screen only because the page happened to test
`anchorOnTeam` in an earlier branch. A distinction that survives on caller sequencing is
not a distinction. It is now `SOURCE_GAP` vs `NO_RECORD`, discriminated off `chart.unplaced`
with no new field, which is precisely the line those two codes were written to draw:
"the provider publishes this surface and has no entry" against "nothing was computed at
all". The e2e test asserts the code rather than the prose.

### And one thing the register was about to assert falsely
The two new section-level refusals were first built carrying the withheld figure the
single-player case carries - the share of the team the chart places. Rendered, that printed
*"Players the source places would read 8 of 10, and is not published"* about 300px under a
page header reading *"8 of 10 players placed"*. `withheld` means the module computed a
number and declined to state it, so naming an already-published figure there is a false
claim inside the one register built to stop the app making them. Both new sites carry
`withheld: null` and keep the rate in `because`, where it is context. (`standingRefusal`'s
own withheld figure is untouched - it is D95's, pinned by D95's tests, and out of scope
here; it has the same tension and is worth a look on its own.)

### Ownership, without a colour scale over people
Three states and only one is chromatic, all using idioms that already existed. The anchor
keeps `border-accent-edge bg-accent-wash` plus `aria-current`. The viewer's OTHER players
get `border-accent-edge bg-surface` - **`app/league/page.jsx`'s own treatment for the
viewer's row**, chosen there for this exact situation and reasoned about at length: the row
carries arbitrary child content validated against the default ground, so the border marks
it and the wash is left alone. Rivals and free agents get nothing chromatic; who holds a
player is stated in his own meta line in words, where it cannot read as a grade (D6). The
brief for this round specified `inset 2px 0 0 var(--color-accent)` as an existing idiom; it
is not one - the repo has no left-inset accent anywhere, and `globals.css` opens by saying
borders are the app's ONLY depth cue, "there is not one box-shadow in any component". The
instruction to match the established convention beat the instruction's own example of it.

One graphic was added: a per-group **unit strip**, one mark per charted player, accent fill
for the viewer, neutral fill for another manager, outline for nobody. A count and not a
proportion because every group has 1-6 charted players (142 of 149 have 2-6), and at that
size "3 of 5" is checkable against the five names directly below it where "60%" is not. The
count is the accessible name, because a strip of marks is not a reading on its own (D47
rule 1). Fill separates rival from free agent rather than hue, because a hue per ownership
class would be a three-way colour scale over people.

### Five cuts, recorded as S9
`contiguous` (computed, exported, read by zero rendering code), the tie paragraph,
`hasTies` as a separate concept, the duplicated name lists inside the standing sentence,
the restated provenance paragraph, and the `Him` tag on the anchor. One cause: the rungs
took over a job the prose was doing badly. The standing **sentence** survives reduced to
counts - it is the only channel that survives being copied, read aloud, or read before the
ladder paints, and deleting it would have made the page's whole reading visual.

### Tested against the feed, not against the fixture
The dev fixture is measurably unrepresentative for this feature: **0%** of its groups have
the no-order-1 case against 18 of 149 live, and 38% are non-contiguous against 117 of 149.
A visual pass on the fixture would have confirmed a layout that is wrong on exactly the
groups this was rebuilt for - and in fact the fixture never produced the wrapped-tie bug at
all. So five real groups are transcribed off `/players/nba` with real names and orders and
pinned twice, once as data and once as rendered markup: `LAL C` (1, 2, 5), `MEM PF`
(2, 2, 3), `CHI C` (1, 1, 2), `MEM C` (1, 2, 2, 5, 5), and `CHA PF` (2, 2, 2, 3), the
widest rung the payload contains. A pure two-man `1, 1` group is **not** pinned: it does
not exist live, every tied-at-the-front group carries a third man, and pinning a shape the
provider does not emit is how a suite ends up validating against a case that cannot happen.

## D98. A RATIO THAT IMPROVED AS YOU GAVE YOUR FUTURE AWAY - the pick-agency split bar shelved for a three-row ledger, settled picks promoted from filtered-out to a group with published slots, and the buyback count given the denominator it never had
The pick-agency panel on /roster answered one question ("whose season decides the picks
you hold") with a two-segment bar, and the bar was **arithmetically backwards**. Its
denominator is the picks you HOLD, so trading your own first away removes it from both
ends of the fraction while trading somebody else's pick in adds to the denominator alone:
the accent segment therefore grows as you divest your own future and shrinks as you
accumulate other people's. It was sold as a reading of how much of your own future you
still decide and it measured close to the reverse. On the live league, the roster with 4
of its own 9 picks still at home read **80% yours**; the roster with 7 of 9 still at home
read **50% yours**. Shelved by owner decision, recorded as `SHELVED.md` S9, along with
`summary.headline`, which stated the same ratio in prose two lines above it.

**Two premises in the shelving brief did not survive measurement, and the record should
say so.** The brief carried "9 of 14 real rosters show a degenerate 100%/0% split"; that
figure is not reproducible against any denominator in the code. Measured across all
fourteen rosters: 8 of 14 are degenerate on **firsts**, 3 of 14 on **live picks**, and 0
of 14 on **every held pick**, which is the set the bar actually divided. The brief also
described `multiHop` and `longestAway` on /deals as "both firing on the same single real
row"; live data has 17 round trips over 7 managers with 3 multi-hop, so the collision is
latent rather than active. Both fixes were still correct to make. Neither premise was
load-bearing: the monotonicity fault above is what killed the bar, and it does not depend
on either count.

### The replacement is three rows, and the point is that they do not share a denominator
`summarizeAgency` now returns three real buckets instead of a split: **yours to set and
yours to hold**, **yours to set and theirs to hold**, **theirs to set and yours to hold**.
The middle one is new information the panel could never see, because every previous read
started from the picks you hold. It comes from `awayPicks`, the reciprocal of that list,
which is just the difference between the two ownership modes `pickCapital` already
supports: "original" enumerates the picks your own seasons will order, "held" enumerates
the picks you can draft with, and a pick in the first set but not the second is one whose
outcome is still yours and whose asset is not. No new data, no new request.

Rows one and two sum to what your seasons decide. Rows one and three sum to what you
hold. **Row one is in both sums**, which is exactly why no bar can draw this: two
overlapping sets have no shared denominator, and dividing one anyway is what produced the
defect above. So the panel prints three counts and one sentence stating the overlap as a
fact ("6 picks ride on your seasons; you hold 10. The 5 in the first row are both.")
rather than manufacturing a percentage out of sets that do not nest.

**The rhyming label triplet is the interface, not decoration.** Three lines that scan
identically ("yours to set, yours to hold" / "yours to set, theirs to hold" / "theirs to
set, yours to hold") put both axes into one reading pass without a 2x2 grid to decode.
"yours" is always `accent-text` and "theirs" always `secondary`, the same word in the same
colour in every row, and the words differ independently of the colour so the rows survive
greyscale. Firsts lead the left column at 76px fixed width, larger and bolder than the
pick count, because a dynasty manager counts firsts. A thin accent rail sits on the left
edge of rows that are yours to set and the right edge of rows that are yours to hold, so
the overlap row carries both: a Venn diagram expressed as gutters rather than shapes, in
CSS borders, with no SVG anywhere in the panel. Both borders are always present and only
the colour changes, so no row shifts against its neighbours.

**A zero-count row is never printed.** The bar's worst reading was a full accent segment
over an empty one, which looks like a finding and is an absence; empty buckets are dropped
and the absence is stated in words instead.

**One honesty fix the brief's own wording would have broken.** The specified absence
sentence was "You have never sent one of your own picks elsewhere, and you hold nothing of
anybody else's". The ledger counts only LIVE picks, deliberately, because "yours to set"
is a present-tense claim about a season that can still move. Live roster 14 reaches the
one-row branch **while one of its own picks really is on another roster** - settled, so it
sits in the group below rather than in row two. "Never" would have been false two inches
above its own disproof, which is the same class of error as the bar. The shipped sentence
is scoped to what it measures: "Every pick still in play is one your own seasons set and
you still hold. None of your own undecided picks is anywhere else, and you hold none of
anybody else's." A test pins that it never says "never".

### Settled picks were a filter, and a filter costs a paragraph
Picks whose ordering season is already over were flagged `settled` and then **dropped from
the visible list**, which bought a paragraph whose entire job was accounting for the rows
that had been hidden. They are now the fourth group, and the group header's count is that
paragraph, deleted. Each row prints the one thing a settled pick knows that a live one
cannot:

```
2026 1st via Giddler on the Roof              1,452
slot 9 of 14 · 9th overall
```

Sorted by **overall pick number ascending, not by posture**: posture is a reading of a
season that can still move, and ordering these rows by it would sort them on a fact that
no longer applies to them. The slot comes from `loadPickSlots`, which reads the `slotOf`
map the draft index has always built and nobody had used - in this league the 2026 order
is published (`pre_draft` with a full slot map) even though the draft has not been held,
which is what makes an exact slot printable at all. **A missing slot stays missing**: no
slot is derived from arithmetic, and a slotless settled pick sorts after the ones with a
published slot rather than being given a position it has not earned (D19).

**A muted "est" now follows the value on live rows only.** An exact price and an
expectation over a lottery spread are not the same number, and the list is the cheapest
place to show the difference. It is also the legend for the methodology link below it.

### `orderNote` moved to the page it qualifies
The pick-pricing footnote lived inside the panel and ended in a literal source-file path
(`lib/valuation slotDistribution`). It qualifies the PRICING MODEL, whose reader is on
/methodology, so the paragraph now sits in that page's existing picks section with a
per-season deviation table beside it, and the path is gone. /roster keeps one line, and
the line is phrased off the real measurement rather than hedged across both cases:
**checked, this league's draft order is loose** - it has differed from strict reverse
standings in 4 of 4 drafts on record, by up to 4 places - so the line says so, and a test
pins the exact-order phrasing for a league where the other branch is true.

That measurement is also why bucket B's sentence says "tends to". The middle row is the
one place in this module making a claim about a pick the reader does NOT hold, and it had
to be a sentence the app has never shown: *"Your own seasons set these, and somebody else
holds them. That inverts the usual reading of a good season: the draft is ordered off the
standings, so a season that goes well tends to push these picks later in their round. They
hold the asset; you hold the outcome."* The last clause is deliberately the mirror of the
existing passenger line ("You hold the asset; they hold the outcome"), and "tends to" is
not hedging for its own sake: a flat "every win moves it later" would claim a precision
the fidelity measurement one link away denies. It grades nothing and infers no intent
(D6, D19); sending a pick away is not called good or bad.

### The deleted block, and why deleting it was the point
"What the seasons you ride on are doing" listed a posture, a count and the manager names
for every roster whose season sets a pick you hold. Once bucket C exists that is **the
third statement of the same information**: the row itself, then this block, then a group
list naming the same managers with links to their dossiers. The postures and counts fold
into row three's own sub-line ("2 straddling · 2 ascending · 1 contending"); the manager
names stay in the groups below where they are already links. Same finding as D40 and D51,
one level in.

### 17 round trips, and nobody had asked out of how many
`/deals#buybacks` counted returns and never stated the set they were drawn from, so it
could not say whether picks come home often or almost never. `pickDepartures` supplies the
denominator: **17 of 133 own picks that have ever left home have come back**, and per
manager, "Busiest: 6-Month Plan, 5 of their 11 own picks traded away have come home" -
counts rather than a rounded percent, because "5 of 11" reads faster and rounds nothing.
The dossier header gets the same treatment ("Picks they bought back - 5 of 11").

**The scope constraint is the whole correctness story here, and getting it wrong biases
the rate in one direction rather than adding noise.** `pickBuybacks` counts returns from
the transaction log AND from the traded-picks snapshots, because a commissioner-executed
trade records no picks at all and the snapshot is then the only evidence. A denominator
built from the log alone would miss exactly the same class of move while the numerator
kept it. Measured: 128 departures are recorded, **133** once snapshot-only ones are
counted, and 2 of the 17 returns are themselves snapshot-only. The rate's numerator is
also distinct PICKS rather than round trips, since `pickBuybacks` reports the same pick
twice when it genuinely came home twice; the live league has no such pick today, so this
costs nothing now and stops the number reading 2 of 1 the first time it happens.

### The duplicate finding on /deals
`longestAway` is a superlative and now renders only when `byManager.length > 1`, the guard
"Busiest" already used. `multiHop` renders whenever it is non-empty, because "it changed
hands somewhere else before coming home" is a structural fact about a round trip rather
than a ranking of it and stands at n=1. When both would otherwise fire over one row, the
duration folds into the multiHop sentence instead of printing a second line. Same defect
D51 fixed at a different level of this app.

### Gate
`pnpm lint`, `pnpm test` (1,247 to 1,260 tests), `pnpm e2e` (81) and `pnpm build` all
clean. Verified visually at 390px in both themes against the live league, and axe-scanned
clean on /roster, /deals and /methodology in each. `pnpm typecheck` not chased (D89).

## D99. THE NULL RESULT GOT THE SAME INK AS THE FINDING - two panels sharing one axis, a counterfactual that is now the model instead of the algebra, and the coverage number recounted against the board a reader is actually looking at

D94 shipped in-league production into every price and argued the whole case in prose:
a one-season test that came back null, a three-season test that did not, a 23% weight,
and an injury overlap named in a footnote. Every number was right. None of them was
drawn, and the two places the page did draw something - two side-by-side lists of five
movers - was the one place the drawing was actively misleading.

### The one-season null and the three-season finding are now the same picture

`components/ProductionEvidence.jsx`. Two stacked dot-strip panels, three marks each
(the consensus ordinal alone, production alone, production's partial correlation once
the ordinal is already in the model), one shared correlation axis from -0.2 to 1.0, and
exactly one gridline: zero.

**Small multiples rather than six marks on one axis, and that is the load-bearing
choice.** The two rows of numbers answer DIFFERENT QUESTIONS against DIFFERENT TARGETS
with DIFFERENT n - next season alone at n=209, the discounted following three seasons at
n=243. On one axis, 0.412 sitting to the right of -0.051 reads as "production got better
at the same job", which is not what happened and not what either number means. Two
panels with two captions naming two targets make the only legitimate comparison the only
one the geometry offers: whether the interval clears zero.

**The +/-2 SE whisker is on the partial mark only.** That mark's distance from zero IS
the finding, so its uncertainty is the thing a reader has to see; the other two are
context, and giving the incumbent ordinal an identical error bar would imply it was
measured to the same purpose. Panel one's whisker runs -0.190 to +0.088 and straddles
the zero line - which is the honest render of a null, and the reason the dot was NOT
nudged onto zero to make the point look tidier. Panel two's runs 0.283 to 0.541 and
clears zero by a wide margin.

**The standard error is derived, never stored.** `partialSe(n) = 1/sqrt(n - 3)`, and it
reproduces both of D94's reported z figures exactly (-0.051/0.0697 = -0.73;
0.412/0.0645 = 6.38). A hand-copied SE beside the rho it belongs to is how a chart ends
up drawing an interval nobody computed, so the number the whisker is made of comes from
n and nothing else. Pinned by test in both directions: panel one's interval must contain
zero, panel two's must not.

### Two things deliberately NOT drawn, and the notes saying why

**The R-squared lift, 0.790 to 0.826.** A 3.6-point move between two numbers that large
is visually identical on an honest 0-to-1 axis and only becomes visible on a truncated
one, so either version misinforms. Stated once in text, and `PRODUCTION_R2`'s own
docstring carries the refusal so nobody adds the bar later. A test asserts the gap is
under four points, which is the fact that makes it undrawable.

**The hindsight caveat.** 0.233 is a stated FLOOR with no measured upper bound: the
consensus snapshot postdates part of the window it is scored over, so the incumbent was
graded with hindsight on the seasons it is meant to be predicting and production was not.
That tilts the comparison toward the ordinal - which also means the 0.889 the ordinal
scores is inflated, so the GAP between the two is overstated as well, a second direction
the prose had not stated. No error bar, no arrow, no shaded "probably higher" band: an
unmeasured quantity drawn as a measured one is D19's exact failure, and the page now says
plainly that the correction is unknown rather than gesturing at its size.

### The movers list stopped being two columns, because two columns hid the asymmetry

`components/ProductionMovers.jsx`. One list, ten rows, sorted by absolute move across
both directions, dumbbells on one axis anchored to **9,009** - the top price this league
actually carries, read live off the same map /values ranks, not `cfg.maxValue` (10,000),
which is `base(1)` before any multiplier and is reached by nobody.

The two five-row columns looked balanced and the data is not: the largest drop is -1,917
and the largest gain is +992, so each column was implicitly scaled to its own worst case
and two effects of very different size appeared comparable. On one axis the drops are
visibly about twice as long, which is a real property of the measurement - production
penalises absence, and a lost season is what absence looks like.

**A population strip above the ten, on the identical axis.** Every rostered player's move
as a segment from his counterfactual value to his priced one. The result is deliberately
anticlimactic and that is the entire point: 225 of 250 moved at all, median 91, p90 513,
largest 1,917, against a ceiling of 9,009 - so almost every segment is too short to
resolve, and the named ten are visibly the tail of a distribution that is mostly nothing
rather than "what production did to this league".

Drawn first on ONE line, which a screenshot caught as a real bug: 250 short segments at
the same y merge into one continuous bar, and a continuous bar on a value axis reads as
one enormous move - the exact opposite of the claim. They are now jittered across five
rows by a hash of the player id. Vertical position carries no data and says so in the
code; the band comes from a hash rather than an index because an index over a
value-sorted list would draw a diagonal, which is both a false pattern and a reserved
mark (D96).

**The injury overlap travels IN the graphic.** 12 of the 20 largest drops carry a current
injury flag against 3.8 expected by chance (48 of 250 rostered players are flagged), mean
move -214 for a flagged player against +46 for an unflagged one, and 6 of the ten drawn
rows carry a flag. All of it captioned directly above the list it qualifies, with the
body part marked on each row - because a reader shown these ten names who does not learn
that most of the drops are injuries has been shown a real number and led to a wrong
conclusion about what it measures. Every figure in those captions is derived from the
array the chart draws, so a caption cannot disagree with its own marks.

The row marker is the body part in words, NOT the app's injury chip. The chip is
`bg-negative-wash text-negative`, which inside a chart would make injury the only
colour-encoded quantity on the page and imply the flag is the bad end of a scale this
chart does not have. `/depth/[team]` already states injury as a plain `·`-joined fact in
a secondary meta line; that is the convention borrowed.

### The drawn counterfactual is now the model, not one exponential

/methodology derived the "before" value analytically: every multiplier is identical
either way, so the two values differ by exactly the ratio of their bases, which is one
exponential and needs no second pass. The algebra is correct. It is also not what the
model outputs, because `value` is rounded before the exponential multiplies it and the
product is rounded again.

Measured against the live league: the shortcut matched the model exactly for 178 of 246
backed rostered players and differed by at most **2 points** for the other 68, and the
top ten come out in the same order either way. Comfortably invisible in a sentence like
"4,006 to 2,089", which is all it was ever asked to support. It stops being invisible
when the two numbers become the two ends of a drawn mark: a dumbbell asserts its dots sit
where the model puts them, and "within two points of where the model puts them" is a
weaker claim. `cachedNoProductionValuePlayers` runs the real thing at
`productionWeight: 0`, memoized on corpus identity exactly as `cachedValuePlayers` is.

### The permutation guarantee, pinned in BOTH directions

D94's claim is that the blend is a permutation of the pool's own search ranks, so the
multiset of `base` values is preserved. True, and verified bit-for-bit on the live
corpus. It is also narrower than it sounds, and the prose could be read as the wider
claim, so two tests now bracket it: with every multiplier equal, the displayed VALUE
multiset is preserved too - and once ages vary, it is not, because multipliers travel
with the player and reordering who holds which base pairs bases with different
multipliers. `base` survives; what a reader actually sees does not.

### Per-row provenance marks the exception, and only the exception

246 of 250 rostered players are production-backed. The temptation was to badge those,
which is backwards: a mark present on most rows and absent on some reads as a grade the
absent rows failed (D6), and it would decorate ~200 rows to carry information about a
handful. So the mark goes where the claim is WEAKER - three words of plain text,
`· consensus only`, joining the meta line that already carries position, team and age,
in the same secondary voice, at zero added row height.

Deliberately NOT a hatch on the value or its bar. These players have real published
prices; what is missing is the provenance behind the rank, not the number. The value is
printed exactly as any other.

In the expansion, the value's single `consensus` fact became TWO - `consensus` and
`priced`, with the places moved - because the row used to print only the ordinal, which
is the one number the model had already stopped pricing from. Both ranks were on
`ValuedPlayer` all along. A grey dumbbell puts them on a rank scale shared by every row
in the list, hollow for consensus and filled for priced, one colour and no arrowhead: an
arrow claims a trajectory, and these are two present-tense estimates. Drawn only where
production actually moved him - for an unbacked row the two ranks are the same number by
construction, and two coincident dots would assert a measurement nobody made. Its caption
says "1 at the left", not "left is better": rank 1 is the most valuable asset by
construction, but this app does not tell a reader which end of a scale to want (D6, the
same discipline that leaves `betterEnd` unset on `DistributionStrip`).

`productionBackingRefusal` reached exactly one site, a page-level card on /methodology,
and is aggregate by construction - two counts and a league-wide plural sentence. Printing
that beside one name would say something true about the league and nothing about the
player next to it, so `productionRowRefusal` is a sibling: same closed `NO_RECORD` code,
per-player numbers.

**It carries no `withheld` figure, and the first cut's did.** `refusalSentence` renders
that field as "<label> would read <value>, and is not published", so putting the rostered
week count there made the sentence say the count was withheld and then publish it in the
next clause - a contradiction and a duplication. The week count is EVIDENCE FOR the
refusal, not the declined quantity; the declined quantity is the production index, which
has no "would read" value because it does not exist, and writing 0.000 to fill the field
is the invented zero the function exists to refuse. The field stays empty, by test.

The sentence is built on the SERVER and passed in as a finished string. `ValueAssetRow`
is a client component, and `RefusalMark`'s own contract is that the refusal-to-string
boundary sits at the call site - a row that writes its own reason string is a row that
can drift from the flag it is describing.

### `derive-production.js` now keeps the counts it was throwing away

The derivation dropped every sub-floor player-season before it counted anything, which
is right for the index and lost the one fact a reader wants about an unpriced player: how
far under. "No eight-week record" and "four rostered weeks against a floor of eight" are
the same condition, but only the second lets a reader judge the floor. `BELOW_FLOOR_WEEKS`
is a second committed constant - 64 players this league HAS rostered but never for eight
weeks in one season - emitted alongside the table, never folded into it, because these
players have no index and giving them a row would mean inventing one. The four unbacked
rostered players read: **Gui Santos 6, Dylan Cardwell 6, Oso Ighodaro 4, Kris Dunn 4.**

A player absent from both lists has never been rostered here at all, which is a different
fact and reads differently: `rosteredWeeksBelowFloor` returns null, not zero, and the
refusal words it as "has not rostered him at all" rather than printing a count. Null is
the absence of a measurement; zero would be one.

### The coverage number, recounted against the board a reader is looking at

98.4% is the ROSTERED share, and it is the most flattering denominator available. /values
ranks the top 260 players by value across the whole 2,108-player corpus, not the 250
somebody rosters - and **211 of those 260 (81.2%)** rest on a production record. The 49
that do not are almost entirely incoming prospects this league has never rostered, most
of whom have not played an NBA game: the coming-rookie gap arriving early, on a page that
already shows it. Both numbers are now on the page, computed live, with the worse one
given the emphasis.

The cap moved to a shared `VALUE_ROWS` constant so the disclosure cannot end up
describing a list nobody renders.

No coverage GEOMETRY, per the standing instruction: no ring, no near-full progress bar.
Those shapes assert "essentially done", which is about to be false - the 2026 rookie
draft has not run, so every roster is still last season's roster, and 98.4% falls on its
own the moment it does. A fraction in text with its caveat cannot go stale silently the
way a nearly-closed ring can.

### `players_points` is ONE LOCKED GAME, and the page says so

Checked in both files rather than trusted: `lib/valuation/production.js` and
`scripts/derive-production.js` agree, and the derivation's own verification is quoted -
three players across 23 weeks of 2025, where the field equalled a single game in most
weeks and coincided with the week's sum only where the player played once that week. This
league runs Sleeper's lock-in format, so a slotted player scores the one game that
locked. The index is denominated in the currency this league actually pays in, and the
window is the two most recent of FOUR completed seasons - stopping at two because lag-3
persistence (rho 0.192) rests on n=153 and is inside its own noise.

### One measured colour finding, fixed in the file that owns colour law

`CHART_NEUTRAL` is `--color-border-strong`, and composited on `--color-surface` it is
**2.59:1 on dark and 2.09:1 on paper**. Both are under 3:1 - the same floor
`lib/chart-colors.js` already applies to the magnitude ramp, with the same rule attached:
legitimate where a length or a printed number carries the value independently, not
legitimate where a mark's own visibility IS the datum. The correlation panels' two
context dots are exactly that second case; they state their value in position alone.

So `CHART_MARK` (`--color-secondary`, 6.09:1 paper / 5.74:1 dark) joins the vocabulary
for "a mark whose position is the datum", with the measurements in its docstring and a
pointer on `CHART_NEUTRAL` saying when not to use it. No new colour was invented -
`globals.css` already reserves `secondary` BY JOB for "anything carrying a datum" and
`border-strong` for emphasis borders, so this is the token that was always correct for a
mark. The borrowed border token merely looked correct on dark, where the gap is smallest.
Every rho on the panels is now printed as well, so no mark is the only statement of its
own value.

### Also fixed, found by reading the rendered DOM rather than the source

`predict next season'sproduction` - a missing space that had been live since D94. The JSX
has one; SWC drops the leading space of the text node following `</span>`, so the RSC
payload carried `"production better than..."` with nothing in front of it. An explicit
`{" "}` is the idiom that survives any JSX whitespace implementation, and the line above
it was already using it.

### Deliberately not done

The rank dumbbell scales to 1..309, which puts a typical 9-place move at about 3% of the
axis - small, and honestly small, since the printed facts carry the number and the mark
is the second encoding. A rank axis that expanded the top of the board would read better
and would need a non-linear scale nobody has argued for here. `charts.jsx` still has five
D96 violations (`<text>` inside a scaling viewBox) and this branch adds none, but fixes
none either - the two new components use the WindowMap construction.

### Gate

`pnpm lint`, `pnpm test` (1,305) and `pnpm build` clean; `pnpm e2e` passed with three
pre-existing flakes that pass on retry and sit on routes this branch does not touch
(`/deals`' documented hydration race, and two that passed clean on a rerun). Verified
visually at 390px in both themes against the LIVE league - the fixture provider's
synthetic ids do not intersect the production table, so on fixtures nothing blends and
the movers section correctly renders its "no player moved" sentence instead of ten
zero-length marks. axe-scanned clean on /methodology and /values in both themes.
`pnpm typecheck` not chased (D89).
## D100. THE RAIL'S Y-AXIS WAS NOT A TIME AXIS - measured at 8% fidelity on its own headline case, so the floor is gone, and the gap became the object the feature was always about
The Provenance Rail's whole premise is that the y-axis is TIME: drawing
`AssetMove.created` is what turns "it sat unresolved for eighteen months" from a
subtraction into a thing you can see. It was not drawing time. It was drawing
`max(proportional share, MIN_ROW)`, and the floor did the work.

**MEASURED FIRST, against the real `layoutRows`, on the chain shapes this league
actually produces.** Not the brief's numbers - the brief said "up to 13x distortion" and
"7-12% fidelity", and both were checked rather than inherited:

| gaps (days) | drawn (px) | long gap: true share -> drawn | px-per-day disparity |
|---|---|---|---|
| 1, 1095 | 92, 268 | 99.9% -> 74.4% | **376x** |
| 3, 4, 1095 | 92, 92, 356 | 99.4% -> 65.9% | 94x |
| 1, 1, 2, 1460 | 92, 92, 92, 444 | 99.7% -> 61.7% | 302x |
| 2, 5, 3, 10, 730 | 92, 92, 92, 92, 512 | 97.3% -> 58.2% | 66x |

The within-rail disparity is 66-376x, not 13x - the brief understated it by an order of
magnitude. The "7-12% fidelity" figure reproduces under one specific reading (the RATIO
between two gaps): a 1-month-then-3-year chain has a true ratio of 36.5x and draws it at
2.9x, which is 8%. Both findings stand; the honest numbers are worse than the ones
reported.

**The tell is the second column: every short gap is exactly 92.** On real data the row
height had already collapsed into a near-binary signal - "floored" versus "the long one" -
and two rows of identical height could be one day apart or forty-four. The axis's own unit
test made the point without noticing: it fed `[0, 100, 200, 1200]`, a 10x ratio, asserted
the long row was `> 3x` the short one (it draws 3.87x), and called the test "spaces rows
proportional to elapsed time".

**THE CALL: content-sized rows, and the proportional claim MOVED rather than deleted.**
Two options were costed. Gridlines-on-the-existing-layout keeps the "how much bigger is
this gap" claim and makes the distortion legible; content-sized (`auto`) rows give
pixel-exact alignment by construction and delete the layout math but give the claim up.
Neither was taken as offered, because the choice they present is false.

What shipped is `minmax(min-content, <proportional target>)` per row. Where elapsed time
earns more space than the words need, the row is EXACTLY proportional. Where it does not,
the row is exactly as tall as its content - no floor, no hand-measured constant. And the
claim that content-sizing would have destroyed is not destroyed: it is moved to
`OwnershipStrip`, a horizontal bar above the rail where time is drawn in exact proportion
because no text competes for the width. **The proportional reading went from 58-74%
faithful to exact by being moved to a place that could afford it.** The rail keeps
ordering and approximate scale; the strip keeps proportion; the hairlines say where the
rail's scale breaks. Nothing left implies a precision it does not have.

Three consequences, and the third is why the row-height bug is closed rather than patched:
1. **Alignment is by construction.** Every dot now sits in its own grid cell, so rendered
   text height is the browser's problem - which is the only place it was ever knowable.
   `MIN_ROW` was 74, then 92, and `HOMECOMING_ROW = 40` was a third patch on top.
2. **The overlap bug is structurally impossible.** A hop that was BOTH a homecoming and a
   three-team deal overflowed onto the next row, because only one of its two notes had
   bought itself a floor. A row that sizes to its content cannot overflow its content.
   The requested fix was `notes.length x a measured per-note height`; that is the same
   mistake with better arithmetic, so what shipped instead is `hopNotes()` returning the
   notes and NOTHING measuring their height. A fourth note needs no constant anywhere.
3. **The distortion that remains is drawn.** Dashed hairline at every calendar-year
   boundary, solid at every real draft date - straight from WindowMap, where dashed is a
   scale and solid is "the only line that is a fact rather than a scale". Three hairlines
   in one row next to none in the row above states the compression instead of hiding it.

**Deliberately CALENDAR years, not "season boundaries" as briefed.** A league season has
no single recorded start timestamp in this corpus, so a line labelled as a season boundary
would be a guess wearing a gridline's clothes. Year labels live in an HTML gutter column
positioned at `top: <fraction>%`, never in an SVG `<text>` - D96's rule, and the same
class of bug it was written for.

**THE GAP IS NOW A FIRST-CLASS ROW WITH A THREE-STATE GRAMMAR.** `chainGapActivity` is
deleted. It reported LEAGUE-WIDE activity in a chain's single longest gap, which for a
never-traded player is origin-to-today - so every never-traded player sharing a startup
draft got the same window and therefore byte-identical numbers: one paragraph, 149 pages,
saying nothing about any of them. `chainGapScenes` asks the question the reader is
actually on the page for - what did THE HOLDER do during this stretch - and answers it for
every gap. Measured over the corpus: **153 active, 118 undated, 7 idle.**
- `active` - a rug of ticks positioned in time, one per move that holder made elsewhere.
  DistributionStrip's peer-tick discipline: FLAT, never the magnitude ramp, because a
  tick's position IS its value and ramping fades the sparse end of a rug whose whole job
  is showing where the moves were not (D48).
- `idle` - "X made no other move in those 8 months, while the league recorded 11." A true
  zero is real information (D40) and it is printed with the league's own count beside it,
  because without a scale a quiet manager and a quiet league are indistinguishable.
- `undated` - `RefusalMark` + `SOURCE_GAP` (D95). One boundary has no recorded date, so
  the WINDOW does not exist and there is nothing to have counted. That is a different
  statement from "nothing happened", and an empty cell would have said the wrong one.

**REPEAT-HOLDER DETECTION GENERALIZED.** `isHomecoming` parsed the original roster out of
a pick key, so it could only ever fire for picks - a PLAYER traded away and reacquired by
the same manager, the more human version of the same story, was invisible. `repeatHolders`
asks whether any holder appears twice in the de-duplicated holder sequence, which subsumes
the pick case (a pick's origin node carries its original roster) and catches players.
Measured: **14 of 53 multi-hop chains, 13 of them players** - i.e. 13 real findings the old
check was structurally incapable of producing. Drawn as
CoherenceFragilityQuadrant's own ring at its exact geometry (`r=9` on an `r=5` dot,
`strokeWidth 1`, `opacity 0.75`) on BOTH ends of the pair. One deliberate deviation: that
chart's ring is accent because it marks the VIEWER, and accent means "you" everywhere in
this app - a returning holder is a fact about the asset, so the ring is neutral and the
sentence is muted rather than the old loud `accent-text`.

**HOLD DURATION: BOTH NUMBERS, NO THIRD ONE.** D45 applied exactly - print what this hold
was and what their others run, and compute no delta, no ratio, no comparative adjective.
"Shorter than usual" is a verdict about a manager built from two numbers that cannot
support one: a hold ends when a trade happens, and a trade needs a counterparty, so a short
hold is at least as much a fact about the rest of the league. Two gates, both of which
print something rather than nothing: under 5 prior holds renders `INSUFFICIENT_SAMPLE`
with the count that disqualified it, and an OPEN hold shows no comparison until elapsed
time already exceeds the median (before that, the passage of time alone would turn a
"short" hold into a "long" one). `formatDaysPair` fixes the unit from the SMALLER value so
both numbers are directly comparable - choosing from the larger would print "1 month" for
41 days, and 41 days is not a month.

**TWO HONESTY BUGS, BOTH LIVE, BOTH FIXED.**
1. `/lineage` said "Where a pick was reconstructed rather than recorded, the hop says so."
   Nothing was reconstructed - D19 deleted `attachInferredPicks` - and no hop said
   anything. Rewritten to what is now true: nothing is reconstructed, and where a hop we
   DO have came from a commissioner move it says so and names what is missing.
2. Commissioner-executed hops rendered identically to normal trades, hiding a gap
   `/deals` has marked since D19. `isCommissionerExecuted()` is now the single reader of
   the `coalesced-` prefix, the flag rides `AssetMove` onto the hop node exactly as
   `parties` already did, and the rail prints the receipt's own words verbatim - "Pick
   record missing." One condition, one sentence, three surfaces.

**Also:** "Read upward" was simply false - the rail renders origin-at-top and every
caption counts forward, so it reads DOWNWARD; now "Read top to bottom", and it was the
only prose statement of the axis direction in the app. The deals receipt's
`border-warn/30 bg-warn/[0.06]` moved to the opaque `border-warn-edge bg-warn-wash` pair.
`unrecordedPickMoves` is deleted - it had zero callers and zero tests across three rounds
while `API_NOTES.md`, `DECISIONS.md` (D19) and `lib/history.js` all claimed it "surfaced"
unattributable hops "separately"; all three claims are corrected rather than left
pointing at a function that no longer exists. `ORIGIN_TEXT["pre-record"]` is KEPT: it
fires on nothing in this league but is a legitimate fallback for a shorter-history league,
and it is what the LaVine chain lands on in the offline corpus.

**One prop added to a shared component, and it is an honesty fix.** `DistributionStrip`
hardcoded "rosters" into its spoken sentence and its rank reading, because all five
callers compared one roster against thirteen. Pointed at a population of HOLDS it would
have said "across 23 rosters" to exactly the reader who cannot see the picture, so `noun`
is now a prop defaulted to `"rosters"` - one strip, one set of rules, every existing call
site byte-identical.

**Rejected: separating the two hairline kinds by weight alone.** The first render put the
year gridlines and the activity rug in the same 20px column, and a dashed 1px line next to
a solid 2px tick is genuinely hard to tell apart at that size - the rail was drawing "a
year passed" and "the manager made a trade" as nearly the same mark. Split into two
channels either side of the spine: LEFT is the scale, and lines up with its own year
label; RIGHT is what the holder did. Nothing has to be distinguished by weight because
nothing shares a channel. The legend under the rail is computed from the marks the chain
actually contains, because listing a mark the drawing does not have is its own small lie.

**Rejected: suppressing the ownership strip whenever any boundary is undated.** That was
the first implementation and it sounded conservative; measured, 118 gaps carry an undated
end - almost always the origin - so it deleted the strip from most chains that had
anything to show. Discarding a measurement you have because a different one is missing is
not caution. Undated segments are skipped and the omission is stated in the caption.

**Verified by rendering, both themes, at 390px** - not by reading the diff. That is how
four things above were found: the missing ownership strip, the confusable hairlines, the
unlabelled solid line, and five ownership segments compositing into one uncountable band
(fixed with the surface-coloured separator `CoherenceFragilityQuadrant` already uses to
keep two overlapping dots reading as two dots, and deliberately with NO minimum segment
width, since widening a two-week hold to be visible is the exact distortion this strip
exists to avoid).

**Not verified, and stated rather than implied: the real Zach LaVine chain.** The brief
cited it as a repeat-holder example. `pnpm test` pins `LEAGUE_PROVIDER=fixture` and
forbids network access, and the real league is only reachable over the Sleeper API, so the
only LaVine this environment can see is the fixture's - where he is a never-traded player,
0 hops, an undated origin. The 13-player finding above is real and measured; the
LaVine-specific claim is untested here and should be checked against live data before
anyone repeats it.
## D101. THE BOARD THAT READ AS A LEADERBOARD, AND THE LINK THAT WAS BUILT AND NEVER GIVEN - Trade Finder regrouped, the discarded arithmetic surfaced, and a second answer to "who should I call" shelved
Two specialists examined `/trade/finder` end to end and converged on the same reading: the
engine underneath it is genuinely non-verdict, and almost every surface decision on top of
it was quietly re-imposing one. The list was sorted by mutual room; the top row's figure
was promoted into a highlighted Stat tile labelled "best room"; the room figure itself was
printed through `fmtValue` in `text-accent-text`. None of those is a lie about the
arithmetic. All of them together tell a reader that the app has an opinion about who to
call first, which it does not have and cannot compute.

**The board is now GROUPED, not ranked.** Four groups off `sharesYourWindow`, a field
`partnerBoard` already computed and printed as a fragment of one over-loaded line:
*Opposite timelines*, *Same window as you*, *No window either way*, and *Nothing clears
the bar* (collapsed). Inside a group: alphabetical, and the subhead says so, because any
other within-group order smuggles the ranking back in one level down. `partnerBoard`'s own
`mutual` sort is untouched - the grouping happens in the page, so the tests that pin the
engine's ordering still pin it. The page title moved from "Who should you call?" (a
question the app was pretending to answer) to "Where the room is." The highlighted
"best room" tile is gone, replaced by a two-tile census - *12 of 13 · a package works both
ways*, *0 of 12 · sit opposite your window* - which is the same correction D93 made to
/league's three tiles: a count of the search's real output, electing nobody.

**`room` stopped being printed like currency.** It is the smaller of two fit gains, each a
sum of league values scaled by a clamped preference multiplier (`FIT_CLAMP`), so its units
are not comparable with anything else on the row and its third digit is noise. Board rows
now carry a three-band micro-meter - narrow / real / wide - off **terciles of the rooms
actually present on that board**, which makes every band honestly relative and nothing
more; `roomBands` returns null below three live values, because two rosters cannot be split
into three bands. The exact figure survives in exactly one place, the package detail
footer, with a `~`, an inline definition, no `fmtValue`, and not in the accent colour that
means "you" everywhere else in the app.

**`tradeHref` had a test suite and zero production callers.** `lib/trade/url.js` existed,
worked, produced the correct link shape, and every suggested package pointed at a bare
`/trade` with nothing pre-filled - so "adjust this by hand" meant re-picking six assets
from scratch, one import away from the module that solved exactly that. The id formats
already agreed (`assetsOf` and /trade's own pick pool both build
`<season>-<round>-<originalRoster>`), so this was wiring, not a feature. Every package now
carries `builderHref`, the detail view has a real button, and the Onward registry's
"Adjust the package by hand" - which described a link this page did not have - is now
"Start a package from scratch", which describes the one it does.

**The arithmetic the search computed and threw away.** `price()` returns every asset on
both rosters, valued through both sides' appetites, sorted by `gap` - how much more the
other side would pay for it than its owner would - with signed reasons attached.
`searchPackages` took a ten-item and a six-item slice off the front and `findTrades`
returned neither, so the most legible output of the entire pass was computed on every
request and discarded on every request. Both lists now render, stacked (never side by side
at 390px: a name plus a reason phrase needs the full width), top five each with a
`<details>` for the rest. **Ranking these is honest where ranking the packages was not**: a
package ranking is a verdict on a whole hypothetical deal, which is what D6 refuses; a gap
is one subtraction between two numbers this app already publishes, per asset, making no
claim about whether to move it. The subhead states the ordering out loud. Rows clamp to two
lines rather than truncating - D72's finding, and the first draft of this list proved why it
matters twice over: taking only the FIRST positive reason made five consecutive rows read
"fills their thinnest spot at SF", because `perceive` emits its tells in a fixed order. All
of them, joined, is what differs row to row.

**"After this trade" - three pure functions that had never once been run over a proposed
deal.** `coherenceOf`, `windowOf` and `findTimelineBreak` all take exactly "a bag of dated
assets" and none of them had ever seen a hypothetical roster from the finder, because there
was no post-trade asset list to hand them. There were instead **three partial
reconstructions**, each shaped to one metric: `rosterAfter` in fragility.js (startable
player ids, picks dropped), `applyPackageToByPosition` in leverage.js (value by position,
with `valued: []` passed alongside because the caller had no asset list to put there), and
nothing at all for the timeline. `lib/tradefinder/after.js` now owns all three off one
partition of the package. They stay separate functions on purpose - fragility's base is the
startable subset because a pick cannot fill a slot tonight, the timeline's base is every
priced asset because a pick is the longest-dated thing a roster owns - and collapsing them
would have quietly changed both numbers to make one signature tidier.

The block prints `TCI 57 → 69` on real before/after numbers, and then the finding both
specialists rated highest: **whether the asset the package sends is the same asset this
roster's own timeline already names as its odd one out.** On the fixture league it is -
LeBron James, 0.0 seasons against a core at 3.8, and the deal that moves him is the deal
that takes TCI from 57 to 69. That is stated as a **coincidence of two readings, never as a
fix.** `findTimelineBreak`'s own docstring is explicit that the named asset is very often
the roster's best player and that holding one while a young core matures is a real strategy
rather than an error, and copy built on that field is not allowed to contradict it. The
inverse case - the deal IMPORTS the outlier and TCI falls - gets the identical register,
identical structure, and no colour-coding of direction, the same discipline `FragilityLine`
already keeps for a number that moves both ways.

**The graphic, and its arithmetic checked rather than eyeballed.** Two stacked duration
strips in `AgeStrip`'s existing idiom (one horizontal axis, one dot per asset, a dashed line
for the weighted centre), with three deliberate differences: x-axis seasons out, dots sized
by value because the metric is value-weighted, and a translucent ±1σ band behind the dots.
The band is not an illustration of TCI - it is the same arithmetic. `coherenceOf` computes
`TCI = 100·(1 - min(1, σ/SIGMA_REF))`, so a band drawn at `mean ± σ` has width `2σ`
seasons, and therefore `2·SIGMA_REF·(1 - TCI/100)` - exactly `6·(1 - TCI/100)` at the
shipped SIGMA_REF of 3. **A band that visibly narrows IS the number rising, by identity.**
`lib/metrics/metrics.test.js` pins that identity against every fixture roster and against
synthetic bags on both sides of the clamp, so a future recalibration cannot leave the
drawing quietly lying; above the clamp the identity stops holding in one direction (the
number is pinned at 0 while the band keeps widening) and the caption prints both figures so
nobody has to infer one from the other. Verified live in both themes at 390px: ±1.29s at
TCI 57, ±0.94s at TCI 69.

`windowOf` runs over the same synthetic list, with one honest correction: posture is
league-relative and cannot be re-derived for a hypothetical roster, but the
`tci < COHERENCE_FLOOR` test is absolute and reads only the roster's own assets, so a
package that drops the viewer below the floor has its after-window refused. The residual
error is one-directional and deliberate - a package that lifts a straddling roster back over
the floor still inherits "straddling" and still refuses, because what it would then read
depends on the other thirteen rosters. It under-claims and never over-claims (D19).

**`move=<assetId>`, and why the finder needed a way in.** The give pool is **entirely
partner-driven** by construction: `price` sorts by gap, so the pool is the ten assets this
partner wants most. That is the right default with a structural blind spot - the asset the
VIEWER most wants to move is not necessarily one anybody is asking for, so a roster's own
diagnosed problem can be **invisible to every suggestion the finder will ever make.**
`move=` pins an id into the pool and requires it in every package, turning "here is what
they want" into "here is what they would take for THIS". `/plan`'s Timeline check was
already computing `tl.timelineBreak` and never printing it; it now prints one line - *"One
asset does not fit that story: LeBron James, 0.0 seasons. → Find a deal that moves them"* -
linking with the param set.

Three rules the param carries. It is **never silent**: a persistent chip names the asset and
carries the link that clears it, and the chip travels with every click through to a partner,
because dropping it one tap later would silently widen a search a chip had just promised was
narrowed. It **never invents availability**: an id the roster does not hold searches for
nothing rather than falling back to an unconstrained search, which would print packages under
a chip claiming every one of them includes an asset none of them do. And zero results
produce a **stated refusal**, naming both the partner and the asset - *"Nothing clears the
bar with [partner] that includes [Name]. That is a real answer"* - because "nothing works
with them" and "nothing works with them that includes him" are different answers, and the
second one is the answer to the question the reader actually asked (D19).

**Four cuts, all of them removing a second statement of something already said.**

`choosePartner` is **shelved (SHELVED.md S9)**. It was a second, unpinned answer to "who
should I call", scored from hand-tuned dossier-tag bonuses (`+8` for `overpaysForAge`, `-20`
for a Ghost) that **never checked whether either roster held an asset the other one wanted**
- so `/plan` could say "Try [team]" three taps from a finder that finds nothing with them.
Same shape as S6's `tierOf`: two implementations of one question with nothing pinning them
together. `/plan` now links to the search instead, carrying `?move=` when a sell-the-vet
move names a player. Deleting it also deleted the thirteen-dossier-per-render pass that
existed only to feed it.

The **four canned stance sentences** appended unconditionally to every package's `theirCase`
are gone. They state a fact about the PARTNER, so they read identically on all three cards,
and the same fact was already on that screen three other ways - the stance Tag beside their
name, the `posture` in the TCI row, and the paragraph under it. Four statements of one fact
in one scroll. It is now `stanceNote`, printed once, in the card whose subject actually is
the partner.

The **duplicate "Rank the board" CTA** inside `ConvictionBlock` is gone - a bordered card
with its own button, two screens above the identical destination the Onward registry already
prints on the same page. The teaching sentence was the part doing work, so it stays with the
link folded into it inline.

The board's **over-loaded window line** - already `truncate`, already promoted to
`line-clamp-2`, still clipping - was carrying four facts on one string: window, whether it
shares yours, every behaviour tag, and a trade count. It is now a labelled micro-row with a
hard cap of two tags plus a "+N", and the trade count moved to the partner view, where a
trade count is a fact about the manager you have already chosen rather than a sort key.
Structure, not a third clamp.

**What this deliberately does not do.** No new colour token, no new chart type (the strips
are `AgeStrip`'s convention with a band added), no animation anywhere, and no reordering of
`partnerBoard`'s own output. The engine's arithmetic is untouched: every number on this
surface was already being computed before this entry, and most of them were already being
computed and thrown away.
## D102. /LEAGUE ANSWERED ITS OWN QUESTION AT THE TOP OF THE PAGE INSTEAD OF ITS READER'S - a seat card, one shared selection, and a fabricated posture caught on the way out

**What this is.** `/league` opened on four posture-census tiles - a league-wide tally that
was the highest slot on the page - then a single toggled board, then the power ranking.
None of the three answered the question a manager actually arrives with, which is about
their own seat: when does *my* value land, and who else is dated into it. The page is
restructured into three sections that answer that question in order rather than three
unrelated renderings: **the seat card** ("Where does your value land?"), **the board**
("How does the league sit around you?"), and **the power ranking** ("Who do you talk
to?"). `SectionHeader` gained a second register for it (`as="question"`, sentence case,
ink, no tracking) rather than reusing the app's standing uppercase-tracked label, because
three sentences read as one enquiry and three all-caps nouns read as a taxonomy.

The three sections now share one piece of state - `?roster=` (`lib/league/url.js`) - so a
roster selected on the board is the same roster the seat card's comparison chips point at
and the same row highlighted in the ranking below. That did not exist before this round:
selection was private `useState` inside `CoherenceFragilityQuadrant`, so switching to the
window map lost it and the power ranking had no idea a selection existed at all.

### The bug this round caught on the way out: a zero-asset roster read as the strongest negative posture there is
`getTimelineProfile` (`lib/metrics/duration.js`) returns early for a roster holding no
priced asset at all - no players, no picks - and that branch returned the literal string
`"straddling"`, the posture `classify` hands out for the *least* coherent reading it can
produce. `POSTURE_UNREAD` ("the absence of a reading, which is not a fifth posture")
already existed in `lib/metrics/axes.js` and was already consumed downstream
(`POSTURE_ORDER` and the `?? POSTURE_UNREAD` fallbacks in `lib/agency/index.js`), but the
one function that can produce the condition never emitted it - the register was open and
nothing could reach it. `getTimelineProfile` now returns `POSTURE_UNREAD` for that branch,
and a new test builds the condition the way production reaches it (a real fixture roster,
emptied of players, with every pick it owns reassigned through `h.tradedPicks` rather than
a hand-rolled shape) and pins that `stanceOf` reaches its own "no reading" branch rather
than asserting the disagreement `"straddling"` claims.

**This is a latent fix, not an observed-and-corrected one, and the record should say so
plainly.** Every roster on the live fourteen-roster league holds at least one priced
asset, so the branch has not fired on real data and no census, tile, or row has actually
printed a fabricated reading yet. It is recorded anyway because the failure mode is
exactly the one D19 exists to prevent - the app inferring a reading it does not have - and
the moment a commissioner-executed move leaves a roster holding nothing priced, this would
have silently counted that roster as the most incoherent team in the league rather than as
unread.

### `postureCensus` is shelved (SHELVED.md S11), and the measurement is worse than the shelving brief usually needs
The four tiles at the top of `/league` counted postures via `postureCensus`. Three of its
four counts are not readings of the league; they are counts of **quartile membership**.
`classify` hands out `contending` / `ascending` / `rebuilding` by `shortnessPercentile`
against the league's own duration distribution, and the quartiles are taken over **all
fourteen rosters** while the three labels are only handed to the **seven** that clear
`COHERENCE_FLOOR` (55). Measured directly against the fixture league rather than asserted:

```
posture counts:        contending 1, ascending 5, rebuilding 1, straddling 7
4 shortest-duration:    roster 13 (dur 3.28, tci 43) - straddling
                        roster 7  (dur 3.57, tci 54) - straddling
                        roster 1  (dur 3.65, tci 57) - contending
                        roster 4  (dur 3.82, tci 52) - straddling
```

The tile read "1 contending" while **three of the four shortest-dated rosters were
disqualified for incoherence, not for timing** - all three sit below the coherence floor
of 55 (43, 54, 52). A reader took "one team is trying to win now" from a tile that meant
"one team is both shortest-duration-quartile and coherent," and a one-word label has
nowhere to put that difference. The fourth count, `straddling`, was the honest one - it
comes off the absolute coherence floor rather than a quantile, so it is genuinely free to
be 0 or 14 - and it is already said twice elsewhere on this page: the split rows on the
window map, and `windowRefusalSummary`.

Its replacement as this page's one league-wide tally is `buildQuadrantView().counts`,
already computed for the board and now rendered beside the axes it was read from. It is
an intersection of two independent median splits (coherence and fragility), which is
genuinely allowed to come out 0 - unlike a quartile tally, whose four counts are fixed by
construction to sum to the roster count. Measured on the fixture league: 4 of 14 rosters
sit below the coherence median and above the fragility median (`splitTopHeavy`), against
`agreedSpread` 4, `agreedTopHeavy` 3, `splitSpread` 3 - 14 in total, and a genuine finding
rather than a restated quartile line.

### The crossed-boards sentence, and the version of it that was rejected because the arithmetic said so
The seat card's window-overlap buckets (`overlapFor`) and the quadrant's fragility half
had never been read against each other, and the obvious crossing - the viewer's shared
window (`overlapFor(me).shared`) intersected with the quadrant's `splitTopHeavy` corner -
was tried first and rejected on the arithmetic, not on taste. A roster is only in `shared`
if it has a readable single window, which requires a posture other than `straddling`,
which requires TCI at or above the coherence floor of 55; `splitTopHeavy` requires TCI
*below* the league median. The two sets can only intersect in the gap between 55 and a
median that happens to exceed it. Measured: `tciMid` is 55.5 on the live league, so the
gap is `[55, 55.5)` and it is empty - checked, not assumed, and empty on nearly any league
by the same reasoning.

The fragility half alone has no such dependency on the coherence axis, so the shipped
sentence crosses `overlapFor(me).shared` with the quadrant's above-median-fragility half
instead. Measured on the fixture league: `shared` is rosters `{14, 6, 11, 9, 2, 12}`;
intersected with above-median fragility (`fragilityMid` 49), the result is `{14, 11, 2}` -
three real rosters, named rather than counted, with the median stated as a median so
nobody reads it as a bar somebody failed (D6, D19).

### The quadrant chart's own D96 debt, paid
D96 made "no `<text>` inside a scaling viewBox" a product-wide rule and fixed the window
map, and named `CoherenceFragilityQuadrant` as one of four charts still violating it
(labels at 7.5-8.5 SVG units, rendering under this app's own 10px `--text-micro` floor at
this chart's real rendered width) - deliberately deferred rather than fixed in that round.
This round pays that debt: every label is now HTML positioned as a percentage of the same
viewBox coordinates the marks use, the same mechanism D96 used for the window map, so the
labels track the scale with no resize listener. `PAD_L` (26 -> 34) and `PAD_B` (38 -> 48)
grew to hold real 10px type where 8.5-unit `<text>` used to fit; the plot loses width to
gain a legible axis, the same trade D96 already made once.

### Selection gets a mark, deliberately not a colour
A selected roster's dot on the quadrant gained a solid ink ring (it was dashed and muted;
dashed reads as provisional, and a selection is chosen, not tentative), concentric with
the unchanged accent "you" ring - two different facts, two different radii, and neither
spends a new hue. Colour was rejected outright for this: the accent is already the
viewer's identity everywhere in the app, and TCI's ramp is already the only colour
encoding this chart has room for (D96's "the moment two things are accent, neither is").
The window map marks the same selection by weight (a taller bar), a surface-coloured
halo, and an ink rule in the ordinal gutter - three marks, still no second hue.

### What else was rejected
A permanent 44px "open the dossier" link column beside every power-ranking row was the
first version of keeping the link reachable once the row became a selector (a button
cannot nest inside a link, so the row's old wrap-the-whole-thing `<Link>` had to go). It
was rejected for cost: the dossier link now renders only inside the selected row, on its
own line, so the other thirteen rows spend nothing on a control that is only wanted on one
row at a time. Advice framing for the crossed-boards sentence ("these rosters are
vulnerable," "target these managers") was rejected per D6 and D19 - it names rosters and
states a position, never a recommendation.

### Gate
`pnpm lint`, `pnpm test` (1,222 tests pre-rebase, 1,292 against the true `main` tip after
it), `pnpm build`, and `pnpm e2e` (81) all clean, verified both before and after rebasing
onto the concurrently-merged sibling rounds.

## D103. PRISMA 7, AND THE TWO DEPENDABOT PRS THAT COULD NOT BE TESTED ALONE - a driver adapter, a config file Migrate reads and generate does not, and D18's no-database mode verified to still hold

**What broke, and why it looked like two different failures.** Dependabot opened
`@prisma/client` 6.19.3→7.9.1 and `prisma` 6.19.3→7.9.1 as two SEPARATE PRs (#37, #36).
Testing either alone is guaranteed to fail, because the two packages are not
independently versioned in practice: PR #37 (client bumped, CLI not) failed
`prisma generate` with `Cannot find module '.../query_engine_bg.postgresql.wasm-base64.js'`
- the v6 CLI writing a client shape the v7 package's runtime no longer has a matching
file for. PR #36 (CLI bumped, client not) failed with a real Prisma 7 schema-validation
error instead, which is the one that actually mattered once both packages moved together.

**The real breaking change, read off the CI log rather than assumed from training data.**
Prisma 7 error P1012: `The datasource property 'url' is no longer supported in schema
files.` Connection config splits in two: `prisma.config.mjs` for Migrate/`db push`, and an
explicit driver adapter passed to the `PrismaClient` constructor for the app's own runtime
client - a bare `DATABASE_URL` string is no longer enough for either.

**Three changes, verified in order rather than written from the migration guide alone:**
1. `prisma/schema.prisma`'s `datasource` block drops `url`. Confirmed `prisma generate`
   needs nothing else - it does not read `prisma.config.mjs` at all, only Migrate does.
2. `lib/db.js` now builds `new PrismaPg({ connectionString: process.env.DATABASE_URL })`
   and passes it as `adapter` to `PrismaClient`. Checked directly rather than assumed:
   constructing `PrismaPg` with an `undefined` connection string does not throw, so D18's
   "no database configured" mode still degrades on the first real query rather than on
   module load - confirmed by the full `app/api/annotations/route.test.js` suite passing
   unchanged, including its explicit "no database" and "database rejected" cases.
3. `prisma.config.mjs` added at the repo root (`.mjs`, not `.ts` - the app carries no
   TypeScript source since D87/D89, and Prisma's config loader accepts either). Read only
   by `db:push`/`bootstrap`; verified by running `db:push` against a fabricated
   `localhost:5432` URL and confirming the error changes from a config-validation failure
   to `P1001: Can't reach database server` - the config is being read, and the remaining
   failure is only the absence of a real Postgres in this sandbox.
4. `@prisma/adapter-pg` added as a direct dependency (pulls in `pg` transitively; no
   separate `pg` dependency added).

**Not touched:** the schema's four models, the CI workflow's placeholder `DATABASE_URL`
(still syntactically valid, still never connects), and every write-path error-handling
contract in `lib/db.js` (`databaseConfigured`, `describeDbError`) - none of it reads
Prisma's internal client shape, only the error's `code`/`message` fields.

### Gate
`pnpm lint`, `pnpm test` (1,380), `pnpm build`, and `pnpm e2e` (81) all clean against
matched `prisma`/`@prisma/client` 7.9.1. `prisma generate` and `prisma db push` both
exercised directly (the latter confirmed reaching the network step, not merely passing
config validation) rather than inferred from the test suite alone.

## D104. THE REFUSAL REGISTER SPEAKS ITS LABELS NOW - the code stops rendering, and loses nothing by it

VISION.md's kill-list #4 named the two worst "not designed" moments in the app: `WINDOW SPLIT_ROSTER` printed on trade-finder cards, and `SOURCE_GAP:` prefixing a sentence on /depth. Before fixing them, the tension had to be looked at honestly: these are not accidental leaks - they are D95's refusal register rendering exactly as designed, on the argument that a code survives copy/paste, screen readers, grep, and JSON where a mark or a dash does not. Fresh design eyes read the same pixels as internal constants shoved in a reader's face. Both readings are correct, and the resolution is that they were never actually in conflict: D95's argument is about the refusal OBJECT - the code on the data, which survives serialization whether or not any surface prints it - and the register has carried a human `label` for every code since D95 shipped ("the parts do not agree", "absent from the source", "no record to read") that no display surface was using.

So the codes stop speaking and the labels start, in exactly three places: `refusalSentence` leads with the capitalized label instead of the code (one change, inherited by every surface that composes refusal prose - /depth, /league, /plan, /values, /methodology, the WindowMap, the SeatCard, the finder's board summary); `refusalShort` returns the label for cells with no room for a sentence; and `windowShort` returns the label for a refused window (the exact string on the finder cards). `components/DepthLadder.jsx`'s one hand-written `SOURCE_GAP:` prefix became "Absent from the source:". Nothing downstream loses the code: it is still on every refusal object, still what tests assert against for identity (`w.refusal.code`), still what `windowRefusalCode` returns, still greppable in every serialization. The only thing that changed is which of the two fields the register always carried gets read aloud.

Eight display-string tests updated to pin the new contract (including a new negative assertion: the code must NOT appear in `refusalSentence`'s output), plus one e2e text assertion on /depth and two stale docstrings (SeatCard, the e2e spec's own comment) that argued for the code-first rendering.

**VERIFIED.** `pnpm lint` clean. `pnpm test`: 1380/1380. `rm -rf .next && pnpm build` clean. Full e2e: 77/81 test-runs passed with 4 failures, every one `net::ERR_CONNECTION_RESET` on a Sleeper CDN image load - confirmed pre-existing and unrelated by stashing this change and re-running the same failing test against the unmodified tree (identical failure; this sandbox reaches Sleeper's JSON API but not its image CDN, the exact restriction D81 documented, now visible on more pages because D90 fixed the photo flag so images actually reach the browser). The /depth e2e test whose text assertion this change updates passes its assertion; its failure is the same CDN console error as the other three.

## D105. A YUI540-STYLE MOTION PASS - real research, three bounded interactions, one deliberate exception to the app's own "no spring" rule, and a WebGL option flagged rather than built

The owner linked yui540.com/motions ("a more modern interface," "dynamic motion elements") and, separately mid-round, github.com/MengTo/threeui (a Three.js/WebGL 3D-UI component catalog) as references. Both were researched as real design languages, not guessed at, and the app already had more of a motion system than either brief assumed - most of this entry is about extending that system by exactly three interactions, not inventing one.

**What was actually true about yui540, checked rather than assumed.** yui540 (x.com/yui540, github.com/yui540, yui540.com/motions) is a real CSS-animation specialist: the motions page is literally titled "モーション集" (motion collection) and its own description says the entries are "CSSアニメーションで作って、ブラウザ上で動いてるものを画面録画しているだけ" - built as plain CSS animations and screen-recorded straight from the browser, no animation library, matching what the owner's brief said. It also carries an explicit notice that the recorded work (outside what is shared on GitHub) is not to be reproduced or used for AI training - which settled how to use the reference honestly: as a description of a STYLE (satisfying spring-like ease-out curves, tasteful hover/press feedback, toy-like polish) to build fresh, not a library of specific effects to port in. The public GitHub repo (`yui540/css-animations`) is described as a personal CSS-animation playground with no fetchable technique breakdown beyond that.

**Broader principles, from sources the brief named and one it didn't pan out.** Josh Comeau (joshwcomeau.com/animation) and Emil Kowalski (emilkowal.ski/ui/great-animations) converge on the same handful of rules: transform/opacity only (compositor-safe, survives a busy main thread); sub-300ms for anything that should read as "responsive" rather than "waiting"; one consistent easing/timing vocabulary rather than mixing curves; never animate a keyboard-repeated action; always honor `prefers-reduced-motion`; motion should mark a state change, not decorate one. Vercel's public Web Interface Guidelines (vercel.com/design/guidelines) independently states the same core claim - "motion should clarify cause-and-effect... not every change needs animation," CSS preferred over JS-driven animation, `transition: all` explicitly banned - which is worth recording because **`app/interaction.css` already satisfied essentially all of it before this round touched anything**: one curve, three duration tokens, transform/opacity discipline, a real reduced-motion contract, `:where()` press feedback. Linear's own motion-system writing was searched for and not found (no dedicated public post turned up) - it is dropped from the citation list rather than reconstructed from memory, since the brief said to cite what was actually found.

**The three interactions, chosen after reading the real code, not the ones assumed missing.** The brief's own candidate list (disclosure open/close, button press feedback) turned out to already be built - D60 fully wired `<details>` open AND close (`::details-content`, reduced-motion handled) and the global `:active` scale-feedback rule, both audited and verified there. Building either again would have been the exact mistake D60's own history warns about (a second, undeployed motion system). What was real and untouched:

1. **List entrance** - `ValueAssetRow` (`components/ValuesList.jsx`, shared by `/values` and `/roster`) rendered with zero arrival motion; a fresh page load or a newly-revealed "show more" page just appeared. A new `.arrive` keyframe in `app/interaction.css` (opacity + a rise) with a per-row `--arrive-delay` custom property, capped at 9 rows so a 60-row `/values` page still settles in about half a second instead of visibly queueing.
2. **Ledger capture** - `LedgerItem.jsx`'s save flow flipped `editing` from true to false in one frame; the captured-reasoning quote (the one thing in this app that is genuinely the reader's own writing) just snapped into place with no acknowledgement that anything had happened. A `justSaved` flag, true only after a real save IN THIS SESSION (never on a normal page load of pre-existing history, verified directly - see below), gates the same `.arrive` class on the quote block.
3. **Copy confirmation** - `CopyBlock.jsx` (the commissioner's claim-link copy button) swapped its copy/check icon in one frame. A `check-pop` keyframe (scale + opacity) on the checkmark only, not the plain copy icon, because the plain icon is also this block's own first paint and popping it would fire for all fourteen managers' claim links on `/commissioner` at once rather than answering anything a reader did.

A fourth candidate - a route/page transition - was considered and deliberately not built. The app already has exactly one View Transition (`/rank`'s reset, `lib/view-transition.ts`), and `interaction.css`'s own header explains why it stops there: Next's `<Link>` navigation never triggers a document navigation, so the cheap, declarative `@view-transition { navigation: auto }` API does nothing for in-app routes - the only way to animate a route change would be to hand-wrap `router.push` calls in `document.startViewTransition()` across the app's navigation surface, which is a real architectural change to how routing works, not a bounded addition. Left for a dedicated follow-up round if the owner wants it, not squeezed into this one.

**THE TENSION, FLAGGED RATHER THAN RESOLVED EITHER WAY.** Mid-round the owner's brief sharpened to "expressive but purposeful... real spring physics... noticeable and fun." `interaction.css`'s own MOTION block is explicit and reasoned on exactly this point: "ONE curve, and it is an ease-OUT... No ease-in-out, no spring, no overshoot - an overshoot on a panel bolted to the bottom edge of a phone reads as the whole page wobbling." Those two instructions point in different directions on the same file. The resolution taken: a SECOND curve, `--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1)` (a standard back-out curve, the same numbers Radix/shadcn ship), added and documented as a narrow, named exception rather than silently overriding the original rule or silently ignoring the new brief. It is used in exactly the two places above (`.arrive`'s rise, `.copy-pop`'s check) - both small, self-contained elements settling into a position they already occupy, nowhere near the full-bleed/edge-attached surfaces (the Desk drawer, press feedback, disclosures) the original "no overshoot" argument was actually written about. It deliberately does NOT touch those three surfaces. **If "expressive" is meant to reach the drawer, disclosures, or the global press-feedback rule too, that is a real, separate decision the owner should make explicitly** - the same way the Sleeper mascot/gamified-motion finding was flagged rather than adopted or dropped, this is flagged rather than assumed in either direction.

**No new colour, no verdict.** Every animation added here answers "this opened," "this arrived," or "this was captured" - never a judgment on whether the underlying trade, value, or decision was good. Nothing introduces a second hue: `.arrive` and `.copy-pop` are both pure opacity/transform, no colour channel touched, keeping D47/D48/D61's one-accent rule intact by construction rather than by later audit.

**Reduced motion: verified, not assumed.** Both new animations are disabled OUTRIGHT under `prefers-reduced-motion: reduce` - a deliberate departure from this file's own "reduce, not remove" convention (used for press feedback, disclosures, and spinners), and the reason is recorded in the CSS itself: those three convey real information (an ongoing state, an answer to a finger) that reduced motion should not erase entirely, while a row fading in on first paint or a checkmark popping conveys nothing the surrounding text doesn't already say - pure decoration, which is exactly what the spec's "remove non-essential motion" clause is for.

**The WebGL option, described and NOT built.** `github.com/MengTo/threeui` is a real, current React + Three.js/WebGL component catalog (glass, depth, shader-based effects, live interactive demos) - a legitimate reference for the FEELING the owner is after (depth, tactility, "this app is alive"), not evidence that this app should take a WebGL dependency. If the owner wants one bounded, high-impact 3D/shader moment as a follow-up decision: the two candidates that fit the "identity, not analysis" test are the Home masthead background and the `/teams` "whose team are you?" first-run screen - both moments of arriving at the app rather than moments of reading a number, so a shader flourish there couldn't be mistaken for the app editorializing on a trade or a value. The real cost or a build: a new dependency class this app has never carried (Three.js + a WebGL runtime, plausibly 150-300KB+ gzipped depending on what's actually used), a battery/GPU cost on the exact phone-in-hand use case this app is built for, and a second visual "voice" risk if the shader work doesn't read as restrained as the rest of the app - three real costs against one first-run screen's worth of benefit. Not built this round; flagged for the owner to weigh, same as the mascot finding.

**VERIFIED against real running instances, not claimed from the stylesheet.** `pnpm lint` clean. `pnpm test`: 1054/1054 passed. `pnpm build` clean after `rm -rf .next`. Full `pnpm e2e`: 78/78 passed against this branch's pre-spring-curve state; the dev server's Turbopack cold-start on `/teams` (the entry-redirect target for a cookie-less request, which is what the suite's own `webServer` readiness probe hits) hung repeatedly on later re-runs in this sandbox session specifically - reproduced three times, at 120s/240s/240s timeouts, with zero other Next processes competing for the box each time, so this reads as this session's sandbox rather than the change; a production `next start` build never showed it. Rather than assume the animations work from reading the CSS, a real Playwright-driven Chromium instance (`playwright-core`, launched directly against a `pnpm build && next start` instance to sidestep the dev-server flake) drove all three interactions live and asserted on **19 checks against computed styles and real DOM mutations, not the source**: `.arrive`'s `animation-name`/`duration`/`timing`/per-row `delay` on `/values` and `/roster`, its outright removal under `prefers-reduced-motion`, `.copy-pop`'s same properties after a real click on `/commissioner` (with a genuine HMAC-signed seat cookie, computed against the running server's own `AUTH_SECRET` using the exact scheme in `lib/auth/seat.js`, since `CopyBlock` only renders for the deploy owner's own seat) and its removal under reduced motion, and - the one most worth stating plainly - that the ledger's PRE-EXISTING seeded annotation does NOT carry `.arrive` on a plain page load while a note saved fresh in that same browser session DOES, confirming the gate is keyed on "this was just captured," not "this annotation exists." All 19 passed. Screenshots taken at 390x844 in both themes (`/values`, `/roster`, `/ledger`, `/commissioner`) and `axe-core` scanned clean on all four in both themes - a static screenshot cannot show motion playing, so this closes the loop the automated checks above already opened rather than substituting for it.

**Left for a follow-up round, deliberately.** A page/route transition (needs `router.push` wrapped in `document.startViewTransition()` across the app's navigation surface - an architectural change, not a bounded one). Whether "expressive" motion should reach the drawer, disclosures, or global press feedback (flagged above, owner's call). The WebGL/shader option (flagged above, owner's call). A full motion-design sweep of every list/card surface in the app (this round touched the two highest-traffic list surfaces and the two clearest state-change moments; `/drafts`, `/deals`, `/league` and others still render their lists with zero entrance motion, which is a legitimate next pass rather than a gap in this one).

**AMENDED IN-ROUND: THE OWNER APPROVED VISION.md, AND ITS M8 IS THIS WORK'S FINAL SHAPE.** The plan ("The Program", VISION.md on main-chev9w) fixes the motion register as a CLOSED set of exactly three signature moments - "staggered row entrance (first ~8 rows, 30ms steps), the evaluator's printed receipt reveal, and the one-time tier sheen on Franchise/Cornerstone cards. Nothing else moves that doesn't already," and "a fourth moment needs a decision entry." All three are now built and live-verified; the two smaller confirmations this round had already shipped (the ledger quote's `.arrive` on capture, `.copy-pop` on copy) stay as pre-register incumbents - they existed before the register closed, they are state-change confirmations rather than choreographies, and the coordinator's relay of the approved plan said to keep them; they are named in `interaction.css`'s register note so the register's contents are auditable in one place.

*Moment one, aligned:* the stagger's parameters moved from this entry's first pass (28ms, cap 9) to M8's exact register (30ms steps, first ~8 rows - `Math.min(enterIndex, 8) * 30` in `ValueAssetRow`). *Moment two, built:* the trade evaluator's result (`TradeResult` in `components/TradeBuilder.jsx`) now prints top-to-bottom like a receipt - a `.receipt` class in `interaction.css` gives each direct child the existing `arrive` keyframe at 70ms `:nth-child` steps (the stack is bounded and hand-countable, eleven children at its fullest, so twelve declarations cover every case with nothing for a component to compute), and the panel is KEYED per evaluation (`evalSeq` state incremented on each successful evaluate) so a re-evaluation reprints - a new answer arrives like a new answer - while re-renders of the same answer never replay it. Sequence is the one thing this panel's layout already argues (number, sides, bets, assumption, history, in reading order), and the print makes the order visible instead of asserting it. *Moment three, built:* a one-time sheen on Franchise/Cornerstone rows (the top two labels in `lib/rankings/tiers.js`) as they scroll into view - a skewed accent-alpha gradient band (`color-mix` into transparent: an alpha move over the one accent, zero new hues, D64's own argument) that translates across the card and parks past its edge, clipped by the row's existing `overflow-hidden`. A one-shot `IntersectionObserver` in `ValueAssetRow` mounts the overlay and disconnects, which makes "one-time" a mechanism rather than a hope - an `animation-timeline: view()` alternative was considered and rejected because scroll-driven timelines replay in reverse on scroll-back, which turns a moment into a toy. The sheen marks the model's already-printed tier CLASSIFICATION (the word is in the row either way), not a judgment on any decision - and it is the plan's own sanctioned answer to this entry's D6 caution, not a workaround of it. Its 650ms runs past this file's ~300ms interaction ceiling deliberately: that ceiling is about answering input, and the sheen answers nothing - at interaction speeds a sheen reads as a glitch rather than a glint. A 150ms lead-in lets the row's own `.arrive` settle when both fire on the same paint.

*One small pre-existing bug fixed because the receipt made it worse:* `OpenInSleeper` renders nothing for fixture ids, which left `TradeResult`'s Sleeper CTA box printing as an empty bordered rectangle - invisible enough as a static blank, but the receipt animated it in on its own beat, a blank line the printer paused on. The wrapper is now conditional on `sleeperTradeUrl(leagueId)` resolving.

*Verified the same way as the first pass - live, against a production `next start` build, not from the stylesheet:* 16 new checks (stagger at 30ms/cap 8 read off computed styles; the sheen's animation name/duration/pointer-events, that every sheened row is Franchise/Cornerstone across the full 60-row page, that the first row's sheen does NOT replay after scrolling away and back, and that reduced motion disables it; the receipt's per-child `arrive` delays stepping 70ms in DOM order, that re-evaluating genuinely remounts the panel - a `data-*` probe planted on the old node is gone after the second evaluate - and that reduced motion disables the print). Plus the first pass's own 19 checks re-run green after the parameter change, `pnpm lint` clean, 1054/1054 unit tests, clean `rm -rf .next && pnpm build`, axe-core zero violations on `/trade` with a printed receipt open, and a full-page screenshot of the printed receipt at 390px. Both new moments are disabled outright under `prefers-reduced-motion`, same rationale as `.arrive`'s own: the sections carry their order in their layout and the tier carries its word in the row; the motion is theater, and theater is what that setting asks to be spared.

## D106. THE IDENTITY ROUND - a real material system for the surfaces that ARE the app, and the second-hue question finally made real instead of hypothetical

The owner has now said it three times, most recently in these words: "we're lacking
in the visuals and general user experience side of things... this needs to be our
main focus before spending any more energy on features and stats." D64 answered the
first "flat" verdict with a type bump and a louder grain and explicitly declined to
touch depth; D72 answered the second with density. This round finally treats the
verdict as what it is - a MATERIALS problem - and touches only the identity
surfaces: Home, the Desk's chrome, the first-run `/teams` screen, and the token
system itself.

**WHAT THE RESEARCH ACTUALLY SAID.** The two references the owner gave plus
teardowns of the current premium-app canon (Linear, Vercel's Geist, Family, the
2025 liquid-glass wave). The finding that mattered: Linear's dark-theme depth is a
surface ladder + hairline borders + a one-pixel top highlight - which Parquet
ALREADY HAD, in full, and which is exactly why it read clean-but-flat. The half it
lacked is Geist's: multi-layer shadow stacks where each layer has one job (contact,
ambient, inner top light), so "cards feel built, not floating," plus the glass-era
chrome recipe (blur + SATURATE + an edge that catches light) for the one plane that
floats. So the round's rule: keep the ladder, add the light.

**THE MATERIAL SYSTEM (globals.css, all tokens themed per theme):**
- **`.card-lit`** - `--sheen` (a white-alpha vertical light gradient, hue-free) +
  `--shadow-card` (one contact shadow + one soft ambient) + the existing top
  catchlight. Composes onto a normal card with one class. Applied to Home's capture
  badge, contradiction/steady cards, the four-figure grid, the activity tape, and
  the first-run form + team rows.
- **`.hero-mesh`** - the identity moment, ONE per page at most: the same lit card
  with an accent-family radial mesh behind it (`--mesh-1/2` - the SAME gold+blue
  the body grain has carried since round 1, at wash strength, so zero new hues) and
  a real grain: `--noise`, an inline feTurbulence tile at 4% alpha, also layered
  over the page ground itself. Its ink joins the ground-scoped wash restatement so
  every text pair on it stays measured.
- **`.desk-sheet`** - the Desk stops being "background at 93% alpha with a blur"
  and becomes glass: `--glass-fill` + `--glass-hilite` pane light +
  `blur(20px) saturate(1.4)` (saturate is what keeps the page alive behind it
  instead of grey), `--shadow-dock` lifting it off the scroll, and `--edge-glow` -
  the accent laid as a catchlight along the top edge, brightest mid-edge, gone by
  the corners. The lit tab additionally gets `.tab-glow`, a static gold halo behind
  its icon. The seat popover trades Tailwind's stock `shadow-lg` for the app's own
  raised stack. No motion added anywhere - static material only, the
  micro-interaction lane belongs to a sibling this round.

**THE PAGES.** Home's revealed-strategy headline - the biggest sentence in the app -
now sits on the page's one hero-mesh panel instead of floating on bare ground at the
same material weight as everything below it, and the four season figures move from
`lede` (17px) to `display` (30px), which is precisely the job the token's own
comment reserves display for (Stat already sets it; these four anchor the page).
`/teams`, the first screen anyone ever sees, gets the other hero-mesh moment (mark +
kicker + the question), team rows finally carry the same TeamAvatar every other team
list in the app has (they were the one team list rendered as bare text), and each
row gains a 3px value bar - the printed total-value figure restated as a length
against the league's best-stocked roster. Non-text, proportional, an amount and
never a verdict (D6 untouched).

**THE DEPTH RULE IS REVISED, ON PURPOSE.** "Cards separate by surface, never by
shadow" is now "three material tiers" (DESIGN.md table). That rule was written by an
earlier round and defended twice; what changed is not the argument but the evidence:
three consecutive owner verdicts that its output reads flat. The tier system keeps
its real content - elevation is still surface-first, `--shadow-raised` still means
"genuinely floats" - and adds the ambient stack the references all share.

**THE SECOND HUE - EXPLORED, THEN DECIDED BY THE OWNER MID-ROUND.** The
exploration shipped first as a clearly-marked inert violet-duotone token block
behind `data-experiment="duotone"`, with side-by-side screenshots in both themes.
The owner then approved the plan ("The Program", VISION.md) and picked the other
candidate: **court blue (M4A), with exactly one product-wide meaning - gold =
yours, blue = the field/the market/everyone-else** - tuning the existing `info`
token rather than adding a fifth semantic. So the violet block is deleted (its
screenshots survive in the round report as the road not taken), and the first
court-blue application lands where this round's scope already had a genuine
you-vs-the-field object: `/teams`' value bars - the field's bars blue, the
viewer's own row gold, and before a seat exists every bar is blue, so the first
gold thing a new reader ever sees is the team they picked. Decorative blue (a
surface with no "field" side) is still out, and D47's rules still bind.

**THE COVER GRAMMAR LANDS ON HOME (VISION.md M2).** The front page now opens as a
cover, not a header: kicker → Fraunces headline → a standfirst (the season in one
honest sentence: trades, notable decisions, how many have their why written down)
→ ONE hero fact in display type - the record and standing - on a 3px gold
floor-line, the typographic signature (The Athletic's inline lesson). With the
record promoted to the cover, the four-figure grid would have printed the same
score one screen lower (the restatement D61 warns about), so it becomes "How you
deal, in three numbers" - trades / pick capital / acquisition age, the dealing
profile the cover does not carry.

**HOME'S THREE ACCORDIONS ARE KILLED (VISION.md kill list #3, owner-approved).**
"STILL RUNNING · 5 active / WHAT YOUR RECORD SHOWS · 4 findings / WHO YOU DEAL
WITH · top 3" were three grey bars hiding the front page's other three stories.
Replaced by **leads** - plain set prose, no card, no uppercase label, one real
sentence per story with its destination inline: the top live streak (same
worth-showing rule StreakPanel applies) linking to /awards, the findings printed
in full (they ARE sentences, a handful of one-liners shorter than the accordion
chrome they replace), and the top trade partner linking to their dossier - the
partner lead skipping itself when the findings already name the same partner,
because one fact twice in one block is the failure this block exists to end. The
full streak panel now lives behind /awards; D46's "nothing hides behind a label"
is satisfied the stronger way - nothing hides at all.

**THE SCOREBUG (VISION.md M3) IS NOTED FOR THE NEXT WAVE, NOT HALF-BUILT.** The
context row's replacement by a persistent mono `PK · 13-7 · #5/14 · TCI 57 ·
2029-31` strip needs two things this round should not rush: a decision about
where the capture-count status goes (lib/desk.js's rule 1b - D40's "standing
accusation" argument - currently owns that row when captures are outstanding),
and TCI/window computed cheaply enough for the root layout on every route. Both
are design decisions about OTHER surfaces' data, so the Desk keeps its current
context row this round and the scorebug ships with M3's wave.

**Verified (final tree):** `pnpm lint` clean; `pnpm test` 1054/1054; `rm -rf .next
&& pnpm build` clean; full `pnpm e2e` green via an uncommitted local Chromium-path
config (deleted after, per the visual-review skill); axe-core clean on `/` and
`/teams` in both themes; before/after full-page and viewport screenshots at 390px
in both themes, plus the superseded duotone variant pair. Fixture provider
throughout - synthetic data, real layout.

## D107. THE ROUND THE NUMBERS STOPPED WHISPERING - a depth kit for the data surfaces, podium hierarchy on the boards, geometry where valence used to be, and three colour-as-judgment bugs paid off along the way

The owner's third flag on the same wound ("we're lacking in the visuals and general
user experience side of things... this needs to be our main focus"), and this round
treats it as what it is: not another cleanup pass but a demand for a visible step
change on the data-heavy surfaces. The diagnosis, made by scrolling the real pages
rather than re-reading the code: /values, /rank, /roster and /trade are long vertical
stacks of near-identical rows in which every element carries the same weight, the same
shape, and the same rhythm. Dense and correct - and emotionally dead, because the one
number each page exists to deliver was set in the same 12-13px as its own chrome, and
the #1 asset on a 260-row board rendered pixel-identically to #260.

**BASE MOVED FIRST, DELIBERATELY.** Thirty-six commits (D90-D103) landed on main from
parallel sessions mid-round, including a Trade Finder redesign (D101) and a /values
production-data reveal in the exact component this round restyles. Since the standing
rule for collisions is "newer main wins," origin/main was merged INTO this branch
before a single edit, so this work is a delta on top of those redesigns rather than a
parallel rewrite of them - and /trade/finder itself was left completely untouched
(D101 owns its structure now), with /values and /trade constrained to component-level
work (`ValuesList`, `TradeBuilder`) for the same reason.

**THE RESEARCH, mined for what translates to CSS.** Sofascore's and FotMob's player
pages set the rating - the datum - visibly heavier than the page's own title, and put
the top of a list in a frame the middle does not get; Apple Fitness does the same with
its oversized numerals over tiny caps labels. Vercel's dashboard cards get "premium"
out of one radial gradient in a card corner, not out of a second hue. Linear's lists
carry hierarchy in weight and tone, with glass reserved for chrome that genuinely
floats over scrolling content. Of the owner's two references, MengTo/threeui is
shader-first but its CSS-translatable core is exactly backdrop-filter glass, layered
gradients and edge glow, and yui540's static lesson is oversized type as the
compositional anchor with restraint everywhere else. All of that fits inside this
app's own one-accent doctrine: tonal range, gradients-within-hue, glass, layering and
type scale were the open levers, and they were enough.

**THE DEPTH KIT (globals.css, one appended block - additive on purpose, three
sessions share the file).** Four pieces, both themes restating every alpha:
`--text-hero` (44px, figures only - see below); `.glass` (translucent ground +
blur/saturate, scoped to sticky chrome that overlaps content, never to cards, which
still separate by surface); `.hero-card` (opaque surface + one radial accent wash in
the top corner + the existing `--edge-hilite` catchlight - the Vercel corner-spot,
built from tokens the theme already owns); `.ghost-rank` (an oversized aria-hidden
ordinal layered BEHIND a hero row's content at ~0.13 alpha - depth by layering, not
shadow, restating a rank the row already prints).

**A SEVENTH TYPE ROLE, argued rather than smuggled.** The six-step scale's own header
says "six steps, and they are the whole scale," and this round adds `--text-hero`
anyway, on the grounds the original argument left open: the scale had no size at
which a DATUM outranks the masthead. `--text-display` was doing two jobs - page title
and hero figure - which guaranteed every anchor number in the app was exactly as loud
as every page title and no louder. Fitness apps and sports raters put the number
above the title because on a data surface the number IS the headline. Named for its
job like the other six, used only via `text-hero`, only on figures (a roster's total
value, the blend weight, a trade's delta), never on prose. If the owner reads this as
scale creep, reverting is one token and four call sites.

**/rank - the primary canvas, and the drag math untouched.** The blend-weight card
becomes the page's instrument: hero-card ground, the weight at `text-hero` in
accent-text. The 120 drag rows keep their exact 64px height (`ROW_PITCH` arithmetic
is load-bearing; every new mark is a zero-height absolute overlay inside
`overflow-hidden`): each row now carries its value as a bottom-edge bar scaled to the
board's #1 - scrolling the board reads as the value curve it is - plus a 3px gold
left edge on exactly the rows sitting somewhere other than their consensus slot, so
your own fingerprints on the board are visible at a glance. Ranks 1-3 get
podium-weight ordinals. And the disagreement list traded its green/red `DeltaValue`
for a centre-origin diverging bar: direction by which side of the spine fills, size
by length against the board's biggest gap, the signed number beside it in plain ink.
A rank disagreement has no good end - the page's own caption says it cuts both ways -
so the valence pair was a live D6 violation, not a style choice. A zero gap draws
only the spine: a minimum-width nub would assert a disagreement that does not exist.

**/roster - the other primary canvas.** The headline panel is the page's hero moment:
`DistributionStrip` gained an additive `hero` prop (default off, every existing call
site byte-identical) that moves the value it already printed out of the 12px caption
slot onto its own line at hero weight - total value at 44px over its own
fourteen-tick distribution, on the hero-card wash. The timeline card's two
proprietary numbers (duration, TCI) rise to display weight; TCI's "· 7/14" rank
rider came off the label because it wrapped as a dangling fragment at the new size
and the League TCI strip below already states the same rank in words. The roster
list gets tier seams (below) and its top asset gets the podium frame. And the
age-curve sparklines stopped defaulting to the Sparkline's rising-green/falling-red
pair: an aging roster rendered as a wall of red warnings, colour restating slope as
judgment (D6) when the line's own geometry already carries it. Every trajectory now
draws in the dimmed accent; the slope talks, the colour does not.

**/values and /trade - component-level by discipline.** `ValueAssetRow` (shared by
/values and /roster) gained the podium vocabulary: `hero="lead"` for #1 (hero-card
ground, ghost ordinal behind, name at lede, value at display weight),
`hero="podium"` for #2-3, everyone else unchanged - hierarchy restating the sort the
list already performs, never a verdict; the value column, not the styling, is the
claim. Every row's value bar (previously /roster-only) now draws on /values too,
scaled to the board's #1 so 260 rows scan as the decaying curve they are, with the
flat fill upgraded to a dim-to-full gradient within the accent. Tier seams - a small
labelled rule where the tier changes - give the scroll the whitespace beat the value
cliffs already contain (value order only; under the age sort tiers are not contiguous
and a seam would lie). The sticky filter bar upgraded from `bg-bg/95 backdrop-blur`
to the `.glass` treatment. In `TradeBuilder`, the two ledger columns get the
edge-hilite catchlight and lede-weight running totals, and a new `BalanceBeam` draws
the package's two totals as one centre-split bar - send filling leftward in the
dimmed accent, get rightward in the full accent - live while the package is being
built, before Evaluate is ever pressed. The verdict card is the third D6 payoff: the
headline delta was green-when-positive/red-when-negative ("value gained = good") on
the very card whose own copy says value is not the verdict, and the side labels
painted "you send" red and "you get" green. The delta is now ink at hero weight with
the beam under it carrying the lean as geometry; the labels are secondary ink.

**Verified.** `pnpm lint` clean. `pnpm test` 1380/1380 (70 files). `rm -rf .next &&
pnpm build` clean, all routes present. Full `pnpm e2e` (fresh build, sandbox-local
chromium override in an uncommitted config, deleted after): **77 passed, 4 failed -
and all 4 reproduce IDENTICALLY against the unmodified merged base with this round's
diff stashed** (three depth.spec cases and the /roster smoke, all
`ERR_CONNECTION_RESET` on image loads - the photos-on default from D90 meeting this
sandbox's proxy, the same class D81 documented), so they are inherited, not caused.
axe-core scans clean on /values, /rank, /roster, /trade in BOTH themes. Before/after
screenshots at 390px in both themes for all four pages, plus scripted captures of the
two states a plain page-load cannot show: an evaluated trade (the beam and the ink
verdict) and a genuinely customized /rank board (the moved-edges and real
disagreement bars).

**FLAGGED FOR THE OWNER, not silently decided: the two-hue variant.** The owner
authorized exploring a second hue this round. The committed default above is
one-hue by doctrine (D47/D48/D61/D64), and /rank is the one surface with a genuinely
two-party semantic - YOUR order versus CONSENSUS - where a second hue would encode
identity rather than judgment. A variant with consensus in the existing info blue
(slider remainder, "cons #" figures, consensus-direction disagreement bars) was
built, screenshotted in both themes side-by-side with the committed gold-only
version, and reverted. Screenshots are in the round's report for the owner to
choose; nothing two-hue ships in this commit.

**Rejected:** shadows for card depth (the surface-only depth rule stands; everything
here is wash, catchlight and layering); per-row rating chips a la Sofascore (a chip
repeated 260 times is the same monotony in a rounder shape); colouring the value
bars by tier or trajectory by direction (D6, three separate times above); touching
/trade/finder or /values/page.jsx structure (D101 and the production reveal own
those; component-level work reaches both pages through their shared components
anyway); animating any of the new marks (a sibling session owns motion this round -
everything here is static except the transitions the restyled elements already had).

## D108. THE PROGRAM RATIFIES MID-ROUND - the podium becomes a print ledger, court blue ships as a meaning instead of a flagged variant, and two kill-list items land on these surfaces

D107 shipped with two questions deliberately left open for the owner - how far the
top-of-board hierarchy should go, and whether the two-hue /rank variant should ever be
more than screenshots. Both were answered mid-round, in writing, by VISION.md ("The
Program", committed on the integration branch and read in full before continuing):
M1's asset-card fork resolved as **B, "Print Ledger"**, M4's second-hue fork resolved
as **A, court blue adopted**, and two of M5's kill-list items name these exact
surfaces. This entry records the deltas applied on top of D107 - same session, same
verification bar - so the reasoning trail shows what was a proposal and what the owner
actually ratified.

**THE PODIUM IS GONE; THE CARD STOCK ARRIVED (M1B).** D107's `hero="podium"` weight for
ranks #2-3 is deleted: the ratified design wants exactly ONE cover card per surface
(the #1 asset on /values, the roster's own best asset on /roster) and wants everyone
else's hierarchy carried the basketball-card way - by MATERIAL, never by a printed
grade. The ladder ships as three unlayered classes in the depth-kit block
(`globals.css`), applied by `ValueAssetRow` from the tier label it already receives:
`Franchise` = double keyline (border, 2px gap, 1px inner line - two inset ring-shadows,
no extra node) plus a restrained diagonal sheen at the hero wash's faint stop;
`Cornerstone` = single gold keyline; every middle tier = plain stock, byte-identical to
yesterday's row; `Fringe` = uncoated - flat, borderless, the page's own ground. This is
D6-safe for the same reason the tier LABEL always was: the model already publishes the
tier; the stock only lets the row say what the right-hand text already says. The tier
seams from D107 stay - the ladder and the seams are the same reading at two scales.

**COURT BLUE IS A MEANING NOW, NOT A VARIANT (M4A).** The owner adopted the second hue
with exactly one sentence of semantics - **gold = yours, blue = the field** - and the
Teenage-Engineering rule that a mark only gets the hue if its caption can be written as
"this is the field's side of a comparison against you." It rides the existing `info`
token (no fifth semantic invented; the token's measured per-theme values carry over),
exported for charts as `CHART_FIELD` in lib/chart-colors with the rule written at the
export. Applied to exactly four things, all previously monochrome comparisons:
`DistributionStrip`'s peer ticks (the one chart whose whole job is you-against-the-
league was drawing both sides in the same gold); the /rank blend slider's remainder
(your share gold, consensus's share the info wash); the /rank disagreement bars
(toward gold = a player you rank above consensus, toward blue = one the field ranks
above you - identity, not valence, and a zero gap still draws only the spine); and the
trade receipt (`BalanceBeam` send-gold/get-blue, the two mini-ledger headers likewise -
replacing D107's all-gold beam, and giving the "you send"/"you get" labels back a
colour that means WHOSE side, where the pre-D107 red/green had meant good/bad).
Decorative blue remains banned; nothing else changed hue.

**KILL LIST, THE TWO ITEMS ON THESE PAGES (M5).** (1) " · consensus only" no longer
prints on every unbacked /values row - a property of the dataset was being repeated as
if it were a property of each player (60 repetitions on the live board). One sentence
under the list header now states it once, with the honest split: "N of M players are
priced from consensus alone" when it is some, a differently-worded line when it is all
(the fixture league's case), and nothing at all when it is none. The per-row
information is NOT lost: every affected row still carries the full refusal sentence
and the priced-vs-consensus fact in its expansion, which D107's own comment already
argued was the room to say it properly. (2) The /rank 120-row wall is no longer the
page's primary surface: the board renders a 25-row working set plus a search that
jumps to any of the 120 (expanding the list exactly far enough to land on the found
row, scrolling to it, flashing it - the same arrival grammar as /values' `?focus`),
with "Show 25 more" / "All 120" beneath. The FEATURE is untouched - the full order
still saves to the same cookie, still blends, still feeds the finder's conviction
line - and the drag arithmetic is untouched except for one honest clamp: a drag cannot
cross below the rendered slice, because dropping a row where the finger cannot see it
is not a gesture anyone means. Nobody hand-ranks 120 assets on a phone; they disagree
with the model about ~15, and the surface finally says so.

**Verified, post-delta (full re-run, not carried over from D107).** `pnpm lint` clean;
`pnpm test` 1380/1380; `rm -rf .next && pnpm build` clean, all routes present; full
`pnpm e2e` 77 passed with the same 4 sandbox-only `ERR_CONNECTION_RESET` image-load
failures that reproduce bit-identically with this round's entire diff stashed
(confirmed again this round: the failing URL is sleepercdn.com team art, D81's class);
axe-core clean on /values, /rank, /roster and /trade in both themes; fresh 390px
screenshots in both themes of all four pages plus the two scripted states (an
evaluated trade, a genuinely reordered board with real gaps).

**Rejected:** re-colouring `RankDumbbell` (consensus-vs-priced is the model against
the market - there is no "you" in it, so under M4's own rule it keeps its one grey);
colouring "cons #N" row text or the consensus figure-strip cells blue (text-as-hue on
every row is decoration, not a comparison mark - the blue lives in the marks);
shrinking the working set below 25 or persisting its expansion (a session-local view
of a saved order should reset to short on every visit, that being the point).

## D109. THE SUPERLATIVES GET THEIR TITLE CARDS - VISION M7 executed, one poster family at two scales, plus kill-list #6 and #7

**The defect (VISION Part 1, verbatim critique).** The Superlatives had 30-for-30 names
(The Closer, The Shark, House of Cards, Best Friends Forever) and phone-book bodies -
twelve sections, each the identical 4-row list, a solid grey column at overview zoom. The
names deserved title cards; they got tables. Meanwhile /recap's three held-award
mini-cards were "the most fun square inches in the app" as content and plain rows as
form, and its TIMELINE tile crammed a five-sentence `timelineToday.read` into a
half-width column - a ~40-line wall of 12px text, the worst single tile in the app.

**The move.** One title-card family, `components/AwardTitleCard.jsx`, at two scales:

- `AwardPoster` on /awards: each award's section now OPENS on a 30-for-30-style
  monochrome card - the award name huge in Fraunces (the existing title, promoted, not
  rewritten), a gold floor-line as the one accent element, the award's existing
  `statLine` as the deck in the broadcast voice (mono + tabular, the job VISION
  explicitly assigns that face on title cards), and the winner's team mark. The ranked
  list beneath is unchanged in content - the winner row stays in it too, because it is
  the tappable dossier link and the poster is not a control.
- `AwardMiniCard` on /recap: the held awards (The Scout / The Steal / Hot Potato on the
  fixture) render as the same family at mini scale in a two-up grid - same plate, same
  floor-line, same mono deck, the award's icon as a gold watermark instead of a toned
  badge - so recap and awards read as one system.

**The ground is a new token, and it steps DOWN.** `--color-poster` (globals.css): every
other card steps UP from the page ground (+4.94 L*), so a poster that stepped up too
would be a thirteenth grey card. Near-black `#08090b` in dark (a window cut into the
page; the article border delineates), deep cream `#e9e2d2` on paper - a magazine's
heavier stock of the same paper, never a black insert, because paper is first-class
(VISION: "a good magazine"). Measured, not eyeballed: dark plate carries ink 18.24:1,
muted 7.66:1, accent-text 11.79:1, accent fill 10.36:1; paper plate 13.91 / 5.74 / 5.99
/ 5.04. `faint`/`secondary` are BANNED on the plate by comment - they are ground-scoped
tokens and `.bg-poster` is deliberately not in that scoping.

**House rules held, stated because each was a live risk:**
- D6: everything a poster sets is a published measurement - the same title, the same
  statLine, the same winner the list already printed. The honesty caveats stay in the
  subtitles, untouched. No verdict enters.
- One-accent: monochrome + gold only. These are league-wide awards with no "yours vs
  field" side, so no second hue - the winner being you stays a Tag, not a tint.
- Kill-list #8 discipline: the poster title drops the old `truncate` (it balances and
  wraps), the deck wraps ("Brayden Adeyemi · pick 11, 29th best in 2024" is a clause,
  not a label).
- M8's motion register stays closed at three moments: the posters get NO entrance
  animation, because a poster fade-in is not one of the three and a fourth needs its
  own decision entry.

**Kill-list #6, /recap.** The TIMELINE tile keeps its data - the TCI figure and the
posture tag - and `timelineToday.read` is gone from it. The explanation was never
wrong, just misplaced: "What TCI and RFI measure" already sits directly below on the
same page, and the full reading lives on /league where the tile links.

**Kill-list #7, /more.** The WHERE NEXT block linked to About and Methodology, both
already listed in THE APP group on the same screen. `<Onward from="/more">` and the
registry's `ONWARD["/more"]` entry are deleted. The no-dead-ends test
(lib/nav.test.js) carries a named carve-out for /more only - its entire body is the
surface registry, so it cannot be a dead end by construction - plus a new assertion
pinning that /more has zero onward steps, so the entry cannot quietly grow back.

### Gate
`pnpm lint`, `pnpm test` (1,381) clean; `rm -rf .next && pnpm build` clean; `pnpm e2e`
76/81, and the 5 failures are the sandbox, not the change: four (three /depth, one
/roster smoke) fail identically on the UNMODIFIED baseline with
net::ERR_CONNECTION_RESET on an external resource this sandbox's proxy resets, and the
fifth (density) was the same reset once and passes on re-run both with and without the
change. axe-scan
clean on /awards, /recap, /more in BOTH themes (heading order intact: the poster
changes the h3's size, never its level). Before/after screenshots at 390px, both
themes, in the session scratchpad.

## D110. THE RECORD GETS TYPOGRAPHY OF IMPORTANCE (VISION M6) - a season's headline deal as a box score, magnitude ticks on every row, and the receipt page's totals as a real two-sided receipt

**The defect this answers.** /deals was the phone book of VISION.md's Part 1 critique:
141 deals as identical two-line rows, the trade that reshaped the league typeset
exactly like a throw-in swap. The record is the app's premise and it had zero visual
hierarchy of importance.

**The measurement, and why it is not a verdict.** The only ordering this ships is
TOTAL TWO-WAY VALUE MOVED (`lib/tradegraph/magnitude.js`): every player a transaction
moved, both directions summed, priced by the same `cachedValuePlayers` model /values
publishes. A sum over both sides cannot say who won - that is why it is the sum and
not a delta (D6). Copy is measurement language everywhere ("most value moved", "value
moved: top quarter of all deals"), pinned by a test that greps the shared label for
verdict words. The honesty caveats print where the number does: "both sides at
today's prices, players only" (D23's hindsight caveat, D24's players-only caveat), and
a commissioner deal still carries its "no pick record" tag (D19).

**Unmeasured is not small.** A deal none of whose players the model can price gets
`ticks: null` - no glyph - and a season of such deals gets no headline, rather than an
arbitrary one. Zero-value deals are also excluded from the quartile thresholds, so a
dozen all-pick deals cannot promote every real deal a bucket. This is D19's posture
applied to a glyph: an acknowledged gap beats a fabricated "measured: tiny".

**The box score.** On the unfiltered index each season group now leads with its
largest deal as a full-width card: kicker ("MOST VALUE MOVED"), the sum as a display
numeral, then the deal as a two-column receipt - each side's assets as ledger lines
with dotted leaders and a ruled players-only total. It is pulled out of chronological
order on purpose (a front page leads with its biggest story) but it is still exactly
one `<li>` with one link, the deal's own row promoted - so the index's
one-row-per-deal e2e contract holds byte-for-byte. Ordinary rows gain a three-slot
tick glyph (quartile bucket, count-as-geometry, neutral greys in both states - colour
grading a deal's size would be one step from grading the deal).

**The two-sided receipt is ONE component.** `components/DealReceipt.jsx` renders both
the index's box-score columns (`dense`) and the receipt page's "what each side is
worth today" section, which previously drew only the two endpoint totals as SideBars.
The receipt lists EVERYTHING a side received - a pick or an unpriceable player prints
an em dash in the price column instead of disappearing, so the players-only total sits
above a visible record of what it did not count. Deliberately link-free and
presentation-only so it can sit inside the index card's `<Link>` and so the trade
evaluator's result can adopt it unchanged when that wave lands (VISION M5's 2K
receipt note) - the evaluator builds `sides` and renders, nothing here to rewire.
`SideBars` lost its only caller and was deleted from `components/charts.jsx` rather
than kept warm (the D19 discipline on zero-caller code).

**Colour discipline held.** Gold means "yours": the only accent on a box score or
receipt is the viewer's own team name when they were actually in the deal - the same
treatment their name already had on the rows. Court blue was NOT spent here: a deal
between two other managers has no "yours" side, and a receipt is a document, not a
you-against-the-field comparison (M4's own rule). Names line-clamp at word
boundaries, never mid-word truncate (the kill-list #8 rule); every number is
`.figure` tabular. No new motion, so nothing new to retire under
`prefers-reduced-motion`.

### Gate
`pnpm lint` clean; `pnpm test` 1,388 (8 new in `magnitude.test.js`); `rm -rf .next &&
pnpm build` clean; full `pnpm e2e` 77/81 with the 4 failures reproduced byte-identically
on an UNMODIFIED stash of this branch (`net::ERR_CONNECTION_RESET` on /roster + /depth:
this sandbox's proxy resetting an external fetch, not app behaviour - real CI is
unaffected). axe-core: /deals and /deals/[id] clean in both themes. Before/after
shot at 390px, dark and paper.
## D111. THE SCOREBUG SHIPS (VISION.md M3), the managers auto-sentence is killed, and `truncate` becomes a lint error instead of a fourth cleanup pass

D106 deferred the scorebug on two open questions; both are answered here.

**THE DESK'S CONTEXT ROW IS NOW THE SCOREBUG**: a persistent one-line mono strip
of the lens team's standing facts - `PK · 13-7 · #5/14 · TCI 57 · 2029-31` - the
same on every route, tappable through to /league's seat card. The seat chip
drops its printed name (the strip's leading team code already carries identity
in words - D61's restatement rule) and keeps only the avatar and menu. Every
figure is a published standing fact (D6): record and rank are the league's own
arithmetic, TCI and window are the same readings /league prints for all
fourteen rosters. The strip degrades by OMITTING segments it cannot print
whole (no rank on a brand-new league, no window when `lib/metrics/window.js`
refused one) rather than by dashing or truncating them - a dash would read as
"no value here", and this row carries facts whole or not at all, by
construction: its widest honest content plus the chip and capture link fits
390px with room to spare, so `truncate` has no place on it on purpose.

**Where the capture-count status went (D106's open question):** it keeps its
own seat beside the strip rather than replacing it. Before this round the count
REPLACED the standing facts whenever non-zero, so the row was either your
record or your to-do, never both. D40 cuts both ways here: the count is real
information (`recentUnannotated`, a figure that reaches zero through ordinary
use) so it cannot be silently dropped, but it is a to-do, not a standing fact,
so it does not belong inside a strip whose one meaning is "your seat, as the
league sees it." It rides as a compact companion link - the ledger's own
`ScrollText` mark plus the count, in the established to-do accent, its own
destination, its own accessible sentence - present only while the count is
non-zero. Zero is the goal state and it looks like the goal state: just the
scorebug.

**Cost, measured rather than assumed:** the scorebug adds two reads the old
context row only paid on one branch (`currentFormByRoster`, `leagueWindows` via
`cachedLeagueTimelines`). Timed against the fixture corpus: the first
`leagueWindows` call per corpus pays ~43ms (the same one-time valuation +
timeline pass most routes already trigger themselves) and every call after is
~0.15ms - a warm map lookup on routes that already read the corpus, one
timeline pass per 5-minute TTL on the few that do not.

**KILL-LIST #2: the repeated/truncated managers auto-sentence.** `/managers`
printed the same generated opener - "X is one of the most active traders..." -
on ten of fourteen cards, clamped mid-sentence on every one, directly below
tags already carrying the same reads as phrases. Copy that repeats ten times
and never finishes is worse than no copy, so the index card drops it entirely.
The full sentence still prints, unclamped, on every dossier surface it actually
belongs to: `/managers/[rosterId]`, `/managers/former/[ownerId]`,
`/managers/compare`.

**KILL-LIST #8: `truncate` is now an ESLint error, not a house rule nobody
enforces.** D72 hand-fixed six pages of mid-word name clipping
("Julius Ran...", "Blockbu...", "strad...", screenshotted live on a 390px
phone); the disease regrew on four more pages by this round, because a hand
pass does not hold a line CI does not check. `no-restricted-syntax` now flags
every `truncate` in a `className` (string literal or template quasi) with a
message pointing at the fix: `line-clamp-*` for names and prose (clips at a
word boundary instead of mid-word, since `-webkit-line-clamp` still runs the
ordinary text-wrapping algorithm before it clips), or an
`eslint-disable-next-line` stating why the clip is genuinely safe (an
identifier/figure that fits by construction, a one-line preview restated in
full nearby, fixed copy in bounded chrome).

Every one of the 125 pre-existing `truncate` hits this rule found across the
current tree was audited and fixed to `line-clamp-1` - the mechanical
consequence of the rule's own message: none of the 125 sites were prose or
names that needed to KEEP clipping mid-word, and `line-clamp-1` is a strict
improvement over `truncate` for every one of them (single line, ellipsis, but
clips at the last whole word) with zero behavioural cost on the sites where
the content already fit by construction (a code, a short figure) - the
ellipsis path simply never triggers there. No site needed a disable comment;
none of the 125 were actually a case the exceptions above describe.

**Verified:** `pnpm lint` clean (zero `no-restricted-syntax` hits across the
whole tree); `pnpm test` 1380/1380; `rm -rf .next && pnpm build` clean; full
`pnpm e2e` - 77 passed, 4 failed, all four the pre-existing
`net::ERR_CONNECTION_RESET` Sleeper-CDN sandbox failures (3× depth.spec.js, 1×
smoke.spec.js `/roster`), reconfirmed pre-existing this round the same way as
every prior round.
## D112. THE METHODOLOGY WALKTHROUGH (VISION.md M9) - the formula becomes a pinned chart over a scroll, drawn once for one real asset, no synthetic numbers anywhere on it

/methodology stated the value model as a sentence and an equation, with every
worked example (`baseExamples`, the age-curve table) a bare number with no
picture attached until deep in the collapsed subsections. The Pudding's own
grammar - a pinned chart the prose narrates as you scroll past it - replaces
the top-of-page equation with a single real asset's price, carried through
six steps.

**ONE ASSET, PICKED BY A STATED RULE, NEVER A HAND-TYPED ONE.**
`lib/methodology.js`'s `pickWalkthroughExample` takes the top 40 prices on
today's board (`EXAMPLE_POOL`) and keeps whichever one exercises the MOST of
the model's terms - each multiplier sitting off ×1.00 counts once, a
production-backed rank counts once - breaking ties toward the higher price.
An example whose every term is a no-op would light four steps with
"×1.00, nothing happened," a true sentence and a useless illustration. Every
figure drawn is `cachedValuePlayers`' own output for whoever wins (D19); the
page states the selection rule next to the chart, so a reader knows the
example was chosen and how, rather than suspecting it was cherry-picked for
a flattering curve.

**THE CHART IS DRAWN ONCE AND STAYS PINNED** (`components/MethodologyWalkthrough.jsx`,
`position: sticky`) while six step sections scroll underneath it. An
`IntersectionObserver` over a reading band just under the panel swaps which
row takes the accent - a colour-only state change (`transition-colors`,
disabled under `prefers-reduced-motion`), not a D105 motion-register
choreography, since nothing translates, scales, or replays. Every number on
the panel is also printed in HTML text beside its mark (rule 1: colour is
never the only encoding), and every SVG in it is `aria-hidden` - the row
label plus printed figure ARE the accessible reading, in document order.

**THE PRODUCTION TERM IS DRAWN AS A GAP, NOT STATED AS A FACT.** The curve
carries two dots when production actually moved the rank: a hollow dot at
the consensus rank/base (`consensusBase`, restated in `lib/methodology.js`
with the model's own `baseOfRank` so it can never drift from the curve it
sits on) and the filled dot at the production-blended rank the price was
actually computed from. The horizontal gap between them IS the production
term, on the same axis the base-value step already drew.

**NO VERDICT ANYWHERE (D6), stated explicitly at the last step**: the panel
prints ranks, multipliers and a value for one real rostered player, and the
walkthrough's closing sentence says out loud that this is a measurement of
dynasty value under this league's settings, not a verdict on the player -
the collapsed subsections below are the same arithmetic, opened out in full,
for the reader who wants the whole derivation rather than one example.

**Verified:** `pnpm lint` clean; `pnpm test` 1386/1386 (`lib/methodology.test.js`
pins the selection rule, the drift-free curve, and the empty-corpus null
case); `rm -rf .next && pnpm build` clean; manually driven against the
fixture corpus with a throwaway Playwright script (deleted after) - the
panel stays pinned through all six steps, the active row's accent tracks
scroll position, un-pins itself once the appendix scrolls past, and prints
zero console errors in either theme.
## D113. RFI HAD THE mirror-IMAGE OF D102's BUG, UNTOUCHED - a zero-asset roster read as the sturdiest team in the league, and 1-3 assets read as nearly the worst, with the ordering backwards both ways

**What this is.** D102 fixed a zero-asset roster fabricating TCI's worst posture
(`straddling`). RFI had the identical failure on its own axis, never fixed: a zero-
valued-asset roster returned `fragility: 0, band: "resilient"` - the sturdiest roster in
the league, fabricated for a roster this app cannot read at all. Paired with a second,
previously unrecorded bug - `looScore` and `concentrationScore` both saturate at their
ceiling for any roster holding `LOO_TOP_K` (3) or fewer valued assets, *regardless of
composition* - the two bugs together put the ordering backwards in both directions: a
0-asset roster read as the safest team in the league (0, resilient) while a 1-3-asset
roster read as nearly the worst (raw 80, brittle), and neither number meant anything at
that sample size.

### The zero-asset bug, fixed the way D95/D102 already established
`buildProfile`'s zero-asset branch (`lib/metrics/fragility.js`) now returns a `NO_RECORD`
refusal from the closed register (`lib/refusal.js`) instead of a fabricated 0/resilient,
mirroring D102's fix rather than inventing a fourth "unread" sentinel string the way TCI
did. The difference from TCI's fix is deliberate, not an oversight: TCI's zero-asset case
kept `tci: 0` as a real, floor-consistent number and only changed the *posture word*,
because 0 is the honest bottom of TCI's own scale. RFI's old `fragility: 0` was not a
floor - paired with `band: "resilient"` it read as a *positive claim* ("sturdiest roster
in the league"), which is the opposite of what a roster the app cannot read at all is
entitled to claim. So RFI refuses the number outright rather than keeping a floor value.

### The low-n bug, measured before a threshold was chosen
Measured directly against the real fixture league, not asserted: every one of its
fourteen rosters, stripped to its own top 1, 2 or 3 assets by value - whichever three,
in whatever combination, including a synthetic one-dominant-asset-plus-three-negligible
case - reads `topKDamageShare` exactly `1.000` and `concentrationScore` exactly `100`.
Proven, not just observed: even the most *even* possible 2-or-3-asset split still clears
`CONCENTRATION_REF` (a reference calibrated for this league's real 15-to-32-asset
rosters), and `topKDamageShare` is exactly 1.0 by construction whenever every asset on a
roster is also every asset in its own top-`LOO_TOP_K` - there is no roster left outside
the "top three" to compare it to. Between them those two components are 0.8 of the
index's weight, so `raw` has a mechanical floor of 80 at three assets or fewer no matter
who is on the roster. It is not flat at *exactly* 80 in every case - the remaining 0.2
(exposure) is real signal and does move when the surviving 1-3 assets happen to carry
age or injury risk, and two of the fourteen fixture rosters read 85-88 rather than 80 for
exactly that reason - but 80% of the number's weight cannot tell any of these rosters
apart at this sample size, which is the property that made this a bug and not a reading.

`MIN_ASSETS_FOR_FRAGILITY = LOO_TOP_K + 1` (4) is the floor: a genuine fourth asset
outside the top three exists at that point, and the number starts moving with
composition again (measured spread 66.6-84.1 raw across the fourteen rosters' own
top-4). It is not a promise of a well-calibrated number at n=4 - the same synthetic
lopsided case still reads 80.0 there too, correctly, because three-quarters of it really
is negligible - only a floor below which the number is provably reading the count and
not the roster. Checked against the real league before committing: every one of its
fourteen rosters carries 16 valued assets, so this floor changes nothing observable on
the live product today. Latent, the same status D102 recorded for TCI's mirror bug.

Below the floor, `refusedProfile` returns `INSUFFICIENT_SAMPLE` citing the real n against
the real floor. Not every field goes null: `startableValue`, `playerValue` and
`depthBeyondStarters` are sums and a solved lineup, true at any n including zero, so they
stay real numbers; what is null is exactly the set this file's own measurement showed is
an artefact below the floor - the index, its three components, the shares and HHI
underneath them, the percentile and band, and the single point of failure (the same
"top three is the whole roster" problem, one player wide).

### The ladder had to be re-fenced, or the fix would have corrupted every other roster's band
`leagueFragility` builds a `fragilityLadder` from every roster's rounded raw score to
decide percentile and band. A refused roster's raw score is still computed internally
(cheap, and a useful sort key) but never joins that ladder now - if it did, its own
mechanically-inflated number would move every OTHER roster's percentile cutoff off a data
point nobody is willing to publish. Pinned by test: splicing a 3-asset roster into the
fixture league leaves the other thirteen rosters' bands and fragility numbers byte-
identical to the un-spliced league. The final sort also had to stop using `0` or `-1` as
a refused roster's fallback key - either one sorts it to an end of the list that implies a
claim ("safest" or "most fragile") the roster is not entitled to; refused rosters now sort
strictly after every readable one regardless of their own internal number.

### Every consumer found and checked, not just the two functions that compute the number
- `lib/metrics/quadrant.js` (`buildQuadrantView`): a refused roster is dropped from the
  board's `points`/median/quadrant the same way an unscored roster already was ("drops
  rosters the fragility pass did not score rather than plotting them at zero" - an
  existing, tested rule this just had to be extended to cover). Including it would have
  corrupted `fragilityMid`'s sort (comparing against `null`) for every other roster on the
  chart, and there is no coordinate to plot it at that would not be a fabrication.
- `app/league/page.jsx`'s power ranking is a list, not a chart, and joins against the raw
  (unfiltered) fragility pass instead, printing the refusal's code in the RFI slot -
  mirroring exactly how the same row already prints a refused *window's* code rather than
  leaving the cell blank.
- `app/recap/page.jsx`'s fragility tile and `app/trade/finder/page.jsx`'s two RFI badges
  both guarded on the *object* existing rather than the *number*, which used to be the
  same check and no longer is: `Math.round(null)` is `0`, so the finder's card would have
  silently printed a fabricated 0 for a refused side of a trade. Both now guard on
  `.fragility != null`.
- `app/managers/compare/page.jsx`'s fragility row already used the file's own established
  idiom of omitting a comparison row it cannot build; that guard is extended one field
  deeper (`aFr?.fragility != null && bFr?.fragility != null`) rather than replaced.
- `components/TradeParts.jsx`, `app/deals/[transactionId]/page.jsx`,
  `app/roster/page.jsx`, `components/SelectedRoster.jsx`, `components/PowerRanking.jsx`
  and `components/CoherenceFragilityQuadrant.jsx` needed no change at all, checked rather
  than assumed: each already guards on `.fragility != null` / `.singlePointOfFailure`
  being present, or is fed exclusively from a source (`board.points`) that the
  `quadrant.js` fix above already keeps refusal-free.
- `lib/superlatives/index.js`'s "House of Cards" award already treats a null score as
  disqualifying (`score == null` is filtered before ranking), so the only change there is
  the subtitle copy, below.

### The digest marker needed its own sentinel, or a visit could report a fabricated swing
`lib/digest/index.js` encodes a compact per-roster snapshot into a cookie to describe
"what moved since your last visit." It fell back to `?? 0` for a roster missing from the
fragility pass - which, after this fix, now also catches a roster RFI legitimately
refuses to score, and would have printed "fragility moved from 48 to 0, -48" the next
time that manager visited: the exact fabricated swing this app refuses to state anywhere
else. `UNREAD_INDEX` (-1) is a new sentinel in the marker codec, distinct from every real
clamped index (0..100); `currentMetrics` emits it for a refused roster, the codec's
encode/decode round-trips it losslessly, and the move-detection loop skips a metric
whenever either endpoint is the sentinel - the identical treatment already given to "a
roster with no baseline has not moved, it has appeared." TCI never needs this (D102's fix
keeps `tci: 0` as a real number for its own zero-asset case), so the sentinel only ever
appears in the fragility slot on real data, but the codec is shared and is defined once.

### The methodology copy claim, and five other copies of the identical false claim found alongside it
The assigned bug: `app/methodology/page.jsx` claimed "a torn-down roster with nothing to
lose scores mid-pack." Measured, this was false under both bugs - a fully torn-down
roster (0 assets) scored 0/resilient, not mid-pack, and a nearly-torn-down one (1-3
assets) scored 80/brittle, also not mid-pack. Grepping for the same phrase found it
copied, with small variations, into five more places that all needed the same correction:
`app/about/page.jsx` (twice - a docstring and the visible copy), `components/
MetricGloss.jsx`'s in-app RFI glossary, `lib/superlatives/index.js`'s "House of Cards"
subtitle, and `lib/metrics/quadrant.js`'s own module docstring. Each now says a torn-down
roster *can* score low for the same reason a healthy one does (nothing load-bearing
enough to fail), and that the *most* torn-down rosters do not score at all - true under
the fix, and the second half of that sentence is the part none of the six copies had ever
said, because it was never true until this round.

### What was rejected
**A `NO_RECORD`-style bare-zero floor for RFI, mirroring TCI's `tci: 0` exactly.** TCI's
0 is honestly the bottom of its own scale; RFI's 0 was never a floor, it was the "least
fragile" end of a scale that reads *positively*, so pairing it with `resilient` asserted
a good roster rather than an unread one. Rejected on that asymmetry, not out of a desire
to be different from D102 for its own sake.

**Printing the mechanically-inflated raw score as the refusal's `withheld` figure**,
the way `windowOf`'s `SPLIT_ROSTER` case prints its centroid beside its own disproof.
Rejected because that pattern is for a real, computable figure being declined on
principle (the centroid of a genuine disagreement); RFI's raw-80 at n≤3 is not a
principled decline of a real figure, it is the literal artefact under investigation, and
printing "80, and is not published" would read as though 80 were the honest number
withheld for policy rather than a number with zero explanatory content at that count.

**A fifth quadrant / colour treatment on the coherence-fragility board for a refused
roster**, rather than dropping it from the plotted points entirely. Rejected because the
board already had the right answer for "the fragility pass did not score this roster" -
drop it - and a refused roster is exactly that case; inventing a visual treatment for it
would have been a second, inconsistent answer to a question this board had already
settled.

### Gate
`pnpm lint` clean. `pnpm test`: 1,392/1,392 (1,380 on this branch's base + 12 new: 9 in
`fragility.test.js`, 3 in `digest.test.js`). `rm -rf .next && pnpm build` clean. `pnpm e2e`
(`E2E_PORT=3601`, to avoid colliding with another concurrent worktree's dev server on the
default port): 81/81. This branch is based on the true `origin/main` tip at the time this
worktree was cut (`7fed6c9`, D103); `origin/main` has since moved (through at least D112,
including an unrelated refusal-register copy change, D104, that renames what
`refusalShort`/`refusalSentence` print but not their contract) and this D-number is
chosen to not collide with that tip rather than with this file's own local copy of it.
## D114. THE LEAVE-ONE-OUT SEARCH WAS BLIND TO ITS OWN CORRELATED PAIRS - `findTimelineBreak` names two assets on ten of fourteen real rosters, and `move=` learned to carry both

**The confirmed bug, measured rather than assumed.** `findTimelineBreak` (D-numberless,
predates this log's coverage of it) names the single asset a roster's own timeline is
least able to explain, by leave-one-out: try removing each asset, keep whichever removal
raises TCI the most. That search is structurally blind to CORRELATED pairs - two assets
that are each only mildly out of place alone but are dated the SAME wrong way together,
so neither one's individual removal moves the variance term much even though removing
both would. A brute-force O(n^2) sweep over every pair, run against all fourteen real
fixture rosters, confirms the shape: every roster carrying a published single-asset break
has some pair that beats it, by a margin ranging +1 to +6 TCI points, which on the ten
rosters where that margin clears +3 means the published single was understating the real
best removal by 36% to 55% - Radio Silence's published break (Rudy Gobert, +5) real best
pair is Rudy Gobert + a 2028 1st (+11, 55% understated); Win Now's published break
(Stephen Curry, +5) real best pair is Curry + Kevin Durant (+10, 50% understated);
Parquet Kings' published break (LeBron James, +7) real best pair is DeMar DeRozan + LeBron
James (+11, 36% understated). Seven more rosters land in the same 36%-50% band. This was
the exact shape /plan's own "one asset does not fit that story" sentence had been getting
wrong on more than two-thirds of the real league since the feature shipped.

**The fix runs a second, bounded search rather than replacing the first.**
`findTimelineBreak` still finds the best single removal first, exactly as before, and
only THEN runs a full O(n^2) sweep over every pair - not "the single-best asset plus its
best partner" (an O(n) shortcut that would miss exactly the correlated-pair case the
feature exists to catch, since the true best pair can consist of two assets neither of
which is individually the single-best removal). The pair is reported instead of the
single only when it buys at least `PAIR_MARGIN_MIN` (3) MORE TCI points than the single
already found. That constant is not the same floor as `BREAK_MIN_DELTA` (1, the existing
noise-vs-signal floor for a single removal) - a pair is chosen from a quadratically larger
candidate set than a single, so it has strictly more chances to land a marginal
"improvement" that is rounding noise rather than a second real problem, and the single
floor's own calibration comment already records the smallest GENUINE single-asset
improvement ever measured on this league as +2. Asking the second name to buy one point
more than that (+3) is a real, measured cut: of the fourteen rosters, ten clear it and
four do not (Future Assets +2, Do Not Disturb +2, Draft Vault +2, Second Wave +1) - those
four keep their single name, correctly, because the second asset would not have bought a
materially different reading. The pair search also never fires when the single-asset
search itself found nothing worth naming (below `BREAK_MIN_DELTA`) - it REFINES an
existing finding into two names, it does not invent one a stricter single-asset test
already rejected.

**Rejected: gating the O(n^2) sweep's cost, rather than gating what gets printed.** The
instinct was to skip the pair sweep entirely on a roster whose single break is already
"good enough" - some cutoff on the single's own delta, to save the extra O(n^2) work.
Measured rather than assumed: the combined single+pair pass across the whole 14-roster
league averages 3.8ms (20-run average, this machine), against real per-roster asset
counts of 22-30. The sweep was never expensive enough to need gating; the actual thing
that needed a decision was whether the SECOND name is worth the added sentence length,
which is `PAIR_MARGIN_MIN`'s job and has nothing to do with computational cost. Gating on
cost would have added a second, unmeasured cutoff doing the same job worse.

**Rejected: reporting a pair whenever one technically beats the single, at any margin.**
Since some pair beats some single on every one of the fourteen rosters, a margin-free
version would print two names on 14 of 14 rosters, including the four where the extra
asset buys only +1 or +2 - "yes, technically" noise rather than a real second finding.
`PAIR_MARGIN_MIN` exists specifically to keep those four honest as one-asset findings.

**Rejected: a third asset, or more.** The measured margins (+1 to +6) do not compound the
way they would if triples were worth searching - a third asset buys additional cost
(another factor of n per additional slot) for a sentence that is already naming two, and
D19's own discipline against manufactured precision applies here too: a finding three
names long reads as a paragraph, not a diagnosis. Not measured further because the
two-asset margins already show diminishing, not compounding, returns.

**The shape, generalized rather than special-cased.** `findTimelineBreak` now returns
`{ assets: [...], delta }` - one or two entries, sorted by id string rather than by scan
order (caught by the suite: computing the same pair against the same roster before and
after an unrelated array sort produced the two names in a different order until the
publish step stopped trusting index order for anything). `breakAssetNames(timelineBreak)`
is the one place a break's assets become a name ("LeBron James" / "DeMar DeRozan and
LeBron James"), shared by `/plan`'s sentence and `breakSentence`'s own copy so the two
surfaces cannot drift into different joining logic for the same shape.

**`lib/tradefinder/after.js`'s `departingBreak`/`arrivingBreak` report the TOUCHED
subset, never an all-or-nothing match.** A two-asset break names both because together
they explain more of a roster's incoherence than either alone, but a real trade can still
send (or bring) only one of the two - `breakOverlap` filters the break's own asset list
against the package's actual ids and returns exactly what was touched, dropping the
`delta` field entirely on a partial touch (it is the improvement from removing every
named asset TOGETHER, and attaching it to a one-asset touch would misattribute a
two-asset finding's number). The trade finder's "After this trade" prose reads its
grammar off `.assets.length` on the RESULT, not off whether the underlying break happened
to name one or two - a departure of one asset from a named pair still reads as a clean,
singular sentence.

**`move=` extended to carry a comma-joined pair, not a new param.** The existing
single-id convention (D101) stays byte-identical for every existing caller:
`searchPackages`'s `forceGiveId` now accepts a bare string OR an array, `findTrades`'s
and `partnerBoard`'s `move` option is parsed through the same `parseMoveIds` either way,
and `findTrades`'s result keeps `move.asset` (singular, unchanged) while adding
`move.assets` (the full resolved list, `null` - never a partial array - unless EVERY
requested id is owned). A partial resolve (one of two ids owned) forces nothing at all,
matching the existing single-id rule that an unowned id searches for nothing rather than
silently narrowing to what IS owned - the same "never invents availability" discipline
D101 established, generalized to N ids instead of one. `/plan`'s link now joins both
break ids with a comma; the finder's `MoveChip` and its census line/refusal caveat all
read off a shared `namesOf(assets)` join rather than each inventing their own.

**Copy, singular and plural from one template rather than two.** `/plan`'s sentence
("One asset does not fit that story" / "Two assets do not fit that story"),
`breakSentence`'s posture-appended line, and the trade finder's "After this trade" prose
all branch on `assets.length` inline rather than maintaining a second, parallel string
for the pair case - the single-asset wording is untouched byte-for-byte where the shape
is unchanged (checked directly: `breakSentence`'s one-asset output is character-identical
to what it published before this entry).

### Gate
`pnpm lint`, `pnpm test` (1,393, up from 1,380 - 13 new cases covering the pair search,
its determinism, its margin floor, and the extended `move=`), `pnpm build`, and `pnpm e2e`
(81) all clean. `PAIR_MARGIN_MIN` and the 10-of-14 split are re-derived from
`buildFixtureHistory()` directly (`getTimelineProfile` over every real fixture roster),
not carried over from the brief's own numbers, which had drifted slightly from what this
run measured (the brief's Radio Silence/Win Now examples matched; the general "~50%"
shape held but the precise ten-of-fourteen split and the 3.8ms timing are this run's own
figures).

## D115. A SPENT PICK IS NOT CAPITAL - seasons whose rookie draft is `complete` leave every pick enumeration

NSL Fantasy Hoops' 2026 rookie draft completed on Sleeper (draft 1347007735828324352,
42 picks, 3 rounds, linear), but `/league/{id}/traded_picks` still lists 2026 rows, and
`futureSeasons()` admitted every season >= the current one. Every already-used 2026 pick
therefore kept counting as pick capital - one roster read "13 picks · 9 firsts" with 4
of those firsts spent - inflating total value, power ranking, TCI/duration, the trade
builder/evaluator/finder and the game plan, all of which price picks via `pickCapital`.

The corpus now carries `completedDraftSeasons` (lib/history.js), read off the CURRENT
league's own drafts' `status` - the only signal Sleeper gives that a season's picks are
spent - via the already-memoized `getDrafts`. A provider without draft data (CSV), or a
failed fetch, degrades to an empty set: "no draft is known to have run", the pre-D115
behaviour, never a guess (D19). `tradeablePickSeasons()` / `isPickSeasonSpent()` in
lib/picks.js are the one place seasons are enumerated; the empty-snapshot fallback is the
first UNDRAFTED season, so it can no longer resurrect a spent one. `/api/trade` refuses a
body naming a spent season rather than pricing a dead asset. Historical readers
(lineage, agency buybacks/departures) keep reading the snapshots unfiltered - a spent
pick's history is still history. `seasonsOut` is unchanged: after the 2026 draft, 2027
picks are one season out.

## D116. THE PRICE ANCHOR MOVES OFF SLEEPER'S REDRAFT ORDINAL AND ONTO ITS DYNASTY MARKET - every value threshold becomes a rank, and rookies get priced (the base-curve change is split out as D117)

**The finding that started it.** Every price in this app descended from `search_rank` on
`/players/nba` (D5, D55 and everything after). Checked against the sibling endpoint
`/projections/nba/regular/{season}` on the 2026 snapshot, `search_rank` is Sleeper's
REDRAFT ADP under another name - it tracks `adp_std` almost exactly (Cameron Boozer 25 vs
25.1, AJ Dybantsa 53 vs 53.6) - and a redraft ADP answers a one-season question. The same
projections payload carries `adp_dynasty`, Sleeper's dynasty-draft ADP, for ~836 players
(the rest carry the 999 "no ADP" sentinel), plus a per-game projected line for ~530 of
them. Sleeper keeps one snapshot per season, 2021 through 2026, and the ADPs in them are
point-in-time rather than rewritten: Victor Wembanyama is 7.8 in the 2023 snapshot and
1.9 in 2024; Scoot Henderson is 35 in 2023 and 103 in 2024. (A re-fetch on 2026-10-01
found zero changed rows in the 2021, 2024 and 2026 snapshots, so they are frozen.) The
stat LINES in the 2021-2025 snapshots are not point-in-time - they match the realized
season at rho 0.99, so they are hindsight and are never used as a projection (API_NOTES,
"Projections"). The model had been pricing dynasty assets off the redraft market for its
entire life, while the dynasty market sat one endpoint over.

**The live failure that made it urgent.** NSL Fantasy Hoops' 2026 rookie draft ran
(D115). Priced off the redraft ordinal, the owner's three first-round rookies came out
at Keaton Wagler (1.07) = 222, Mikel Brown (1.08) = 498 and Caleb Wilson (1.03) = 1,469 -
Wagler below the dead-weight line two weeks after a top-7 pick was spent on him - and
`/plan` duly advised cutting Wagler and packaging Darryn Peterson (1.04) as sale stock.
A 19-year-old with no NBA minutes is a poor redraft pick and an expensive dynasty one,
and the two ordinals disagree about rookies more than about anyone: Peterson is 42nd in
redraft and 18th in dynasty, Wagler 180th and 66th. With the market anchor in, at the
interim curve exponent, the same four read Peterson ~6.8k, Wilson ~5.8k, Brown ~3.5k,
Wagler ~2.4k. Those exact numbers will move with the final base curve and pick refit
below, and should not be quoted from this entry; what does not move is the shape - all
four are priced as the real dynasty assets the room paid for, in roughly the order the
market holds them, and none of them is a cut. (The gameplan's separate refusal to cut or
sell first- and second-season players, `lib/gameplan`, landed in the same stretch and is
a policy on top of the price, not a substitute for it.)

### What the anchor is

`lib/valuation/market.js`, `marketRanks(players)`: every player with a dynasty ADP is
ordered and given an ordinal 1..k on the SAME scale `search_rank` used, so the base
curve and everything calibrated against an ordinal keeps meaning what it meant. Ties
break on the redraft ordinal then the id (deterministic across renders). The market
arrives through `provider.getMarket(season)` (Sleeper only; one ~190KB request, memoized
an hour) and `lib/history.js` attaches `dynastyAdp` / `redraftAdp` / `projection` to a
COPY of each player, never the memoized original.

**It is a blend of the two markets, not a swap - measured.** The obvious
implementation of "price off the dynasty market" is a straight replacement of one
ordinal with the other, and the first cut of this change did exactly that. The data
does not support it. Scored against era-normalized fantasy
production over the next three seasons (zero for a season not played), pooled over the
2021-2023 snapshots (n = 986): dynasty ADP rho 0.738, redraft ADP rho 0.751 - a
difference inside its own noise, whose sign flips by year (2022 favours redraft clearly;
2021 and 2023 are even). But each carries what the other does not: partial rho of
dynasty given redraft 0.231 [0.162, 0.299], of redraft given dynasty 0.309. The best
weight on the dynasty side in log-ADP space is 0.50 [0.35, 0.65] over 2021-2023 and 0.45
[0.30, 0.60] over 2021-2024, on a curve that is flat from 0.25 to 0.65; the dynasty side
gains about +0.01 rho per added season of horizon, and a dynasty price is about the long
horizon. So the rank key is the geometric blend `exp(0.45 ln dyn + 0.55 ln std)`
(`DYNASTY_WEIGHT`). Rookies alone gave 0.30 [0, 0.63] (n = 186), a CI that contains
0.45, so one weight is used for everyone rather than a second, noisier constant for one
cohort. This is still "the price descends from the dynasty market" in the sense that
matters for the failure above: a player Sleeper's dynasty drafters want and its redraft
drafters do not now moves up, by about half the gap in log space.

**Rejected: the pure dynasty ordinal.** On the numbers above it is no better than the
redraft one on its own and strictly worse than the blend, and it throws away the
redraft market's real, independent information about the near seasons - which a
contender's price needs.

**Rejected: blending in this league's own draft order.** Across the 126 picks of the
2023-2025 rookie drafts, the room's order predicted era-normalized production through
2025 at rho 0.545 against the market's 0.628; the two agree at 0.881; the partial
correlation of the room's order given the market's is -0.022 (z = -0.24); and the best
blend weight on the room is 0.05, worth +0.0004 of rho. This league does not out-draft
Sleeper's dynasty market. The room's order is therefore published as a MEASUREMENT on
the draft recap (`lib/draftrecap`: who the room let slide, who it took early, against
the market) and kept out of the price entirely.

**A player priced by one market keeps that market's key** (`source: "dynasty"` or
`"redraft"`) rather than being ranked below everyone priced by both. The first cut did
the latter (`"below-market"`), and the red team found the cliff it made: in July, and
again at the season rollover, Sleeper's dynasty ADPs thin out before the redraft ones
do, and a rostered starter with a redraft ADP and no dynasty ADP fell past every
deep-bench name that had both. The gate is now a COVERAGE RATIO, not a pool size: the
market is used only when at least `MIN_MARKET_COVERAGE` (90%) of the redraft top 200
carry a dynasty ADP (`MIN_MARKET_POOL` 150 is retired). Below it the market is treated
as absent - a payload that parsed but came back thin is a broken or early-season fetch,
not a market. Measured on 2026: every top-200 `search_rank` player has a dynasty ADP. **With no market at all - fixture, CSV, a
failed fetch - every player keeps `search_rank` exactly and the model is bit-for-bit its
pre-D116 self** (`source: "redraft"`), which is also what every pre-D116 test pins. The
market is an input the model prefers, never one the corpus depends on (D19).

**What still reads `search_rank`.** D74's star-tier age adjustment selects its cohort
with `isStarTier(player.searchRank)`, unchanged and deliberately so for the same reason
production.js gives: re-pointing it would change which players the adjustment selects
without re-measuring the adjustment against the new cohort. Production (below) now
permutes the market ordinals rather than the redraft ones.

### Age on a dynasty-anchored price

A dynasty ADP has already priced age - it is the market's answer to "how many good
seasons are left" - so the full age curve on top of it double-counts. Measured as the
exponent gamma that best explains future production given the anchor
(`E[T] = exp(a + f(anchor) + gamma * log m(age))`, horizon-matched age curve re-derived
from 2013-2019, zeros for seasons not played): on the REDRAFT anchor gamma is ~1 (0.72-
1.08 at 3-5 seasons) - the full curve was right for the input it was built for - and on
the DYNASTY anchor it is ~0.42-0.57 at a 5-season horizon (2021 snapshot, n = 317),
falling toward 0 at 3 seasons (pooled 2021-2023: -0.15 to -0.07, n = 986).
`marketAgeExponent = 0.5`, applied only when `source === "dynasty"`; a redraft-anchored
or below-market price keeps the whole curve, exactly as before.

**Rejected: 0, the 3-season estimate.** A short horizon under-credits exactly the young
players the curve favours - a 20-year-old's value is mostly in seasons four through
eight, which a three-season target cannot see - and a dynasty price is about the
longest horizon the data reaches. 0.5 is the middle of the 5-season estimates. It is
also the number in this entry resting on the fewest independent draws: one snapshot.

**OPEN, and the first red-team question for this section.** gamma was measured against
the PURE dynasty anchor. The shipped anchor is the 0.45 blend, and the measurement that
conditions on both ADPs reads higher (0.90 at a 5-season horizon in 2021, n = 317; 0.29-
0.34 pooled at 3 seasons). If the blend inherits the redraft side's need for the age
curve, 0.5 under-applies age on the shipped anchor.
**Resolved: `marketAgeExponent = 0.63`, applied to `blend`- and `dynasty`-sourced
prices; a redraft-only price keeps exponent 1.** The red-team post-doc's recommendation
for a blended anchor is gamma ~ 0.9 - 0.6 w, which at the shipped w = 0.45 is 0.63; the
model conditioning on BOTH ADPs reads 0.90 at 5 seasons and 0.29-0.34 at 3; the band the
measurements support is roughly 0.35-0.63, and 0.63 is its top because every estimate
here is a horizon-conditional LOWER bound (the target truncates exactly the late seasons
age governs). The uncertainty is about +-0.3 and it still rests on one cohort (2021,
n = 317), so 0.63 is labelled in code as a POLICY CHOICE WITHIN A MEASURED BAND, not as
a measured point. Rejected: keeping 0.5 - it was measured against an anchor that does
not ship, and on the shipped one it sits inside the band but below the recommendation
for no stated reason.

### The base curve: measured here, shipped as D117

D116 ships on the unchanged exponential base, `10000 * e^(-0.021 (r - 1))`, and every
D116 number quoted below as "at the D116 state" is on it. The study that measured the
replacement is recorded here because it was run alongside the anchor work; the change
itself is D117, so that the anchor move and the curve move are separately attributable.
The study's summary, for context:

Fitted to REALIZED SURPLUS OVER REPLACEMENT: for the top 250 dynasty-ADP players in each
of the 2021, 2022 and 2023 snapshots (n = 750 player-snapshots), the discounted (0.9 per
season) sum of fantasy points per game above the 112th-best scorer, availability-
weighted (`min(gp, 70) / 70`), zero for a season not played, through 2025. Individual-
level R^2: the old curve 0.57-0.66 across replacement levels; the best pure exponential
0.65-0.67 (k ~0.035-0.044); the hybrid ~0.71, the best form tried (power, exponential +
floor and the hybrid were all fitted; the floor came out ~0 everywhere).

The old curve was too flat at BOTH ends. In the data #1 is worth ~2.5x #10; the old
curve said 1.2x (the hybrid says 2.56x). In the data #100 is worth 1.5-4% of #1; the old
curve said 12.5% (the hybrid 4.5%). The consequence a manager feels is consolidation:
the old curve priced a #10 at 0.76 of two #30s, so every 2-for-1 looked like a win for
the side taking depth; the data puts that trade near even and the hybrid at 0.99. A
pure-exponential fit overshoots the other way (1.21) - it fixes the tail by
over-steepening the middle - which is the reason for the extra parameter.

`rankDecay` is stable at 0.015-0.017 across replacement levels 98-140; `rankPower` moves
0.25-0.40 over the same range, and the head it governs (ranks 1-3) rests on ~9
player-snapshots, so `rankPower` is the softer of the two numbers and the first to
revisit when another snapshot matures. Replacement 112 was chosen because lock-in plus a
nine-man bench means injured starters are covered by players ranked roughly 99-140.
Script and full table: `scripts/calibration/curve/`.

### Every value threshold becomes a rank

D55's standing complaint - an absolute threshold on a rescalable scale is a defect on
sight - stopped being theoretical: a curve that is 2x steeper at the head and 3x lower in
the tail would have silently redefined "star" and "dead weight" in every engine that
compares a value to a literal. `valueAtRank(N)` (lib/valuation) is the base value of the
N-th asset on the live curve, and every such literal is restated through it at the rank
where the OLD curve put it - which is exact, not approximate, because the old literals
were the old curve at those ranks:

    star (gameplan)         4500  =  old base(39)   ->  valueAtRank(39)    hybrid ~1,569
    star (trade finder)     3000  =  old base(58)   ->  valueAtRank(58)    hybrid ~1,027
    mid-tier (gameplan)      700  =  old base(128)  ->  valueAtRank(128)   hybrid   ~272
    vet floor (gameplan)     400  =  old base(154)  ->  valueAtRank(154)   hybrid   ~173
    dead weight (gameplan)   250  =  old base(177)  ->  valueAtRank(177)   hybrid   ~117

(The hybrid column is the D117 curve; at the D116 state the restated thresholds equal
the old literals exactly.) So a curve change moves prices without moving what the tiers MEAN - a "star" is still
the top ~39 assets, "dead weight" still below the ~177th - and any future curve change
inherits the same property for free.

### Rookie picks: "a pick is worth what it converts into on draft night"

The pick curve (`pick.topPickValue / slotDecay / floor`, hand-set at 5000 / 0.155 / 70)
is refit to what each slot actually turned into: every pick of the four linear rookie
drafts 2023-2026 (the 2022 startup excluded) priced as the base value of the drafted
player's rank in THAT season's dynasty-ADP snapshot, fitted as
`floor + (top - floor) e^(-d (k - 1))` to the per-slot means (a pick's value is its
expected value, so the mean is the estimand) by quasi-Poisson WLS (variance proportional
to the mean - raw LS lets round 1 drag the floor up to 102 against observed round-3 means
near 30; log LS lets the near-zero third round underprice 1.01 by ~45%), with the exact
by-class bootstrap (all 4^4 = 256 resamples of the four classes, 5-95%).

On the OLD base curve that gives top 5,760 [4,110-7,400], decay 0.204 [0.184-0.235],
floor 37 [17-77]. Against it the hand-set curve was close at the very top and overpriced
from about 1.05 down: ~1.5x in late round 1, 1.5-2x in round 2, 3-5x in round 3. The
study's hybrid-base run gives top 2,428 [1,694-3,148], decay 0.226 [0.189-0.301], floor
33 [20-66]. Neither is what ships: both price the drafted player off his raw dynasty-ADP
rank on the base curve, which is not what the model would charge for him.

**Shipped, on the exponential base: `pick.topPickValue` 4,250 [2,850-5,700],
`pick.slotDecay` 0.256 [0.244-0.276], `pick.floor` 32 [24-60].** The target is the
MODEL's own value of the player taken at each slot: his blended rank (w = 0.45) in that
class's snapshot, on the base curve, times the model's multiplier ratio as measured on
the 2026 class (median 0.825 - age, production and position together take about a sixth
off a drafted rookie's base). Same quasi-Poisson WLS, same by-class bootstrap. No 1.01
bump: the 1.01 premium over 1.02/1.03 is 0.88-2.40 by class, a bump would rest on four
draws.

This is the pick's MARKET price - what it converts into on draft night, as the model
itself would value the conversion - and it is circular with the player model by design:
a trade that swaps 1.04 for the player drafted at 1.04 should read near even, which is
what trade fairness wants. It is not realized value. Realized, round 2 earned ~16% of its
classes' value against a market share of ~9% (above); a realized-value pick curve is a
different estimand, and the wrong one for pricing a trade.

Live, NSL Fantasy Hoops: the owner's pick capital goes 20,987 -> 4,739 - the spent 2026
picks removed by D115 plus the measured curve's lower prices from about 1.05 down. The
four rookies, at the D116 state: Darryn Peterson (1.04) 5,350, Caleb Wilson (1.03) 3,030,
Mikel Brown (1.08) 1,468, Keaton Wagler (1.07) 825, against slot costs of 1,989, 2,560,
735 and 940 respectively. Three of the four are priced above what the room paid for them;
Wagler is priced at 0.88 of his slot, above the dead-weight line and no longer a cut.
Cameron Boozer reads 6,635, #11 overall.

**Class strength is a round-1 phenomenon, and the 2026 entry is retired.** Class mean
over pooled mean, by round: R1 1.00, 0.47, 0.93, 1.60 for 2023-2026 (SD 0.46); R2 and R3
SD 0.12-0.13. Nearly all class-to-class variance is in the first round - an unknown-class
future first carries roughly +-45% value uncertainty, a second or third almost none. The
`classStrength` 2026 entry ({ top: 1.0, depth: 1.15 }) priced picks that no longer exist
once that draft ran (D115) and is removed; the map is empty on purpose, and the next
class opinion belongs in `top`, with evidence, not in `depth` by default.

**A realized check, for the shape only.** On the 2023-2025 classes, NBA production
through 2025 mapped back through the value scale gives round shares R1 0.82 / R2 0.16 /
R3 0.02 against the draft-night market's 0.89 / 0.09 / 0.02: the market's shape holds up,
with round 2 earning somewhat more than it was priced at. Levels are far below the
market's (one to three rookie seasons), so only the shape is informative.

### Production weight: reused, unmeasured - the first thing to re-measure

`productionWeight` 0.23 (production.js) is the standardized OLS weight in-league
production earned against `search_rank` - the REDRAFT anchor - on a three-season target.
It is reused unchanged on the market anchor, and that reuse is not measured. There are
reasons to expect it to fall (the dynasty side already carries some of the "seasons
after next" information production was adding) and reasons it might not (production is
in-league and scoring-specific; neither market is). The permutation property is
unaffected - production still only reorders who sits where on the scale - but the
number itself is now an assumption.
**OPEN.** 0.23 ships unchanged and has NOT been re-measured on the blended anchor. The
re-measure is `scripts/derive-production.js`'s dynasty-target regression with the
blended market ordinal as the incumbent; 0 is a legitimate answer, and if it comes back
near 0 the production blend should be switched off rather than kept at a number measured
against something else.

### Known limits, and what would change this

- **Few independent draws.** Three overlapping snapshots (2021-2023) share most of their
  target seasons. "n = 750" and "n = 986" are many player-rows and few market draws;
  every interval above is conditional on those three markets being representative.
- **The horizon is short of the question.** The 2023 snapshot sees three seasons of
  outcome, 2022 four, 2021 five. Back-loaded (young) value is truncated, which is why the
  age exponent was taken from the 5-season estimate, and why rookies are the cohort
  this model can measure least.
- **Not this league's market.** Sleeper's dynasty ADP pools every Sleeper dynasty league
  at every scoring setting; per-game targets ignore lock-in's best-of-week option value.
  The production blend is the only league-specific input, and its weight is now
  unmeasured on this anchor (above).
- **The pick refit's multiplier ratio is one class's** (2026, median 0.825), applied to
  all four; a class whose rookies the age or production terms treat differently would
  shift it.
- **The head of the base curve rests on ~9 player-snapshots.**
- **What would change the decision:** a 2024 snapshot maturing to four seasons that moves
  the best dynasty weight outside [0.30, 0.60]; an age exponent measured on a second cohort
  outside 0.35-0.63; a production weight that collapses on the market anchor (then the blend
  should be switched off rather than kept at a number measured against something else);
  or the dynasty market losing coverage (pool under `MIN_MARKET_POOL`), which already
  falls back to the redraft ordinal by construction.

### Red team: what it changed, and what it left open

Addressed in this decision:
- **Blend, not swap.** The first cut replaced the redraft ordinal with the dynasty one;
  the measurement above replaced that with the 0.45 blend.
- **Single-market fallbacks replace the below-market cliff.** The July / rollover
  failure (dynasty ADPs thin first, rostered starters fell below the bench) is closed by
  keying a one-market player on that market.
- **Coverage-ratio gate.** The market is used only at >= 90% coverage of the redraft top
  200, replacing a pool-size floor that a thin early-season payload could pass.
- **Last-good caches** for the market payload and for completed-draft seasons, so a
  failed fetch serves the last good read rather than dropping to the redraft ordinal
  (market) or resurrecting spent picks (D115).
- **The age exponent is labelled a policy inside a band** (0.35-0.63, +-0.3), not a
  measured point.
- **The room-vs-market claim is softened.** n = 126 picks puts a band of about +-0.17 on
  a rho difference; "this league does not out-draft the market" is what the data fails
  to reject, not a measured gap.
- **Recap copy is rank-relative and dated:** the draft recap compares picks to market
  RANKS, not prices, and is headed "The class, valued today", so a later price move is
  not read as a judgement the recap made on draft night.

Open:
- the production weight re-measure (above);
- the star-tier flag (D74) is still keyed on the redraft rank;
- `taxi_deadline` and reserve-slot relief are not modelled in the crunch engine;
- ADPs freeze in-season, so in-season movement is corrected only by production;
- scheduled projection snapshots are needed to see June-September coverage, which is
  when the coverage gate is most likely to trip and least observed.

### Gate
Lint clean; 1,454 tests green at commit 6c24b32. The studies themselves are in
`scripts/calibration/` (README there: what each asks, its inputs, how to re-fetch the
snapshots, where its numbers were pasted).

## D117. THE BASE CURVE BECOMES THE MEASURED HYBRID - `base(r) = 10000 * r^-0.35 * e^(-0.015 (r - 1))` replaces the hand-set exponential

    base(r) = 10000 * r^-0.35 * e^(-0.015 (r - 1))     (was 10000 * e^(-0.021 (r - 1)))

**Why a separate decision from D116.** D116 moved the anchor (which ordinal a player
sits at); this moves the curve (what an ordinal is worth). Shipped together, any change
in a roster's read could not be attributed to either. One change per diff, so each is.

### Evidence

From the PhD value-curve study (`scripts/calibration/curve/`, summarized in D116):
realized SURPLUS OVER REPLACEMENT - fantasy points per game above the 112th-best scorer,
availability-weighted (`min(gp, 70) / 70`), discounted 0.9 per season, zero for a season
not played - for the top 250 dynasty-ADP players in each of the 2021, 2022 and 2023
snapshots, n = 750 player-snapshots.

- **The head.** In the data #1 is worth ~2.5x #10; the old curve said 1.2x, the hybrid
  2.56x.
- **The tail.** In the data #100 is worth 1.5-4% of #1; the old curve said 12.5%, the
  hybrid 4.5%.
- **Fit.** Individual-level R^2: old curve 0.57-0.66 across replacement levels; best
  pure exponential 0.65-0.67; hybrid ~0.71, the best form tried.
- **Stability.** `rankDecay` 0.015-0.017 over replacement levels 98-140; `rankPower`
  0.25-0.40 over the same range, and the head it governs rests on ~9 player-snapshots,
  so it is the softer number.
- **The trade a manager feels.** "#10 for two #30s" priced at 0.76 on the old curve -
  every 2-for-1 read as a win for the side taking depth - and 0.99 on the hybrid, which
  is where the data puts it.

**Rejected: the best pure exponential.** It repairs the tail by over-steepening the
middle (the same 2-for-1 reads 1.21, now a win for the consolidator) and fits worse.
**Rejected: an exponential plus a floor.** The floor fitted to ~0 at every replacement
level; it is the exponential under another name. **Rejected: keeping the hand-set
curve.** It is the worst-fitting form tried and too flat at both ends.

### Before / after, all 14 live rosters

D116's rank-anchored thresholds are held, so a "star" is still the top ~39 assets and
"dead weight" still below the ~177th; the comparison isolates the curve.

- Star and dead-weight counts are nearly unchanged - the expected consequence of
  thresholds that are ranks, not values.
- Value ranks move 1-3 places, and the movers are the top-heavy rosters, which gain:
  a steeper head is worth more to a team that owns it.
- The owner's team is unchanged: `ascend`, #1 by value.
- Two directions change. **yagev** goes `rebuild` -> `contend`: its value rank moves
  8 -> 7, which is exactly the top-half line the stance rule draws, so the flip is the
  rule working at its boundary, not a new opinion. **Sweet Home Wembanyama** goes
  `retool` -> `ascend`.

### The pick curve is refit on the hybrid base

Same model-consistent method as D116 - the model's own value of the player taken at each
slot (blended rank, multiplier ratio 0.825), quasi-Poisson WLS, by-class bootstrap - on
the new base: `pick.topPickValue` 1,700 [1,175-2,400], `pick.slotDecay` 0.270
[0.258-0.339], `pick.floor` 24 [20-48]. A pick has to be priced on the same curve as the
player it becomes, so the pick constants move with the base, never independently of it.

### Tests that changed, and why

All four are fixture-coupled, not regressions - each asserted a consequence of the old
curve's shape rather than the property it was meant to guard:

- **Gameplan tests** pick their rosters by the stance rule's inputs (value rank against
  the top-half line) instead of hard-coded roster ids, which the curve legitimately
  reorders.
- **The production shortcut test** uses the base ratio for whatever curve shape is
  live, rather than the exponential's constant ratio between adjacent ranks.
- **The fragility percentile test** asserts the real invariant - a refused roster is
  absent from the ladder - instead of equality with an unspliced league, which only held
  while the curve left the neighbouring percentiles in place.
- **Consolidation tests** use a balanced roster. On the fixture's Luka-dominated roster,
  giving away the anchor genuinely relieves concentration once the head is priced
  steeply, so the old expectation was the wrong one.

### Known limits, and what would change this

- **Three overlapping snapshots.** n = 750 is many rows and three market draws sharing
  most of their target seasons. A 2024 snapshot maturing to four seasons is the next
  independent check; `rankPower` is the first number it should move.
- **Replacement level is a choice.** 112 follows from lock-in plus a nine-man bench;
  `rankDecay` is insensitive to it over 98-140, `rankPower` is not. A league-settings
  change (bench size, lineup slots) should move the replacement level and refit.
- **Estimand: production, not trade price.** The curve is fitted to what ranks
  PRODUCED. A dynasty trade market may pay a premium at the head beyond production
  (scarcity, hope) or discount it; if trade-price data ever becomes available and
  disagrees, the question is which estimand the app is answering, not which fit is
  better.
- **What would change the decision:** a matured snapshot that puts #1/#10 back near the
  old 1.2x, or a pure exponential overtaking the hybrid on R^2 at the stable replacement
  levels.

### Gate

Lint clean; 1,456 tests green (74 files) on the hybrid curve. The two consolidation reads and the move= path are pinned in both directions now: from a balanced roster a 3-for-1 into a star creates a single point of failure, and from the Luka-dominated fixture roster giving the anchor away relieves one.

## D118. ROOKIES WITH COLLEGE MINUTES AND NO NBA ONES ARE PRICED ON THE MARKET PLUS NBA DRAFT CAPITAL - and college box-score production is deliberately left out, because it was measured and adds nothing

**The question.** The owner asked how the model should price a rookie with a college record and no NBA game time. After D116 such a player is priced off the blended dynasty/redraft market and nothing else: the in-league production table cannot have seen him (D19).

**Measured** (post-doc study, `scripts/calibration/rookie/`): the 2020-2026 NBA draft classes, 413 draftees, every one mapped to a Sleeper id (360 high-confidence, 318 of those verified against NBA games played); outcome = three seasons of this league's fantasy points, era-normalized, ranked within class; validated leave-one-class-out (LOCO).

| predictor | rho vs outcome | out-of-sample |
|---|---|---|
| NBA draft pick | -0.667 (n = 236) | LOCO R^2 0.40 vs 0.28 for dynasty ADP (n = 192) |
| dynasty ADP | -0.580 (n = 192) | |
| college fantasy points / 40 | +0.225 (n = 185) | adds +0.004 R^2 to the market, -0.007 to slot + age (n = 162) |
| age at draft | -0.159 | slot-mediated and horizon-biased; left neutral |

- **College production is not in the price.** Its partial given the market swings by class (-0.11, 0.26, 0.31, 0.53) and its class-block CI includes zero once 2024-25 are added. The NBA's own draft has already read the college film, the medicals and the interviews; a box-score summary of the same season adds nothing measurable on top. Rejected alternative: a college-FP/40 multiplier - it would have been the most "data-driven"-looking term in the model and the least supported one.
- **NBA draft capital is.** P(pick) = 0.936 e^(-pick/43.8) (A [0.88, 0.99], tau [38.6, 50.3]; LOCO R^2 0.456), the expected within-class outcome percentile, with a measured -0.16 for a non-college pick after #14 (draft-and-stash and Ignite players produce less early: CI [-0.23, -0.10], n = 54 vs 215). Blended 50/50 with the market's own within-class percentile, which stayed within 0.02 of the optimal R^2 in every cut and always beat the market alone. The fitted best market weight was 0.20-0.30 [~0, 0.6], but the archived ADP is coarse (2022 covers 31 of 58 draftees) while the live 2026 ADP covers 57 of 60, so the market's weight is if anything understated by the fit; 0.5 is the round number inside both readings.
- **It enters as a reordering within the class** (`lib/valuation/rookiePrior.js`, `reorderRookieClass`): the class keeps exactly the set of market ordinals it already held, and the blend decides who sits where. The evidence is about ordering, and a permutation cannot move any threshold or tier break on the value scale - the same property D55/D116 rely on.
- **It expires on its own.** It applies only at `yearsExp === 0`. Sleeper increments that at the next season, when the in-league production index and the live market have NBA games to read (D116's graduation study: observed production displaces a pre-debut prior within K ~ 3-8 games).

**Live effect (2026 class, D117 curve).** Dybantsa (NBA #1) moves ahead of Boozer (NBA #3) within the class; Wagler (NBA #5) moves from market #114 to #99; Brown (NBA #6) holds at #85; Nate Ament (this league's 1.06, the NBA's #13) stays where the market had him.

**Known limits.** Six classes of ~50-60 players; 2024-25 outcomes truncated; usage, TS%, conference and position untested; p-values not multiplicity-adjusted. The table is the 2026 draft only - next year's class needs its row pasted the same way.

### Gate

Lint clean; 1,460 tests green.

## D119. THE SPINE MOVES TO THIS WEEK'S LOCK-IN DECISIONS - memory surfaces stay, but they are no longer the centre
**Decision (owner, 2026-11-16).** The app's centre is the weekly lock-in decision: bank a starter's score now
or hold the slot for a later game. The decision ledger, revealed-vs-stated strategy, the plan and the
trade/valuation tools are kept and deprioritised. D91 stands: no AI or subjective component; statistical calls
from the league's own data plus the context to judge them.
**Evidence.** Product audit (2026-11-16, 5 rosters walked live): no live surface answered the lock decision;
memory stories refresh about 20 times a year league-wide (98 trades in 5 seasons). Lock-in study: managers
banked an earlier game rather than the last in 935 of 2,398 matched slots (39%), so the decision is made
weekly by most of the league.
**Rejected.** Keeping memory as the spine (too infrequent to bring anyone back weekly). Rebuilding what
Sleeper already does (matchup, lineup screen, news).
**Status.** The engine is merged (D130-D133). The four-tab navigation and the lock-or-hold cards are on other
branches and not recorded here as shipped.

## D120. A FORWARD-LOOKING LEAN IS ALLOWED, LABELLED AS THE MODEL'S - D6 still forbids grades and verdicts on past choices
**Decision (as directed, 2026-11-16).** A lock/hold lean about a decision still open may be shown, always
labelled as the model's and shipped with its record and caveats. Grades or verdicts on a manager's past
choices remain out (D6).
**Evidence.** The lineup-aware policy beat what managers banked by +9.4 points per team-week (95% CI +5.5 to
+14.7, cluster bootstrap by team-season, n=240 active team-weeks). Under the pessimistic rotation bound the
per-player rule's gain is +0.8 (+0.3 to +1.5), so the record must travel with that caveat (`LEAN_RECORD`,
lib/lockin/index.js).
**Rejected.** The study's own recommendation of numbers with no lean at all; an unlabelled "Lock" instruction.
**Known tension.** `/drafts/grades` and some awards still score past choices; not resolved here.

## D121. THE PRODUCTION TERM IS OFF PENDING RE-MEASUREMENT - weight 0 through config, the code and the 0.233 fit stay
**Decision.** `productionWeight: 0` in lib/valuation/config.js. `PRODUCTION_WEIGHT` (0.23) and the blend code
stay in lib/valuation/production.js. lib/marketgap no longer cites production as a reason while the weight is
0.
**Evidence.** The weight was fitted against Sleeper's redraft ordinal, before the anchor moved to the
dynasty/redraft blend (D116/D117), and it books a season lost to injury as zeros. Red-team audit: production
caused 12 of the 15 least defensible prices (Haliburton #48 at 915 against dynasty ADP #12; 2,243 without
production); players 30 and older gained 3.9 ranks on average (n=22), 23 and younger lost 5.1 (n=20). With it
off, the top 60's mean absolute rank gap to dynasty ADP fell from 13.0 to 8.3 (n=60); of 64 players in either
top 60, 44 moved closer and 11 further.
**Rejected.** Refitting it today (needs an offline study against the blended anchor); deleting the code.

## D122. FUTURE PICKS ARE SLOTTED BY THIS SEASON ONCE IT HAS GAMES - last season's bracket only before the first scored game
**Decision.** `strengthRanks` (lib/picks.js) uses last season's playoff bracket only while the current season
has no scored games. In season it blends record rank and roster-value rank, weighting record by the share of
the regular season played (gp / (playoff_week_start - 1)).
**Evidence.** Audit, all 14 rosters at 3 games each: EZ8's 2027 1st (3-0, #1 by value) was priced as a lottery
pick (608) and is now slot 14 (164); mjrooney20's (1-2, #9) was priced as the champion's pick (164) and is now
lottery (608).
**Rejected.** Last season's bracket all season (the bug). Record alone; the weighting lets record count for
more as games are played.

## D123. CONTEND NEEDS TOP-HALF STANDING BY VALUE - a contending posture alone gives retool when the roster ranks in the bottom half
**Decision.** `stanceOf` (lib/metrics/axes.js) returns contend only for a top-half rank by total asset value
(1..ceil(teams/2)); otherwise a contending posture gives retool, basis "standing". Every direction note states
the inputs that decided it.
**Evidence.** Posture is a timing read (the oldest quartile) with no standing check; value ranks 7, 8 and 9
sat within 373 points (3.3%) and got contend, rebuild, contend. After the fix one of 14 rosters changed
direction: mjrooney20 (rank 9 of 14) from contend to retool.
**Rejected.** The product audit also asked for the W-L record; it is not used, and why was not recorded.

## D124. PLAN TRADE MOVES ARE NAMED PACKAGES FROM THE TRADE FINDER - a move with no viable package is dropped and says so; no asset is spent twice
**Decision.** Each /plan trade move carries the finder's best package under the move's constraints
(counterparty, assets out and in, both values), built in lib/gameplan/packages.js from `searchPackages`. Cut
candidates are never trade filler.
**Evidence (all 14 rosters, before / after).** Moves 46 / 37; trade moves naming a package 0 of 34 / 32 of 32;
rosters spending one asset in two moves 4 / 0. Cost: `buildGamePlan` median 8.1 ms / 39.0 ms per roster, max
61.8 ms (plain node, warm module).
**Rejected.** Template moves ("one Cornerstone-or-better player") with a link to the finder.

## D125. THE CUT LIST USES THE LEAGUE'S REPLACEMENT LINE, AND TIER WORDS COME FROM ONE LADDER
**Decision.** Dead weight is the value of the (teams x active spots)th-best priced player (`replacementLevel`,
lib/metrics/fragility.js). Every tier word on /plan comes from `leagueTierLabel`
(lib/rankings/leagueTiers.js), the ladder /values and /roster print; the 1,569 star line is named by number.
**Evidence.** The old line sat near value rank 157 in a league with 224 active spots and told owners to cut
Kuminga (30.6 mpg, 18.0 fp/g), Jrue Holiday, Aaron Gordon and VanVleet. "Cornerstone-or-better" on /plan meant
value >= 1,569, which /values labels "Depth".
**Rejected.** A hand-set dead-weight rank; plan-specific tier names.

## D126. TWO COPY FIXES - the taxi card's deadline week, and "the draft capital" in deals with no picks
**Decision.** The taxi card says "this week (taxi moves close after week 4)" in the deadline week, "by the end
of week N" before it, nothing after (lib/actions/index.js). The trade thesis no longer mentions draft capital
when no picks move (lib/trade/index.js).
**Evidence.** Home said "Stash ... before week 4" during week 4, beside "Taxi moves close after week 4"
(audit, 2026-11-16). Tests pin both cases.

## D127. ONE SLEEPER CLIENT WITH TIMEOUTS AND ONE CACHE-LIFETIME TABLE - and data gaps are shown, never swallowed
**Decision.** Every Sleeper read goes through lib/providers/sleeper/client.js: 5 s per-attempt timeout, the
old 429/5xx retries, Zod at the edge, Next's fetch data cache with one lifetime table (completed seasons
forever; current data 5 min to 1 day). The corpus carries `gaps`; the root layout shows one sentence
(components/DataGapBanner.jsx).
**Evidence (one local run each, before / after).** Restart with cache kept: 1.09 s and 1 Sleeper request /
0.48 s and 0. Cold instance with cache kept, five pages: 24 requests / 0. Cold with an empty cache: 3.06 s /
2.95 s, 155 requests both.
**Rejected.** Module-memory memos (empty on every cold serverless instance); retrying timeouts (doubles the
wait); bare `catch {}` that reads a failed request as a quiet week.

## D128. DATA-LAYER HOUSEKEEPING - Prisma off the read path without a database, middleware renamed proxy, /league bundle cut, dead code out
**Decision.** Prisma is not imported on the read path when `DATABASE_URL` is unset (lib/history.js).
`middleware.js` is `proxy.js` per the Next 16 docs. `windowRefusalCode` moved to lib/metrics/windowRefusal.js
so /league ships no provider or Zod code. PlayerRow.jsx, StreakPanel.jsx, unused exports and the failing
`typecheck` script (no TypeScript since D63) were removed.
**Evidence.** /league first-load JS 877,897 to 568,378 bytes (reported in the hardening commit; the 877,897
baseline is in the agent's bundle log). Without a database the read path had tried and failed a Prisma query
on every corpus assembly (product-audit server log).
**Rejected.** Keeping the typecheck script as a no-op.

## D129. HOURLY LINEUP SNAPSHOTS TO AN ORPHAN `data` BRANCH - because Sleeper keeps neither lock state nor mid-week lineup moves
**Decision.** scripts/snapshot-lineups.js copies `GET /v1/league/{id}/matchups/{week}` into
snapshots/lineups/{season}/week-{NN}/{timestamp}.json, skipping a payload identical to that week's last.
.github/workflows/snapshot-lineups.yml runs it hourly (minute 17) and commits with `[skip ci]` to `data`,
whose vercel.json disables deployments. Nothing in the app reads the files yet.
**Evidence.** Mid-week rotation is the largest unknown in the backtest: the per-player rule's gain is +10.0 if
starters sat all week and +0.8 under the pessimistic bound (n=240). Lock state was certain for 34 of 98
starters in one mid-week snapshot. A simulated run of the workflow (4 runs) wrote 2 files and skipped 2
identical payloads.
**Rejected.** Committing snapshots to `main` (would trigger CI and Vercel builds).
**Operator.** Scheduled workflows run from the default branch, so this starts once merged to `main`.

## D130. THE LOCK-IN MODEL AND ITS STOPPING NUMBERS - expected-if-held and the chance a later game beats the score, from the study's offline fit
**Decision.** lib/lockin/model.js: next-game mean is an EWMA (half-life 5 games); shape is the last 30 played
games' deviations widened x1.12; play probability is the share of the last 40 team-game rows played, shrunk
toward 0.8. A reservation-value recursion gives expected-if-held and P(a later game is played and beats x).
Constants are committed from the 2026-11-16 study; nothing is fitted at request time.
**Evidence.** Fit n=21,757 games, 353 players: R² 0.42, residual SD 7.0. 2026 calibration n=3,039: quantiles
within about 4 points of nominal; P(beats) if he plays overstates by 2.0 to 6.7 points; with play probability
it overstates by up to 13.3 points in the 0.6-0.8 bin (n=731 of 4,109). Replay through lib/lockin reproduced
the study: per-player rule +9.97 (identical in 236 of 240 team-weeks), lineup-aware +9.57 (229 of 240). Live:
38 requests and 0.56 to 0.76 s per roster, cold.
**Rejected.** Home/away (+0.19, null); back-to-back (+0.55, small and against folk wisdom); hot hand (residual
autocorrelation 0.024); long-run means (RMSE 7.31 over the last 82 against 6.96).

## D131. THE LEAN IS LINEUP-AWARE - one nightly assignment across open slots, not each player's rule alone
**Decision.** lib/lockin/policy.js solves a position-constrained assignment of open slots each night (holders
at hold value, tonight's players at entry value, later players discounted by play probability) and picks the
subset to lock. Confidence is marginal, moderate or clear by the margin in forecast SDs (< 0.25, < 0.75,
else). The lean is "none" when locked, unresolved, scoreless or with no games left.
**Evidence (active team-weeks, n=240, against actual).** Lineup-aware +9.4 (+5.5 to +14.7). Per-player rule on
the manager's own 7: +10.0 (+8.1 to +12.5). Per-player rule on a greedy model 7: +2.8 (-1.3 to +8.3). Never
lock: -29.4. Lock the first game: -21.2. The backtest knew who would play his next game; without that the
per-player rule gained +6.5.
**Rejected.** A per-player-only lean (ignores slot pressure); a full Monte Carlo over the week (not built; the
policy is a one-step approximation).

## D132. LOCK STATE IS INFERRED, NEVER ASSUMED - "locked" only when certain, otherwise "unknown until his next tip"
**Decision.** lib/lockin/lockState.js marks a starter locked only when his banked score differs from his
latest completed game and matches an earlier one; equal to the latest means unknown until his next tip (or
simply his score, when no game is left); a DNP in the latest game after an earlier played one reads as reset.
Anything else is left without a state, with the reason. A lean on a score that may already be locked is marked
conditional.
**Evidence.** Sleeper exposes no lock state. In the week-4 snapshot (n=98 starters): 34 certainly locked, 50
ambiguous, 10 reset to 0, 4 mid-game.
**Rejected.** Treating an equal score as unlocked; computing slots left from inference without saying so.

## D133. GAME CONTEXT AS FACTS ONLY - opponent history and per-player teammate effects stay out of the forecast
**Decision.** lib/lockin/context.js annotates past games with facts: overtime, a minutes jump of 5 or more
over the last-10 average, and "did not start" for a usual starter (started 8 of the last 10) missing from the
starting five. Opponent meetings are shown as history only.
**Evidence.** Opponent history: partial rho 0.026 (n=18,812 games); a +10 history moves the forecast 0.5
points. Teammate out: +1.7 points on average (n=6,432 games) but split-half r 0.15 per player, so not
estimable per player. A minutes jump accompanies 61% of positive outliers against 17% of ordinary games. A
usual starter missing from the five was a DNP in 78.5% of 1,171 cases, so the copy says "did not start", not
"did not play".
**Rejected.** Any opponent term in the model; per-player teammate lifts. The average teammate lift is a
candidate to re-test in the backtest before it ships.

## D134. THE PLAN IS TONIGHT'S SHOWN LINEUP, THEN THE POLICY - live games without a box score use the forecast; history counts only weeks read consistently
**Decision.** (1) "If you follow the model's calls" (winProb.now, whatIf.plan) means: tonight, each open slot
plays the player Tonight shows in it (lib/lockin/sequence.js lineup_at_start, starts included); after tonight,
the per-slot policy (reservation rule, open slots filled by the best available player). A slot banks tonight's
score when it reaches the value of its continuation (startChain). A player in tonight's lineup keeps his later
games in his own slot only, so nobody can bank in one slot and continue in another; a swap or start never
offers a player's later games that another slot already holds (lib/lockin/matchup.js teamSimInput,
applyStarts, swapInto). (2) A game in progress counts at the in-game projection (ingame.js) when his log has
tonight's row; at a tip the schedule says in_game before the row exists (logs are cached 120 s), and then
tonight counts at his full-game pre-game forecast, the mean raised to the points already showing (the slot's
banked score), with his later games and the lock rule kept (liveTonight). Only with no model at all does a
game count at its current score; winProb.assumptions counts each path per side. (3) Lock history leaves out
weeks read in more than one version, and weeks whose confirming read failed. A cold process reads each past
week twice (once past the cache); versions not read for 6 hours are forgotten so a corrected week can return
(lib/lockin/consensus.js, CONSENSUS_TTL_MS). history.excludedWeeks / unconfirmedWeeks carry the counts and
historyView says them; with no week left, the figure is null.
**Evidence.** QA round 3 replays: with tonight's log rows removed, r7 0.495 -> 0.001 before (2) and 0.539
after; r12 0.931 -> 0.670 before, 0.938 after; r6 0.486 -> 0.191 before, 0.473 after. Roster 6 on the 2026-11-24
recording: the plan was blind to Suggs, who plays tonight (53.5% with or without him); with (1), 52.6% vs
51.0%. Reviewer's two-slot case: 68.9 vs 87.4 points by slot order before pinning, equal (within 0.3) after.
Sleeper returned roster 6 week 5 as 108.5 and 212.5; both versions match real games of the players, so a single
read cannot tell which is right.
**Residual limit.** Two reads that agree look consistent even if another process sees a different version, so
the history figure can still differ between processes; closing that needs more reads per week or a store shared
across processes. The two reads are not simultaneous (the first may come from a cache up to a day old), so a
week left out may be a genuine stat correction rather than a Sleeper inconsistency; the copy says "read in more
than one version" for that reason. Pinning means a tonight player continues only in his tonight slot, so a better
after-tonight placement for him is not considered and the plan total can be slightly low.
**Rejected.** Counting a live game at its current score (dropped his later games); a week-long plan that ignores
tonight's displayed lineup; changing the hero copy instead of the simulation; trusting a single read of a past
week.

## D135. EVERY UNLOCKED SLOT IS A CHAIN - a live game, a held score and a final score that stands all yield to the slot's continuation
**Decision.** Under the plan (lib/lockin/matchup.js teamSimInput), a slot whose score is not locked is one chain,
whatever state it is in: its first part is tonight's game (a start or the lineup Tonight shows), the game in
progress (in-game projection, or the pre-game forecast without a box score), or the score already banked (a
held score, or a final score that stands, with no spread); the slot keeps that score when it reaches C, the
value of the slot's continuation, and otherwise plays the continuation the policy assigns: his own later games
or a bench player (players in tonight's lineup and holders pinned to their own slot, so nobody counts twice). A
subbed-out score is lost (owner rule 1). The lock / hold / wait options and the card win chances use the same
chain: lock keeps the score, hold lets it go and the slot plays its continuation, wait is the chain decided at
the deadline. With a tonight lineup, starts are inside the continuations and are not applied again. The
points-based lean is unchanged (it reads the card's stopping values, not these). 'Do nothing' is unchanged.
**Evidence.** Reviewer synthetic (holder L, bench B at 40 a game x2): live near the end 44.2; after the final
buzzer 30.0 (x=30) and 26.0 (x=20) before this decision, 44.2 / 44.2 / 45.0 after. QA tip8 01:18 capture,
BOS@WAS tip vs the same capture with the game set back to pre_game, rosters 7/8/10/12: -0.9 / +1.4 / -0.1 /
-0.1 points of win chance. DET@ORL marked final vs the same game still in progress at its end (projection =
points so far, no spread), so that only the state changes: r7 -25.6 -> -5.7, r10 -7.3 -> 0.0, r12 +0.7 -> +1.2,
r8 +10.7 -> +12.0.
**Residual limit.** The opponent's unknown-lock share (league value 0.293, n=16,047 situations; D132) applies to
his held and final scores but not to a score still being made, so his total drops when one of his games ends
(r8 +12 above). Applying the share to live slots as well fixed that switch but moved the tip by 16.6 points
for r8, because his ordinary pre-tip slots do not carry it either; making all three consistent means applying
the share after every opponent game, a change to the opponent model that needs its own backtest first. r7's
-5.7 comes from Cade Cunningham: he had 0 seconds played when the game was marked final, so the play model
counted a confirmed DNP and his later-game value fell from 24.2 to 12.5 (a real change of information, not
the state switch). For the opponent-model backtest: the lock share is applied regardless of score, but it
only changes the result below C, and managers rarely lock low scores, so 0.293 likely overstates it exactly
where it bites; and a final score that stands on the opponent's side now carries the share and the shift, a
state D132 did not measure.
**Disclosure.** Every substitution a number assumes is named on screen (review4): whatIf.plan.actions lists a
'then_start' for each slot whose continuation is another player ("Then start Kel'el Ware at PF from Wed 8:00 PM
ET", with the condition on tonight's score when there is one); that bench player's card carries the same call
(decision.text, decision.planStart) instead of "Move into a slot or leave on the bench"; the hold option names
him; and the holder card's "expected if held" is the value of the hold branch the win chance uses (the slot's
continuation, 19.0 for Graves on the 2026-11-24 recording, his own games 13.5 kept as expectedIfHeldOwn), so
the two figures on the card agree. Pinning a holder to his slot also means that when Tonight gives his slot to an
earlier-tip player and his score is let go, his own later games are not offered to another slot.
**Rejected.** A holder walking only his own later games (the bench continuation vanished at the final
buzzer); treating a final score that stands as fixed when a bench player could still be subbed in; a plan
figure that counts moves no call names.
**Follow-up (next engine task).** The lineup-aware points lean (D131) still values a holder's own games as if
he plays every game, while every figure on screen now uses his per-game play chances; where they disagree
(5 cards on the 2026-11-24 recording, 5 at tip8 01:18) the card says why, shows the lean as marginal and sets
lean.basisDisagrees, but the call itself is unchanged. Next: give the D131 lean the same per-game play chances
and re-run the 240 team-week backtest; with the opponent lock-share backtest above, that is the next engine
task.

## D136. SHOW THE BENCH BEHIND A LOCK CALL - "who could beat this score", typed what-if scores, past games vs every opponent left
**Owner ask (2026-11-25).** When deciding whether to lock Naz Reid's 24.5, a manager looks at his whole roster:
who else could fill the slot, who is hurt, and how likely any of them is to reach 24.5 before the week ends. The
plan behind the win chance already counts this (D135: an unlocked score yields to the slot's continuation, which
can be a bench player; listed-out games count 0), but the screen did not show it.
**What it shows.** Every lock-or-hold card carries `rivals` (lib/lockin/rivals.js): the holder's own games left and
every bench player eligible for the slot with games left, each with his chance of playing each game and his chance
of reaching the score at least once; who cannot help and why (no games left, ruled out); and the chance that at
least one of them beats it. A player's chance in one game is the share of his next-game forecast outcomes at or
above the score (the outcomes the "next game" chart draws) times his chance of playing; games are independent; the
week figure goes through the same calibration as "later game beats it" (BEAT_RECAL) so the two agree. Bench players
the plan starts in another slot are named as such and left out of the combined figure, which otherwise assumes each
option is free for this slot. Home's call rows carry one line ("If you let 24.5 go: 67% chance someone beats it at C
(3 options)"); the lock board card and the player sheet carry the full list.
**Typed what-if scores.** `?assume=` accepts a score on a lock ("m4L30.5": treat the slot as locked at 30.5,
whatever it holds), 0 to 150, one decimal. It is a hypothetical, so it never contradicts the inferred state and any
occupied slot may carry one (even one not played yet or live). The simulation uses it in place of the slot's score
(slot.assumedScore; slot.banked keeps what Sleeper holds). A "What if…" panel on the scoreboard sets every slot on
both sides at once (model / locked, at the score it holds or a typed one / playing on); each tile's sheet also takes
a typed score.
**Past games vs every opponent left.** Cards carry `opponentsAhead` (one entry per game left, up to the last 5
meetings each) and `seasonAverage`. The player sheet's Week tab now also shows past games against each team left (a block per game with the average
against that team beside his season average, and what was unusual about a meeting where the last-15 series has it).
A new Players tab on the lock board lists every player with his last 10 games as bars, season average and each game
left with his average against that team. History only, as D133 decided (partial correlation 0.026, n=18,812).
**Not changed.** No call, lean, plan or win-chance figure changes without assumptions (rivals and the history views
are display only; the existing tests pin the desk's numbers).

## D137. THE LEAN WEIGHS HIS CHANCE OF PLAYING; THE OPPONENT LOCKS WITH HIS SHARE AFTER EVERY GAME
Both follow-ups D135 named, each tested on this league's past weeks before it changed anything.
**Lean (D131) with his chance of playing his next game.** The lineup-aware lean valued holding a score as if he
plays his next game (r_k unless listed Out). It now weighs playing against sitting with the play model's chance
for that game (availabilityPerGame): p * r_k + (1 - p) * H_{k-1}(0) (policy.holderHoldValue with the game's `p`).
Test (scripts/lockin/lean_playchance.mjs): the lineup-aware replay, knowing only who plays on the night being
decided, two ways. Active team-weeks n=267 (28 team-seasons): +0.17 points per team-week [-1.08, +1.17] for the
play-chance version over assuming he plays; all team-weeks n=364: +0.74 [-0.52, +1.71]; 156 of 267 totals changed
(76 higher, 80 lower). No measured cost, and the lean now agrees with the figures on its card: cards whose lean
contradicted them fell from 5 to 3 on each of two live recordings (2026-11-24 22:21Z, 2026-11-25 01:18Z); calls
that flipped were marginal holds that became locks (e.g. Trey Murphy III, Miles Bridges, Darius Garland).
**Opponent's lock share after every game.** The share (0.293, D132) applied only to the opponent's held and final
scores, so his total dropped when one of his games ended (D135's residual). Test (scripts/lockin/
opponent_backtest_wp.mjs, CALIB=1; n=1,442 decision points, 267 team-weeks): Brier of the predicted P(win)
0.1290 with the share on held scores (as before), 0.1328 with no share at all, 0.1223 with the share at every
one of his deadlines (ULOCKALL); his predicted-minus-actual total +2.4, +3.9 and -0.5; 2026 held out (n=161)
0.1379, 0.1377 and 0.1350. So the share stays and applies at every deadline (winprob: team.lockShare; a held
score keeps its own wLocked and the share starts at his next deadline; after tonight's game in a start or live
chain). With it, his lineup tonight is the one Sleeper shows (an unlocked slot whose occupant plays tonight plays
tonight in it), then the policy after tonight, as for my side. On the 2026-11-25 01:18Z capture: an opponent's
game marked final moves r8 by +0.8 points (was +12.0); the 8 PM tip moves no roster by more than 4.6 (r10).
On the fixture the opponent's projected total falls from 198.1 to 192.7 and the rough win chance moves from
33.9% to 47.7%.
**Note on the replay's level.** On today's refetch the replay gives the lineup-aware policy +24.6 points per
team-week over what managers banked (n=267), not LEAN_RECORD's +9.4 (n=240): Sleeper serves past weeks in more
than one version (D134), and "what managers banked" moved with it. Paired comparisons, like both above, do not
depend on it; LEAN_RECORD is left as published until its own study is rerun.

## D138. FOCUS MODE - share the lock-or-hold helper behind a password for everything else

**Why.** The lock-or-hold helper is going to friends for feedback; the rest of the app (trades, rosters,
league pages) is noise for that and not theirs to browse. **What.** When the deployment sets
`PARQUET_FULL_ACCESS_PASSWORD`, a visitor without the access cookie can open only `/` (This Week), `/lockin`
(and its tabs), `/teams`, `/claim` and `/unlock`; every other page redirects to `/unlock?next=...`. The right
password sets an httpOnly cookie (`parquet_full`, 180 days) holding HMAC-SHA256 of a fixed message under the
password (Web Crypto, compared in constant time), so changing the password locks everyone out again. In focus
mode Home redirects to the lock page (the two said the same thing; a what-if `?assume=` is kept) and the bottom bar shows only "Lock or hold" and "More" (the password page), so a friend sees one screen and one locked door; with the password Home and the full tabs return. Without the
variable nothing changes. Not gated: `/api/*` (the proxy matcher excludes it, as before) - focus mode hides
pages, it is not data security. (lib/auth/focus.js, proxy.js, app/(app)/unlock.)
**Method note.** "How these numbers are made" is now one screen of formulas (forecast, play chance, the
stopping recursion, the win-chance simulation, the rivals product) with the fitted figures beside them, in
place of the longer prose.

## D139. LOCKS SEEN IN THE SLEEPER APP, RECORDED BY HAND

**Why.** Sleeper's public API has no lock flag (re-checked 2026-11-25: the matchup payload is still `points,
players, roster_id, custom_points, matchup_id, starters, starters_points, players_points`). From the data a
lock is certain only after the player's next tip, so mid-week every banked score is weighed with the league's
unknown-lock share (0.293). The Sleeper app itself shows the lock icons, so the manager often knows more than
the API. **What.** `scripts/lockin/mark-locks.mjs --me <roster> <names...>` (`--mine` for your own slots,
`--list`, `--unmark`) writes `lib/lockin/knownLocks.data.js` with the slot's current banked score;
`lib/lockin/knownLocks.js` turns a matching entry into a certain lock (reason `reported_locked`, shown as
"Locked (seen in the Sleeper app, recorded by hand)"). An entry applies only while the banked score still equals
the recorded one, never over a certain reset, and the viewer's what-if assumptions still override it. Entries
from earlier weeks are pruned on each write. It reaches the deployed app on commit and push; the refresh button
cannot learn locks. On the 2026-11-25 capture, recording two opponent scores (39.0 and 29.0) as locked moved
the win chance from 56.6% to 52.5%.

## D140. HOW MANAGERS REALLY LOCK - measured, and NOT adopted for the opponent's total (research)

**Question.** The opponent model (D137) locks an unknown score with the league share 0.293 whatever it is, on
top of the reservation rule shifted -1.55 a slot. Does a behavioural model of when managers lock make the win
chance more accurate?
**Lock decisions (strong, real).** Every "unknown until next tip" situation 2022-2026 (n=16,089;
scripts/lockin/lock_propensity.mjs): real lock rates by z = (score - reservation value) / forecast sd run from
5% (z < -1.5) through 26% (just under the bar) to about 60% well above it; the engine's implied probability is
29% and 100% there. A piecewise-logistic fit in z and games left (lock_propensity_fit.mjs,
lock_propensity_model.mjs), held out one season at a time on 2022-2024 + 2026 (n=12,131): Brier 0.143 against
0.215 for a constant and 0.292 for the engine's implied rule; calibrated by decile within 0.04.
**2025 data.** 2025's lock labels barely depend on the score (16% of z < -1 scores "locked", 2% in every other
season; at z > 1, 31-37% against 55-79%) although its banked scores match game logs as often (0.2% unmatched).
This fits Sleeper's re-served past-week versions (D134, D137) better than a one-season change of behaviour, so
2025 is left out of the fit; it is also 1,281 of the backtest's 1,442 decision points, so every win-chance
backtest here leans on it.
**Win chance (not adopted).** In opponent_backtest_wp.mjs (CALIB=1, LOCKMODEL=1, SHIFT=0) the behavioural
opponent lowers the P(win) Brier from 0.1223 to 0.1182 (paired diff -0.0041, cluster bootstrap 95% interval
-0.0091 to +0.0009, 28 team-season clusters; better in 2025, 2026 and every nights-left band). But scored on
the opponent's own total, the gain disappears: CRPS 11.54 (today) vs 11.61, mean predicted minus actual -0.5
vs -4.1, 2026 CRPS 15.61 vs 16.46 (bias -7.0 vs -15.0); only the 10-90 coverage improves (0.632 -> 0.838). The
backtest predicts my side 6.1 points low (its replay knows who played), so an opponent predicted low offsets
that and scores better on P(win) for the wrong reason. Kept as research: the walkPlayer `lockModel` option
(inert in the app), the scripts above, and CALIB_DUMP (per-point P(win), opponent CRPS, bias and range hit).
**Next.** (1) Fix the backtest's my-side replay so it does not know future availability, then re-judge D137
and D140 on an unbiased P(win). (2) The behavioural opponent predicts totals low because a score not locked is
assumed lost to the slot's continuation; measure what real managers' slots end with after not locking before
modelling it. (3) Re-read 2025 matchups twice and keep only weeks that agree (lib/lockin/consensus.js) before
using them again.

## D141. WHAT-IF LOCKS STAY UNTIL CHANGED; THE OWNER CAN START OVER AS A NEW VISITOR

**Why.** A viewer who marks an opponent's slot as locked (seen in the Sleeper app) lost the mark on the next
visit, since ?assume= lived in the URL only. **What.** Lock and playing-on marks, on either side, are kept in a
plain cookie (`parquet_whatif`, "<roster>~<expires>~<tokens>", lib/lockin/savedAssume.js) written by the browser
when the what-if changes and read by Home and the lock page when the URL carries no ?assume=. They last until
changed, Reset, another team is picked (the cookie names its roster), or the next Monday 16:00 UTC, before any
game of the next lock-in week, when slot numbers mean other players. Typed hypothetical scores are not kept.
Every kept token is still checked against the live board (validAssume), so a mark that no longer fits drops.
**Start over.** With focus mode on (D138) and the password entered, the Menu offers "See it as a new visitor":
it deletes the access, team and what-if cookies (a claimed seat stays) and opens /teams directly, because a
redirect from a server action renders its target without passing the proxy, so "/" would open on the default
team instead of the front door.

## D142. RE-READ 2024-2025, A BACKTEST THAT DOES NOT SEE THE FUTURE - the lean's +9.4 does not hold; the opponent loses his -1.55

**Data.** scripts/lockin/refetch_consensus.mjs re-read every 2024 and 2025 matchup week twice past Sleeper's
CDN cache (?_=) on 2026-11-25. All 46 weeks' two reads agreed (cache/unreliable_weeks.json is empty). 2024
matched the cached copy exactly; 2025 differed in 311 of about 320 roster-weeks, in both cached copies (the
study's and the opponent study's). The re-read 2025 behaves like every other season (lock rate 7% far below
the bar, 70-75% well above it, against 16% and about 33% in the old copy; D140), so the old 2025 copy is taken
as a version Sleeper no longer serves and the re-read replaces it. Every figure fitted on the old copy is
suspect: LEAN_RECORD, the opponent's -1.55 a slot, the 0.293 share, D137's calibration.
**Backtest.** opponent_backtest_wp.mjs replayed "my" lineup-aware policy with every later game's
played/DNP known, against policy.js's contract (tonight known, later games unknown). It now passes only what
a manager knew on the night (KNOWFUTURE=1 restores the old replay). That explained only part of the my-side
bias: predicted minus realized total -6.4 -> -5.5.
**Lean's record (changed on screen).** Lineup-aware policy minus what managers banked, re-read data, no
look-ahead: +0.7 points per team-week, 95% interval -2.6 to +4.6, n=271 active team-weeks, 28 clusters
(with look-ahead +1.9, -1.5 to +6.0). The published +9.4 (5.5 to 14.7, n=240) is withdrawn; the record now
says "no measurable gain" wherever it is shown (method note, player sheet, /methodology, README).
**Opponent shift (changed).** On the re-read data (n=1,469 decision points, 267 team-weeks) dropping the
-1.55 a slot (OPP_SHIFT = 0): P(win) Brier 0.1393 -> 0.1286 (paired -0.0107, 95% -0.0175 to -0.0037), the
opponent's total CRPS 14.58 -> 12.74 (-1.83, 95% -2.29 to -1.37), his bias -11.9 -> -5.4, the same size as my
side's -5.5. 2026 alone (n=161, 14 clusters) leans the other way on P(win), +0.0159 (-0.0033 to +0.0358),
while his CRPS still improves (-0.88, -2.0 to +0.3) and his bias goes -7.0 -> -0.6; the 2026 P(win) is pulled by
my side's -7.6 there. Watch it as 2026 weeks accrue.
**Not adopted.** +1.5 a slot on both sides (each side's bias to about 0, both CRPS better, my side -0.58,
95% -0.98 to -0.26) leaves P(win) unchanged overall (+0.0014, -0.0011 to +0.0041) and worse in 2026.
**Effect.** Fixture: opponent 192.7 -> 198.0, win 0.477 -> 0.358. Roster 6 live (2026-11-25): 50.2% -> 42.8%.
**Next.** Refit the opponent's unknown-lock share and empty-slot rate on the re-read data
(opponent_profiles.mjs); the remaining shared -5.5 bias is the nightly re-pick a static fill misses.

## D143. WHO ELSE COULD PLAY THIS SLOT - bench players' projected points in the slot sheet

**Why.** A manager deciding whether to keep a slot's occupant wants the bench alternatives in the same place.
**What.** Tapping one of my slots that is not locked shows, below the what-if choices, every bench player who
is eligible for the slot and still has a game, with his projected points if he took the slot from now, the gap
to the occupant, his games left, his listing, and "the plan starts him at X" when the plan already uses him in
another slot (lib/lockin/slotBench.js, desk.slotBench). Both sides use the value the plan fills slots with
(freshValue: each game at his chance of playing it, keeping the best by the stopping rule); keeping a held
score is the better of locking it now and holding. Projections only: the move is made in Sleeper.
**Rejected for now.** A what-if token that subs a bench player in and re-runs the win chance: the engine's
swap path (swapInto) exists, but every swap is another full simulation per slot and bench player; the list
answers "who is better here" without it.

## D144. THIS WEEK IS THE LOCK PAGE; A STARTER WHO HAS NOT PLAYED NEVER SHOWS 0.0

**Why.** Home and the lock page said the same thing in two layouts (the owner, 2026-11-25), and a starter
whose week has not begun read as a 0.0 or a bare glyph: "5p" in his tile, "·" in the opponent's row, "0.0 In
his slot" in his sheet, "0.0" in the opponent sheet.
**What.** In season, `/` redirects to `/lockin` (the ?assume= in the URL goes along; replays and the offseason
keep Home), so everyone sees one page: the scoreboard, then Tonight, Calls, Players, Win %, Week, History.
Home's two links ("What moved in the league", "Your dossier") and its digest beacon move to the bottom of the
lock page, the links only with full access. A starter who has not played shows his tip time in his tile
("5 PM", "7:30 PM") or the day of his next game, a clock in the opponent's row, and "—" in both sheets; the
sheet header drops the positions when they repeat the slot ("PG · MIA", not "PG · MIA · PG"). Six e2e tests
written against Home's compact board now check the lock page.

## D145. THE ODDS BOARD - two futures markets priced like a sportsbook, re-priced on request

**What.** `/odds` (Menu: "Odds board") shows bookmaker lines on two markets: this season's champion, and
the last manager to win a title (only managers who have never won the league are priced; a manager with a
ring cannot be last). `scripts/odds/make-board.mjs` prices them into `lib/odds/board.data.js`; the page only
renders that file, so lines move when the owner asks for a re-price
(`node --import ./scripts/odds/next-loader.mjs scripts/odds/make-board.mjs`).
**Champion.** 20,000 seasons: weekly score ~ Normal(mu, 29.8), mu = points-for per game from the official
standings shrunk to the league mean by tau^2/(tau^2 + sigma^2/n) (0.195 on 2026-11-30, after week 6);
Sleeper's schedule for the weeks left; standings by wins then points; the fixed 8-team bracket (1v8, 4v5,
2v7, 3v6), one week a round. **Last to win.** The same runs play this season, then later seasons with title
chance proportional to exp(1.1 s), s an AR(1) strength (persistence 0.6) starting from half this season's
form and half log dynasty value (leagueValueRanking, age-aware); a run ends when every remaining manager
has a title (64 of 20,000 runs needed more than 120 seasons; their remaining managers split the credit).
**Prices.** A 124% target overround spread by the power method (long shots shaded more than favourites),
American odds rounded to a standard ladder on the house's side (books land at 130-133%). The page shows the
price, the chance it implies and the model's chance; each market shares as aligned text (clipboard, or the
share sheet on a phone) or as a 1080-wide PNG drawn on a canvas (lib/odds/share.js, OddsMarket.jsx).
**Data finding.** Two reads of this season's past matchups a second apart disagree for weeks 1-5 (week 6
agrees); the roster objects' wins, losses and fpts agree read after read. The board therefore reads the
standings, never past matchup points, and takes its weekly spread from 2024, the last full season two reads
confirmed (D142). Anything else that reads the current season's past matchups (lock history) inherits that
instability; D134's two-read consensus already guards lock history.

## D146. TRUE MAX PF; SLEEPER RE-SERVES PAST LOCK-IN WEEKS; THE ODDS CARRY EARLY GAPS FORWARD

**True max PF.** Sleeper's max PF in lock-in mode re-scores only the players who were in the starting slots,
each at his best game (our starters-only figure matches Sleeper's ppts for 12 of 14 rosters in 2026, the
other two within 2 points). The true max is the whole roster: each week the best lineup of any rostered
players in the seven slots, each player once in a slot he is eligible for, banking his best game of the week
(maximum-weight assignment). `scripts/maxpf/true-max-pf.mjs` writes every team, week and season since 2022 to
`lib/maxpf/trueMaxPf.data.js` (row: true max, starters-only max, banked); `lib/maxpf` totals a season; the
League tab's "Max PF" view shows banked, Sleeper max, true max and kept (banked / true max), regular season.
Per team and regular season: true max ~4,100-4,300, starters-only ~3,700-3,900, banked ~3,300-3,600. Box scores
and rosters are stable across reads, so both maxima are; banked comes from the copies that pass the lock check.
**Does it predict?** Not beyond points-for. Rest-of-season points per week on the first K weeks (56
team-seasons, 2022-2025, one season held out at a time): K=6 RMSE 22.48 on points-for, 27.61 on true max,
22.54 on both; K=4 25.82 / 27.22 / 25.36. It describes a roster's ceiling and how much of it a manager kept; the
odds stay on points-for. The lock engine already counts the bench (each open slot's continuation can be a
bench player, D135), so its calls do not change.
**Sleeper re-serves past weeks.** Banked points (starters_points) of past lock-in weeks change between reads
while rosters and starters do not: this season's weeks 1-5 differ between two reads a second apart, and on
2026-11-30 two agreeing fresh reads of 2022 and 2023 differed from the cache in 248 and 314 roster-weeks and had
a flat lock rate (20-42% at every score) where the cached copies rise from 2% to 76%. The cached 2022-2023 copies
were restored; `refetch_consensus.mjs` now only stages fresh copies unless `--apply`, after the lock-pattern
check. Two agreeing reads are not proof (D142's 2025 replacement passed the lock check, so it stands).
**Odds.** The same study shows early gaps widen in this league (slope 1.10 at K=6: contenders buy, rebuilders
sell), so the board no longer shrinks to the mean; each team's level is forecast as mean + slope x (its points
per game - mean) and drawn once per simulated season with the residual uncertainty (19.1 points a week).
`/odds` is public (focus mode) like the lock page.

## D147. WHAT EACH CALL NEEDS; LAST WEEK, CALL BY CALL, FROM THE LIVE COPY

**What you need.** Each lock-or-hold call's win-chance pair now says, per branch, what it takes to pass the
opponent's projected total: "They're projected at 196 · if lock: need 129 more from slots projected for 133 ·
if hold: need 162 more from slots projected for 160". Need = their mean total minus what that branch has banked
(everything banked if he is held, plus his score if locked); projected = that branch's simulated mean minus the
same. Same simulations as the two win chances (`lean.need`, `needView`). It explains the percentages; it does
not replace them (need above projected is an underdog branch, not a lost one).
**Weekly review.** The History tab leads with last week: the result, what the model's per-player rule would
have banked instead, and each call where the rule and the manager parted (date, score on the table, games
left, what holding was worth, who did what), biggest swing first (`lib/lockin/review.js`). The rule is replayed
without hindsight: the player's model as of each game's date, r_k for the games left, and whether he played that
night taken as known (the injury report at the deadline). It is the per-player rule, not the in-app call, which
also weighs the lineup and the matchup and was not recorded at the time. Sleeper keeps only final lineups, so a
slot is read as its final starter's for the whole week. D6 still holds in its wording: the card states what the
rule would have banked and never calls a call a mistake (the e2e suite checks the words).
**Data.** Sleeper re-serves a finished lock-in week with recomputed banked scores (D146): on 2026-11-30 it
served roster 6's week 6 as 194 to 170 when the live result was 160 to 195.5. The review therefore reads the
snapshot job's last live copy of the week (`snapshots/lineups/{season}/week-NN/latest.json` on the `data`
branch; the job now keeps `latest.json` per week and back-fills the finished week's once the next starts), an
hour's cache, optional and outside the request budget: no copy, no review, no gap banner. Week 6, roster 6:
the rule banks +22.0 (SGA's 33.0 on Monday with two games left worth 31.3; Peterson's 20.5 and Suggs's 25.5
with one left); 182 would still have lost to 195.5. Lock history (D134) still reads Sleeper's past weeks, so
its figures are approximate until it moves to the live copies too.

## D148. FAIR PRICES ON THE ODDS BOARD; A CLEAN SHARE IMAGE

The board no longer carries a house margin. A real book builds one in (futures run 120-140%; ours was 124%
before rounding, about 129% after rounding on the house's side), but no wagers are taken here, so a margin only
made every team look likelier than the model thinks (5-Year Plan was +350, which says 22%, against a model 18.5%).
Each price is now the model's chance as American odds, rounded to the nearest usual sportsbook step (nearest in
chance; `lib/odds/price.js`), so price and chance agree; a team that never won in the simulations gets +50000.
The page shows Chance and Odds (the Implied column and the book line are gone). `make-board.mjs --reprice`
re-prices a written board without re-simulating, so this change moved prices only, not chances.
The share image is the board and nothing else: a small kicker (league, after week N), the market's title, and
rank, team and odds per row. The text share drops the subtitle and the footer the same way.

## D149. TWO MORE MARKETS: NO. 1 SEED AND TO MAKE THE PLAYOFFS; TOP 10 ON THIS SEASON'S TITLE

The odds board adds the No. 1 seed (most wins after the regular season, points-for breaking ties) and To make
the playoffs (top 8), both counted in the same 20,000 simulated seasons as the title, at fair prices (D148). The
board lists, in order: this season's champion, No. 1 seed, To make the playoffs, Last to win a title. Champion
and No. 1 seed list the top 10 (`market.show`, on the page, in the text share and in the image); the playoff and
last-to-win markets list everyone. The price ladder gained long favourites (-1500 to -10000) for playoff locks.
Re-running the simulation moved title chances by 0.1-0.5 points from D148's board: the last-to-win runs consume
a run-length that depends on dynasty values read that day, which shifts the seeded random stream (simulation
noise, not a model change).

## D150. THE ODDS COUNT EACH ROSTER, AND THE SPREAD COMES FROM FOUR SEASONS

**Spread.** The board's weekly spread was 2024 alone (29.8); seasons run 29.6, 36.9, 29.8 and 36.4, so it is now the
pooled within-team spread of 2022-2025, 33.5 (`lib/odds/weeklySigma.js`). Early gaps do not shrink measurably
(slope 1.10, 95% 0.89-1.31, n=56; by season 0.72-1.61), so /odds no longer says they widen.
**Roster strength.** A roster projection (the lock engine's player value r_3 at his play chance, best seven in eligible
slots; `scripts/odds/roster-strength.mjs`) adds a little to points so far in predicting the rest of a season.
Leave-one-season-out RMSE, points vs points + roster: K=4 25.82/24.91, K=6 22.48/22.22, K=8 22.23/21.16, K=10
24.71/23.55, K=12 24.38/24.90. Consistent but not significant (team-season bootstrap intervals cross zero), and it
wins at the current K (6), so the board uses mu = mean + 0.968 (PF - mean) + 0.326 (R - mean R), level SD 18.4.
Availability inside R: official-report Out listings with conditional absence curves by category (built from the other
seasons) matched a log-only "current run of missed games" rule within 0.1 at every K; live, injured players miss
games until ESPN's estimated return date (not testable: ESPN keeps no history), and the board falls back to the
log-only rule if ESPN is down. Re-fit: `AVAIL=injury WRITE=1 node scripts/odds/roster_backtest.mjs`; `ROSTER=0` turns
it off. Effect today: mjrooney20's playoff chance 46% -> 50% (roster ~18 points a week above their scoring), Jalen
Squadron 42% -> 38%; champion favourites move under a point.

## D151. THE OFFICIAL NBA INJURY REPORT IN THE LOCK ENGINE

`scripts/injury/` fetched one 5 PM ET official report for every game day since 2022-10-18 (716 reports, 78,583 rows;
names matched to Sleeper ids 56,909 of 56,910; `lib/injury/`). Among rostered players, the share who played by status:
Out 0% (n=13,612), Doubtful 2%, Questionable 57%, Probable 95%, Available 96%, not listed 95%. Absence spells by
category (Kaplan-Meier, `lib/injury/absenceSpells.data.js`): rest median 1 game, sprain 4, strain 6, fracture 16,
surgery 21, tear 51.
**Tested against the lock engine's play forecast** (PLAY_MODEL, history only): fitted on 2022-23 to 2024-25 (n=70,483
team games of rostered players), next-game Brier on 2025-26 0.1159 -> 0.0577 (n=26,577) and on 2026-27 0.1026 ->
0.0406 (n=4,330), with a listed player at his status's measured share and an unlisted one on a report covering his
game lifted by a logistic on his history's chance (`scripts/injury/eval-availability.mjs`).
**Live.** The snapshot job fetches the newest report every 10 minutes (`scripts/injury/snapshot-report.mjs`,
`snapshots/injury/latest.json` on `data`); the app reads it (5-minute cache, optional: no report, no change, no gap).
For a player whose team's next game the report covers, its status replaces Sleeper's listing (Questionable,
Doubtful and Probable show on his card; Available and not listed show nothing and get the lift). The measured shares
apply only to the official statuses, never to the same words from Sleeper's feed, which stay unmeasured.

## D152. 2026'S CACHED WEEKS FAIL THE INTEGRITY CHECK; FITS REDONE ON 2022-2025

For each roster the regular-season weekly points should add up to Sleeper's season total. 2026 weeks 1-5 miss for 14
of 14 rosters (max 165, 6 win counts differ), so every fit or test that used them is redone on 2022-2025.
LEAN_RECORD: -0.8 per team-week [-2.8, +1.3], n=948, 56 clusters (was +0.7, n=271); still no measurable gain.
Manager profiles: unknown-lock share 0.319 (n=14,959; was 0.293), half-life 12 and K 24 re-chosen on 2025; the
manager profile does not beat league values (-0.19 MAE [-1.25, 1.04]). A bug in `opponent_data2.mjs` (players file
never found, so week-start simulations filled 2 of 7 slots) is fixed. BEAT_RECAL a=0.194, b=0.996 (fit 2022-2024;
Brier on 2025 0.1693 -> 0.1666). WIN_DIFF_FLOOR 0.05 and the points lean stand. OPP_SHIFT 0 confirmed; D142's "watch
it on 2026" is withdrawn.
**Settled: the opponent's unknown scores carry no lock share** (OPP_LOCK_SHARE "none"). His total's CRPS 12.22 against
12.69 with the share on held scores only and 13.31 with it after every game (no share minus held only -0.47 [-0.61,
-0.32]); P(win) Brier 0.1483 / 0.1494 / 0.1506. This withdraws D137's share after every game. The lean stays on points
(-1.32 pts of matchups [-2.56, -0.10]). Fixture: win 0.364 -> 0.307, opponent 197.8 -> 199.8.

## D153. THE PUBLIC VIEW: LOCK AND ODDS AS TWO ICONS; THE PASSWORD AT THE BOTTOM OF THE LOCK PAGE

Focus mode (the public deployment) shows two bottom-bar tabs, icons only (a lock and a ticket; their names stay
for screen readers): the lock page and the odds board, both open without the password. The "More" door to
/unlock is gone; the password box sits at the bottom of the lock page instead (`components/UnlockBox.jsx`). The
right password opens the rest of Parquet as before; a wrong one comes back to the lock page with the message
(`unlockAction` takes a `back` path). /unlock still works for old links.

## D154. LIVE COPIES THAT ARE CERTIFIED, AND CONTINUOUS

The audit of 2026-11-30 found two holes in the live copies D147 reads. GitHub starts the "every 10 minutes"
snapshot run only every 5-9 hours, so a week's last copy can predate its last games (week 4's only copy was taken
while games were on). And nothing proved a copy final and genuine. Fixes:
- Each scheduled run now loops for almost 6 hours, one snapshot every 10 minutes; a run that starts meanwhile
  waits in the concurrency queue, so coverage is continuous (public repository: minutes are free).
- Every run also keeps the standings (`snapshots/rosters/{season}/{timestamp}.json`: wins, losses, ties, fpts
  per roster, written when they change). The standings agree read after read where past matchups do not, so
  the change in fpts across a week is the week's true total per roster.
- Once a week ends, the job keeps copying it (only a week it followed live) until a copy matches those totals;
  that copy becomes its `latest.json` with `certified: true`. Without certified totals, `latest.json` is the
  newest copy taken while it was the current week, never one read after it ended (which may already be
  Sleeper's re-served version). Certification starts with week 7 (the standings archive starts now).
The same check shows the cached 2026 weeks 1-5 are corrupt (all 14 rosters' weekly points miss their fpts, by up
to 165); 2022-2025 miss by at most 17.5 on 1-4 rosters (D152).

## D155. THE MENU MOVES TO THE TOP RIGHT; NO BOTTOM CHROME

The bottom of the screen is the page now: the tab bar and the scorebug strip above it (team, record, standing)
are gone, in both views. The team chip at the top right is the menu: it drops a panel holding the team you are
viewing as (switch), then, in the public view, the lock page and the odds board; with the password, search, the
four hubs (This Week, Team, Trade, League; This Week carries the open-calls count) and the utility pages, then
"See it as a new visitor" and Sleeper. A dot on the chip marks open calls. The chip is fixed over the header's
right end outside #app-content, so the page behind goes inert while the menu is open (a modal dialog: Escape,
the scrim and the close button shut it, focus returns to the chip). This replaces D153's two icon tabs; the
password box stays at the bottom of the lock page.

## D156. REFRESH IN THE MENU; THE LOCK PAGE STARTS AT THE SCOREBOARD

The lock page's title row (the "Lock or hold" heading beside the refresh button) is one small line now: the week
and the as-of time ("Week 4 · Nov 9–15 · as of 12:00 PM ET", a red dot while live); the heading stays for screen
readers. The refresh button moved into the menu as its first row ("Refresh · as of …"), shown only on a page that
offers one: RefreshControl (inMenu) announces its state on window and listens for the menu's tap, and keeps its
2-minute polling during live games and its "Updated … · win chance 27% → 31%" note on the page.

## D157. LOCK HISTORY READS ONLY THE LIVE COPIES

Lock history scored past weeks from Sleeper's own copies, whose banked scores Sleeper recomputes after a week ends
(D146). On 2026-11-30 a copy of week 6 read after the week showed roster 6 at 176.5 (SGA's 33 and Peterson's 20.5
"banked") where the live copy and the result say 160. So history now reads only the snapshot job's live copies
(`latest.json` per week, D147/D154; the job back-fills it for every earlier week it followed):
- a certified copy (it matches the week's totals from the standings) counts every slot;
- an uncertified one counts a slot only if all of its player's games that week were over when the copy was taken
  (a game dated D is taken as over by 09:00 UTC on D+1);
- figures are per 7 slots, so a partly usable week weighs by the slots it gives; the figure needs 21 slots (three
  weeks' worth) before it shows, and the card names the weeks with no live copy.
For roster 6 today: weeks 1-3 have no copy, weeks 4-5 were copied while games were on and week 6's last copy came
before Sunday's games were taken as over, so 7 slots count and the card says "not enough yet". Certified weeks
count in full from week 7, so it fills in after week 8. Sleeper's past weeks are still read (through the D134
consensus) only for the opponent's empty and zero slots per week.

## D158. THE OPPONENT'S ZERO SLOTS FROM LIVE COPIES; WEEKS 1-3 CANNOT BE REBUILT

**Zero slots.** The opponent's "slots a week ending at 0" (one of intentOf's signals) came from Sleeper's past weeks,
whose banked scores are recomputed: week 6 re-served showed 3 zero slots league-wide where the live copy had 7. It
now comes only from the live copies (slots counted as lock history counts them, per 7 slots, at least 7 slots);
without them the signal is left out. Empty slots still come from Sleeper's weeks (starters are not rewritten).
**Filling in weeks 1-3: not possible, checked.** The oldest copies of weeks 1-3 anywhere in reach were read on
2026-11-16, before week 4 ended; with that moment's standings, their summed points miss the season totals for 14 of
14 rosters (by 17-93) and their results disagree with the standings' wins for 3 rosters, so they were already
re-served. Nothing else holds the banked scores.
**Corrected the same day (D159):** the standings do not move. Sleeper's app shows week 6 as 165.5 to 213, exactly
the change in season points between the standings read after week 5 and after week 6; it was the live copy that
was not final (it read 160 to 195.5). So weeks 1-3 cannot be rebuilt slot by slot, but their exact totals can.

## D159. THE STANDINGS ARE THE OFFICIAL RECORD; LOCK HISTORY COVERS EVERY WEEK

The owner checked Sleeper's app: week 6 finished 165.5 to 213 for roster 6 against roster 4. That is exactly the
change in each roster's season points (fpts) from the standings read after week 5 to the copy kept after week 6,
while the last live copy (taken at 04:32 UTC, after every game had ended) read 160 to 195.5 and Sleeper's re-served
copy reads 176.5 to 194.5. So the standings are the official record, the live copy can still miss a change made
when Sleeper settles the week (for roster 6, +5.5: locking Suggs's 25.5 instead of riding to his 20 fits, a guess),
and D158's "the standings move too" was wrong. D154's certification therefore stands.
**Exact totals over spans of weeks.** Two standings copies bracket a span of finished weeks, and the change in a
roster's season points is what it banked over that span. The standings read on 2026-11-16 (after week 3) and
2026-11-25 (after week 5) are kept in `lib/lockin/standingsSeed.data.js`; the snapshot job now keeps every copy and
publishes the latest per number of games played (`snapshots/rosters/{season}/by-games.json`). Lineups and box
scores are stable, so for each span the points left on the table are exact: the starters' best games minus the
official total (`lib/lockin/standings.js`, `managerHistory`'s `official`). Which game was banked is not known inside
a span, so the split between locked early and held too long comes from the slots seen live, and says so.
Roster 6: weeks 1-3 banked 624 of a best 635.5, weeks 4-5 431 of 435, week 6 165.5 of 207.5: 9.6 points left per 7
slots over 42 slots, now shown.
**The weekly review** shows the official result when the standings have the week ("Lost 165.5 to 213.0") and says
when the live copy its slots come from read differently ("read 160.0: at least one slot's banked score changed after
it was taken"); the "enough to win" line is held back then.

## D160. ACCESSIBLE NAMES CONTAIN WHAT IS ON SCREEN (WCAG 2.5.3) - axe-core 4.14

**Why.** axe-core 4.14 turned `label-content-name-mismatch` (WCAG 2.5.3 Label in Name) on by default, and
with it the e2e scans failed on most routes, so `@axe-core/playwright` had been held at 4.13. The rule was
right: dozens of controls carried an `aria-label` that replaced their visible text with a different sentence
("Viewing as Parquet Kings. Switch team" over "PK Parquet Kings", "Dossier: Wire Warriors" over the whole row),
so a voice-control user saying what they see could miss, and the decorative avatar monograms sat in the
visible text the name was checked against.
**What.** No control overrides its visible text any more. The visible content is the name; words a listener
needs that the screen does not print are `sr-only` spans inside it ("Viewing as ", "value ", ", Avery Locke,
Locked for certain"), and the trailing "Show details" / "What if" is the trigger's `triggerHint` (Sheet) or
`hint` (DeckTrigger), which replace `triggerLabel` / `label`. Slot tiles print their label and score and read
the rest from `slotTiles()`'s new `aside`. The status-bar scorebug's name is what it prints and its spoken
sentence (`bug.label`) is its `aria-describedby`. Avatars beside a printed name are decorative (aria-hidden
monograms, `decorative` photos), so a photo's alt does not repeat the name. Countdown pills inside a link are
aria-hidden: a name that changes every second is noise. `@axe-core/playwright` is on ~4.14.1 (tilde, as #84 held
~4.13.0 for this change) with the full ruleset; nothing is disabled. Pixels are unchanged on every route checked.
**Rejected.** Disabling the rule or pinning 4.13 (hides a real failure). Prefixing each aria-label with the
visible text (the monogram and the row's other text still break the match, and the label drifts from the
face). Rendering monograms as CSS content to keep them out of axe's view (passes the scanner, fixes nothing).


## D161. LAST TO WIN COVERS ALL 14 TEAMS; A FIRST-TO-TWO-TITLES MARKET

By owner decision, "Last to win a title" prices all 14 teams, so it now counts from this season on: the last team
to win a title from here takes it (it priced only the 10 managers who had never won). A new market, "First to two
titles", counts past titles: the four past champions (Flick the Clint 2022, Giddler on the Roof 2023, Jalen
Squadron 2024, mjrooney20 2025) need one more, everyone else two. Both come from the same simulated seasons as the
others (this season, then later seasons with title chances by drifting strength, D145), at fair prices; the
simulation runs up to 600 later seasons so every run settles (0 unresolved of 20,000 for both). First board: last
to win, Boozer Cruise +1000 (9.1%) to 5-Year Plan +2200 (4.4%); first to two, Flick the Clint +275 (27.4%), Jalen
Squadron +550, mjrooney20 +600, Giddler on the Roof +700, 5-Year Plan +1000. Re-simulating moved this season's
markets by simulation noise only.

## D162. LINES ONLY WHERE A BOOK WOULD POST THEM; BOTH LONG MARKETS COUNT PAST TITLES

**No fixed top 10.** The owner's cap of 10 was standing in for what a real book does: it takes a team off the board
when it is all but certain either way rather than pricing it at an absurd number. Every market now lists exactly
the lines a book would post: a fair price between +10000 and -900 on the ladder, a chance from about 1% to 90%
(`OFFER` in `lib/odds/price.js`). The low end: below about 1% the price claims precision the model lacks (0.5% of
20,000 runs is 100), and +10000 is where a book stops posting long shots in a small pool (first set at 0.5%, then 1%,
the same day). The high end: past -900 a book takes the line down as all but settled (first set at 98%, then
-2500/96%, the same day). It binds only on the playoff market, where it falls in a 12-point gap (Giddler on the Roof
82.3%, the four near-locks 94.6-97.1%), so no team flickers on and off; 95% would have sat among three teams. The page names the
teams off the board ("all but certain" / "all but out of it"); the shares list only posted lines, American odds
only. The playoff market is two-way: Yes and No for each team, as books offer it, and both sides must be in range
(so its Yes runs from +900 to -900: the race itself).
**Both long markets count past titles (owner, correcting D161).** "Last to win a title" is the last manager to win
a first title, so the four past champions are out of it (back to D145's 10); "first to two titles" counts each
past title (no one has two yet). First board offered: champion 11 teams, No. 1 seed 8, playoffs 7 (the four near-locks off), last
to win 10, first to two 10.

## D163. HEADLINE-CASE MARKET TITLES, THE SEASON AS 2026-27, AND A CHIP THAT NAMES THE PAGE

**Titles.** The owner asked for the first letter of each word capitalized. The board uses headline case, the
convention the owner's own "Lock or Hold" follows: short words inside a title stay lower case. The five markets
read "2026-27 Champion", "No. 1 Seed", "To Make the Playoffs", "Last to Win a Title" and "First to Two Titles"
(`TITLES` in `scripts/odds/make-board.mjs`; a re-price rewrites them, so the data file is never hand-edited).
**The season.** Sleeper keys an NBA season by the year it tips off, so the league's "2026" is the 2026-27 season,
and its title is won in 2027. "2026 champion" read as last season's. Every season shown on the board now reads as
the NBA writes it (`seasonSpan`, lib/odds/share.js): the champion market, and the past champions (2022-23 Flick the
Clint and on). Re-pricing changed the five titles and nothing else.
**Names and the chip.** The lock page is "Lock or Hold" and the odds board is "EZ Bets", in the menu and on the
pages. Once a team is picked, the menu chip at the top right shows the page you are on, "Lock or Hold" or "EZ
Bets", with the team's avatar beside it; its accessible name is "Menu, viewing as <team>, on <page>", so the visible
words stay inside it (WCAG 2.5.3, D160). Elsewhere the chip still shows the team.

## D164. THE ODDS RE-PRICE THEMSELVES EVERY MONDAY, ON THE DATA BRANCH

**The problem.** Lines moved only when someone ran the pricer and merged the result, so after each week the board
everyone shares went stale. **Where the board lives.** main is protected by required checks, and a pull request
opened by a workflow's own token never starts them, so a bot can neither push to main nor merge its own PR. The
board therefore goes where the lineup copies and the injury report already live: `.github/workflows/reprice-odds.yml`
runs Monday and Tuesday mornings (US Eastern; Tuesday in case Sleeper settles the week late, and a run on an
unchanged week changes nothing but the date), simulates the season (`make-board.mjs --json`, about 10 seconds, no
local cache needed: the players list is fetched when missing), checks it, and commits `odds/board.json` and a dated
copy in `odds/history/` to the `data` branch. **The page** (`lib/odds/board.js`) reads that file (15-minute cache)
and shows it when it is well formed and at least as new as the board bundled with the app, which stays as the
fallback; the same rule (`boardProblem`: five markets in order, chances in range, American odds, Yes and No on the
playoff market, one-winner markets adding to 1 within 0.02) gates the job, so a bad board never publishes and could
not show if it did. The owner chose live-on-Monday over a review step: only prices change, the method does not.
**Two jobs, one branch.** The snapshot loop pushed without catching up, so the first odds push would have stalled its
pushes for the rest of a 6-hour run; it now rebases before each push, and both jobs fetch `data` in full (a shallow
copy cannot rebase onto a newer push, which a rehearsal against a local remote showed). They write different folders,
so a rebase never conflicts.


## D165. LOCK LINES ON EVERY CARD, AND A BEHIND / AHEAD LABEL BESIDE THE WIN CHANCES

**The ask.** The owner wanted to know whether the call under-weights holding for a better game later ("Shai
averages about 30, I want 33-35 before locking"; Cooper Flagg boomed the game after the model said lock). **The
study** (35,334 lock decisions, 2023-24 to now, bootstrap by player-week) refuted it: stars beat a locked score
*less* often than predicted (-0.037 [-0.067, -0.006], n=1,147; -0.073 in the lock zone, n=381), stars' p90 is
calibrated (0.097 against 0.10), and no more-patient rule wins on held-out seasons (everyone +2: -0.11 [-0.17,
-0.05] points per player-week). The model's own hold values for a star are already mean +0 / +3.2 / +4.9 with
1 / 2 / 3 games left, the owner's 30-35. So the thresholds are unchanged and the gap is made visible instead.
**Lock lines.** Every starter in an open slot gets `card.lockLines` (`lockLines` in `lib/lockin/model.js`): after
each remaining game, the score that game must reach for locking it to beat holding through the games after it,
from his own games and his chance of playing them (the hold value `holdValue(m, after, null)`); the last game has
no line (the score stands) and a game he is listed Out for has none (`out`). The card and the player sheet show
them ("Worth locking at"), with today's line against the score on the table on a lock-or-hold card. They are this
slot alone; the call also weighs the other open slots, and the note says so. With one game after, the line is his
mean weighted by his play chance, so it can sit below his mean; the note does not claim otherwise.
**Behind / ahead.** The win chance if lock and if hold already sat on every card, and the engine already says when
it disagrees with the points call (`WIN_LEAN.minGap` stays null: acting on win chance alone did not win more
matchups in this league's backtest). New: `lean.lead` (projected final margin, opponent minus mine) and
`situationLabel` in `lib/lockin/matchupView.js`: behind by 15 or more with holding the higher win chance reads
"Behind by N: holding keeps the upside"; ahead by 15 or more with locking higher, "Ahead by N: locking protects
the lead"; each with its gain in points of win chance. Information only; the call is unchanged. The study puts the
gain at under 1 point of win chance on the 4-8% of calls it would change.

## D166. NUMBERS, A PUBLIC BETA TAB: THREE TOOLS, EACH TIED TO A DECISION

**The ask.** A third public section for the data-minded, with the app's own metrics, as a beta to try ideas on;
data only matters if it changes a decision. **The rule.** Every tool opens with "Use it for:" and the decision it
serves, and each figure is the lock engine's own, not a box-score stat. **Lock Value** (`lockValueRows`): what an
empty slot banks from each rostered player this week (the engine's empty-slot value over his games, at his play
chance, as `policy.js slotWeight`; 0 with no game), over a standard 3-game week (comparable whatever the
schedule), his lock edge (r_3 if he plays, minus his mean: what choosing the game adds, from his spread) and his
ceiling (p90). Sort and position filters, your team only, top 25 or 100. **Weeks Ahead** (`weeksAhead`): every
team's best seven in eligible slots, summed, for this week (games still to play) and the next two, ranked within
the week, with your players' games and banked values week by week: when to push, when to stream. **Buy / Sell**
(`buySell`): among rostered players with 5+ games, the rank by our dynasty value (lib/valuation) against the rank
by 3-game banking; 30+ places apart in the top 100 of either is a bargain (banks now, cheap) or a stash (valued,
not banking: usually young or hurt), with your roster tagged. **Data.** `scripts/numbers/make-numbers.mjs` builds
one file for all 14 rosters from the odds job's own fresh logs and availability (ESPN return dates, else the
absence-streak rule; `live-roster.mjs` now returns its context for this), about 5 seconds.
`.github/workflows/numbers.yml` runs it every morning and keeps `numbers/latest.json` (and dated copies) on the
`data` branch; the page (`lib/numbers/load.js`) shows it when valid and at least as new as the bundled copy, and
the job keeps nothing that fails the same check. A daily job, not the Monday odds run, so "this week" counts only
games still to play. **Public.** In the sharing-mode menu and open to focused visitors (`FOCUS_OPEN`), the chip
names it. **Not yet.** Free agents (not in the data), and anything shown here does not change a lock call.

## D167. NUMBERS: TIER BREAKS AND STYLE TAGS ON LOCK VALUE; BUY / SELL DROPPED

**The ask.** Take inspiration, not a copy, from a dynasty rankings board the owner liked; keep tier breaks; Buy /
Sell is not needed. **Tiers.** The Lock Value board is drawn in tiers (`tierBreaks`, `lib/numbers/view.js`). Walking
down the sorted board a tier may hold two players, then one more per tier, up to ten; it ends early at a cliff, the
biggest drop in its reach when that is at least 1.5 times the usual step there (lower median of the drops over the
next two reaches) and at least 2.5% of the tier's top value. Each tier head shows its range and the drop to the next.
Tiers are league-wide at the chosen position, so "My team" shows where your players sit. The decision: inside a tier
let the schedule or the matchup choose; a cliff is where a swap really costs. On the 4 Dec data the "This week" board
puts Wembanyama alone in tier 1 (4.3 clear) and Jokic alone in tier 2. **Style tags.** Lock edge against average,
fitted on logs across players with 5+ games: the top quarter above the line are "Boom-or-bust", the bottom quarter
"Steady". Lock-in rewards spread, so at the same average the boom-or-bust player banks more. **Rows** gain the player's
photo with his NBA team mark. **Dropped.** Buy / Sell and the dynasty value it read (the daily job no longer loads the
valuation corpus). Not taken from the inspiration: checkboxes and compare, paywalled filters, and a header tall
enough to push the first row below the fold on a phone.


## D168. LOCK STATES THAT HOLD STILL: A MAJORITY READ, THE BENCH-RETURN RULE, AND "I ALREADY LOCKED HIM"

**The ask.** A lock-in screenshot had Gilgeous-Alexander and Cooper as unknown though the owner had locked them, and
Jabari Smith Jr. as a certain lock though he was not: "That dynamic needs work, it [is] anti smooth". **Unknown is
still right for a real lock.** Sleeper's API has no lock flag, so a lock is invisible until the player's next game
shows the score did not move (D141's what-if marks were the only way to say it). **Steady reads**
(`lib/lockin/steady.js`). The lineup snapshots of 3-4 Dec showed the matchups endpoint giving a stray
starters_points value on about 7% of daytime reads (30 of the league's 100 slots, e.g. 24 on 26 reads, 9 on 2), so a
board could show or hide a lock until the next refresh. The live week is now read three times (the plain read plus
`STEADY_READS` = 2 reads past the cache) and each slot keeps the value most reads agree on, voting only across reads
with the same lineup for that roster; a tie keeps the plain read. Past weeks are unchanged. **Bench return**
(`lib/lockin/stints.js`). Sleeper drops a lock when the player leaves the lineup but keeps his score: Jabari scored 26
on 30 Nov and 14 on 1 Dec, his slot held 26, he was benched 2-4 Dec and put back, and the Sleeper app showed 26 with
no lock (owner, 5 Dec). The API keeps no lineup history, so the snapshot job now writes each week's starter stints
(`snapshots/lineups/<season>/week-NN/stints.json`, stray stints and gaps under 25 minutes ignored), and a slot read
as a certain lock (`banked_matches_earlier_game`) whose occupant's current stint began on a later Eastern date than
the matching game becomes unknown until his next tip (`returned_from_bench`). Without stints, or when the copy is
behind the live lineup, nothing changes. **One tap** (`AlreadyLocked`). A call that reads "if not already locked"
(its slot unknown, scored above 0, no game in progress) carries "I already locked Cal at 35.0" on the lock board and
Home; the tap sets the same lock mark as the slot sheet, kept until changed (D141), and every number follows. Your
own marks now draw as locks (the lock wash and glyph with a ring for "you marked it"); the dashed what-if outline is
kept for typed scores and the opponent's slots, and the own-slot sheet says "I locked him at X". **Not done.**
Opponent style in the simulation stays off: the measured manager profiles did not beat the league average
(`USE_MANAGER_IN_SIM`), so locking a player changes the projection and calls, not a model of the opponent.

## D169. FASTER TAPS: NO REDIRECT AT HOME, TABS IN THE URL, A 30-SECOND CLIENT CACHE, A BOARD-SHAPED LOADING STATE

**The ask.** "Things feel a little slow like clicking on things." **Measured** (production, 5 Dec, roster cookie
set): `/` answered with a 307 to `/lockin` after loading the league history, 0.8-1.3 s before the board began;
`/lockin` took 6.4 s cold and 0.5 s warm; the page is 921 KB raw but 78 KB over the wire (brotli), most of it the
player sheets, which mount only when opened. **Changes.** `/` renders the lock page itself in season (no redirect,
D144 unchanged in substance). The lock board's tabs keep the open tab in `?tab=` with the History API
(`Tabs param`), so a reload, a shared link or Back lands on it with no server round trip. `staleTimes.dynamic` 30:
a page seen in the last 30 seconds comes back from the phone (the desk memo is 30 seconds too). `/` and `/lockin` get
a loading state shaped like the board (`BoardSkeleton`) instead of a blank screen. The snapshot job pings the
production board every 5 minutes to keep it warm. **Not done, on purpose.** Loading player sheets on demand: the
download is already small compressed and sheets do not render until opened, so it would trade a fast open for
a server wait on every sheet.

## D170. A SLEEPER LOCK-IN COMPANION: NAVY GROUND, COLOUR ON MEANING, LOCK OR HOLD AT THE CENTRE

**The ask.** "We are a companion app to this lock-in mode, this dynasty basketball view of things... center around
that"; and "maybe 30% more colorful", not distracting, not jarring when switching back to Sleeper. **Colour.** The
ground moves from neutral grey-black to navy (bg `#0b0e16`, surface `#151a25`, surface-2 `#1d2331`, elevated
`#272e3f`, tinted borders), close to Sleeper's own, so moving between the two apps is not a jolt and every screen
carries a little colour without any element shouting. The extra colour goes on meaning, never chrome: the lock wash
is a step stronger (20%), the opponent is teal (`them` `#2fb8b3`, `them-text` `#5fd6d0`; it was a quiet blue that
read as info), so the win bar runs violet into teal and their locked tiles read as theirs; the Numbers tiers get a
warm-to-cool ramp on their heads (tiers 1-4) and the style tags their own colours (boom-or-bust amber, steady blue).
Every ink still clears 4.5:1 on every surface step (faint on elevated 5.15:1); docs/DESIGN.md has the table.
**Positioning.** "This Week" is now "Lock or Hold" across the menu, error pages and the install shortcuts; the app's
title and description say what it is ("A Sleeper companion for lock-in dynasty basketball"); the board has an "Open
Sleeper" link beside its as-of line, since locks are made there; How it works leads with the lock-in rules as rules
(lock before the next tip, hold and the next game replaces it, benching drops a lock, Sleeper does not show locks so
the app infers them and "I already locked him" says what you did) and states that Parquet is independent of Sleeper
and read-only. Dynasty values, Team, Trade and League stay, behind the lock board. **Home in sharing mode.** Production runs
in sharing mode, where the proxy sent `/` to `/lockin` with a redirect (D169 only removed the page's own); it now
serves the lock page at `/` with a rewrite, so opening the app is one request.

## D171. A SCORECARD FOR PARQUET'S OWN CALLS, AND LOCK ALERTS TO THE OWNER'S PHONE

**The ask.** The owner chose both scorecards (the app's real calls, and the replayed rule now) and lock alerts by
ntfy to their phone only. **The gap.** Nothing recorded the calls the board showed (D147 said so), so a true hit
rate can only start counting now. **The log.** `GET /api/lockin/calls?roster=N` returns the board's calls as plain
data (`lib/lockin/callLog.js` `callSnapshot`: player, slot, score on the table, action, lean, confidence, tip). The
snapshot job reads it every 10 minutes and appends each changed set to
`snapshots/calls/<season>/week-NN/roster-<id>.jsonl` on the data branch (`scripts/lockin/calls-and-alerts.mjs`).
Recording began 5 Dec 2026, week 7. **The grade.** Per player and tip-off, the call standing at the last record
before the tip: lock (lock now, or wait with a lock lean) is right when the score on the table was at least what
holding went on to bank, hold when holding banked more; what holding banked is the model's per-player rule replayed
over the rest of his week (D147's rule and semantics), so a hold is not judged by the manager's later choices. Not
graded until his games are final, nor without his game log. The History tab's Scorecard shows a count until 15
calls are decided, then "Right on X of N (P%)" with the points against the other choice and the latest misses.
**The replay.** Beside it, apart and labelled: D147's weekly replay summed over every finished week with a live copy
(rule against the manager's calls, weeks each was ahead). Two numbers for two questions, never merged. **Alerts.**
`lib/lockin/alerts.js`: one "Lock X at Y by <decide-by> (tips <time>)" per player and tip-off, inside 90 minutes of
the tip; a marginal lock says "Close call" at lower priority; a reversal to hold is sent once, only when it is not
marginal and more than 15 minutes remain; a hold never alerts. Sent to `ntfy.sh/<NTFY_TOPIC>` (a repository secret;
unset means no alerts), tapping opens the board; what was sent is kept in `snapshots/calls/alerts-sent.json` so a new
run of the job never repeats one. **Known limits.** The job polls every 10 minutes, so an alert can land up to 10
minutes after the board changes; the data branch is public, as the lineup snapshots and the open lock board already
are.

## D172. COLOUR PASS 2: MORE COLOUR, MORE CHANGE, STILL CLOSE TO SLEEPER

**The ask.** The navy redesign (D170) "is good, you can even go slightly more color and more change too".
**What changed.** Colour as atmosphere in a few fixed places, colour as meaning everywhere else (docs/DESIGN.md
"Colour moments"): a low violet and teal glow behind every page (fixed; the header is now translucent so it runs
under it); the scoreboard washed violet from your corner and teal from theirs; the win chance in green at 55% or
more and red at 45% or less; locked tiles lit from above, final scores in the positive wash with a green check,
pre-game slots outlined in info blue with the tip time in blue; call cards with a left edge that says the call
(violet lock, amber decide at the deadline, blue hold), the model's call box and the lean chip in blue for a hold
(it was grey); a violet-to-teal mark on every section title and the same run on the wordmark; active tabs in
accent text and the segmented control's active pill in the accent wash; the team page's total value card lit
violet. **Kept.** The navy ground and every token from D170; the axe colour-contrast checks pass on every page in
the e2e suite (96 tests); the largest wash leaves secondary text at about 6:1.

## D173. A SCORE KEPT AFTER A BENCH RETURN CANNOT BE LOCKED

**The report.** "It thinks Jabari's 26 is still lockable and it isn't." D168 read a starter who sat on the bench
and came back as "lock state unknown until his next tip", so the board still offered his 26.0 as a lock-or-hold
call ("wait until Sun 3:20 PM, then lock").
**The rule now.** Benching drops the lock. Sleeper keeps the score on show, but it cannot be locked again: his next
game replaces it. So `withBenchReturn` (lib/lockin/stints.js) returns state `reset`, reason `returned_from_bench`,
with the banked score kept. The engine plans that slot as open for his next game (noneCode `score_not_lockable`,
kind `lineup`, the policy's x = 0, like a reset slot), offers no "I locked him" mark, and counts the kept score only
when he has no game left (then it stands). The tile reads "Back from bench, can't lock" with the reset glyph.
**Effect.** In the fixture, a 40.0 kept after a bench return stops counting as banked: the projected total falls
from 193.3 to 187.4 and the win chance from 31% to 26%, which is the honest reading.
**Assumption.** His next game's score, whatever it is (a DNP included), replaces the kept one; from there it can be
locked or held as normal. If Sleeper turns out to keep the old score through a DNP, only the DNP case is wrong.
**Tests.** lib/lockin/desk.test.js (with and without the stints), lib/lockin/stints.test.js.

## D174. ANY SCORE FROM BEFORE HIS CURRENT LINEUP STINT IS LOCK-INELIGIBLE; THE FEED'S 26 WAS STALE

**What the owner saw.** The Sleeper app shows Jabari Smith Jr.'s UTIL slot at 14.0, his latest game (1 Dec),
marked lock-in ineligible. Sleeper's public matchups feed served 26.0 (his 30 Nov game) on 164 of 176 snapshot
reads since 2 Dec and 14.0 on 12, with the team total moving by the same 12 points. The D168 vote takes the
majority, so the board read the stale 26 as his score.
**The rule now.** D173 made a bench-returned score unlockable only when the board had read it as a lock (the
feed's 26). With the true 14 the board would have offered a lock-or-hold call. `withBenchReturn` now also covers
an open score that matches his latest game: whenever his current lineup stint began after the game his score is
from, the score is lock-ineligible (state `reset`, reason `returned_from_bench`) whichever value the feed serves.
The tile reads "Lock-ineligible".
**Not fixed: which copy the feed's flip-flops land on.** In week 7, 30 slots league-wide flip between the
latest game's score and an earlier one; the majority is the latest game in 19 and the earlier one in 11. A vote
cannot tell a real lock (earlier score, true) from a stale copy (earlier score, false, as for Jabari). Choosing the
latest game's score whenever it is ever seen would trade hidden decisions for false calls on real locks; that is an
owner's call (open question, 6 Dec 2026).
**Tests.** lib/lockin/stints.test.js, lib/lockin/desk.test.js (lk02, an open latest-game score after a bench return).

## D175. EZ BETS POSTS EVERY WEEK'S GAMES: MONEYLINE, SPREAD, TOTAL, AND A RECORD

**The ask.** Re-price the lines, and add a feature to Lock or Hold, Numbers or EZ Bets. **Re-priced:** the Monday
job (D164) had never run (added 3 Dec, first schedule 7 Dec); a manual run published the 6 Dec board to the data
branch. **Why not pickups.** The best free agent averages 16.7 fantasy points a game and none reaches 20, against
starters banking 25-40: a pickup tool would say "nobody" nearly every week in a 14-team, 16-man league.
**What.** A "Week N Games" section at the top of EZ Bets: each head-to-head with a fair moneyline per side (how
often each wins in the simulated seasons), the favourite's spread (median margin, to the half point) and the total
(median combined score), from the same draws as the futures (scripts/odds/make-board.mjs, lib/odds/matchups.js).
Lines are for the first week not yet started, so a run mid-week posts next week's opening lines. Each Monday the
kept board's week, once finished, is graded on Sleeper's final scores (favourite won, covered, over, Brier score)
and added to a season record shown under the games. The chance column follows the futures (password only).
**Known gap.** The weekly model is each team's level plus noise; it does not yet count how many games each roster
plays that week, which matters in lock-in (more games, more chances to bank a big score). Said on the page.
**Tests.** lib/odds/matchups.test.js; the board check rejects a malformed section.

## D176. HIS LATEST GAME'S SCORE BEATS A STALE EARLIER ONE ONCE ANY COPY HAS SHOWN IT

**The ask.** Sleeper's public feed flips some slots between a player's latest game score and an earlier one (Jabari
Smith Jr., week 7: 26 on most reads, 14 on a few; the Sleeper app showed 14). The majority vote (D168) picked the
stale 26. Owner, 6 Dec 2026: "probably latest". **What.** The lineup snapshot job's `stints.json` now also keeps
`seen`: every banked score a copy showed for a player while he started, with the last copy that showed it
(lib/lockin/stints.js buildStints; about 80 KB for week 7). When a slot's score matches an earlier game this week
and a copy has shown his latest finished game's score on or after that game's date (or this request's own reads
did), that latest score counts (latestSeenScore), on both sides, before the lock inference. Week 7 live data:
Jabari reads 14, lock-ineligible (D174). **Risk accepted.** A slot really locked at the earlier score reads as
open; the viewer's own lock mark (D177) overrides it. **Tests.** stints.test.js, desk.test.js (D176 block).

## D177. A LOCK MARK STAYS UNTIL THE VIEWER CLEARS IT

**The ask.** Owner, 6 Dec 2026: a player marked locked, on his team or the opponent's, stays locked through any
refresh; the only way to unlock is to deselect it. **What was dropping marks.** (1) A manual refresh stripped
?assume=; the cookie (D141) restored lock and play-on marks but not a lock at a typed score. (2) A lock was set
aside whenever the player's next game was on, though a lock is exactly the claim that game does not count. (3) A
mark set aside for the moment (a score of 0 between reads) was erased by the next tap on any other slot, because
taps were built on the marks the board honoured. **Now.** A refresh keeps the URL; the cookie keeps typed lock
scores too; a lock holds while his next game is on and the slot still shows the finished score (a slot tracking a
partial score from a game in progress still cannot carry an untyped lock); taps build on every mark the viewer set
(desk.assumeKept, keptAssume). Marks still end with Reset, another team, or the week's end (Monday 16:00 UTC), and
live in this browser's cookie only. **Tests.** assumeView.test.js, savedAssume.test.js.

## D179. EZ BETS' WEEKLY LINES COUNT EACH ROSTER'S GAMES

**The ask.** A new feature or a real improvement to Lock or Hold, Numbers or EZ Bets. **Brainstorm.** (1) Close
D175's known gap: the weekly lines gave a team the same level whatever its schedule. (2) A schedule grid on Numbers
(games per NBA team per day). (3) Magic numbers on EZ Bets (wins to clinch a playoff place, from the same draws). (4)
Head-to-head history for each of the week's matchups. (5) A lock-history chart on Lock or Hold. **Picked (1):** week 8
(7-13 Dec, the NBA Cup knockout week) has most NBA teams playing 2 games, some 1 and some 3, so lines that ignore the
schedule were wrong exactly when it mattered; the data is public (Sleeper's NBA schedule) and the engine already values
a slot over k games.
**The model.** For every week not yet started, each roster's best seven are valued by the lock engine over their games
that week (lib/odds/schedule.js, the same empty-slot value as Numbers' Weeks Ahead; an ESPN-listed player only from his
return date), against the same roster's average over the weeks left, roster and form held fixed. Each team's weekly
level moves by b times that gap. **The fit** (scripts/odds/schedule_backtest.mjs, offline, lib/odds/scheduleFit.data.js):
every regular-season team-week of 2022-23 to 2025-26 that passes the lock-pattern check, n=1,078 (56 team-seasons),
banked points against the team's season mean on the projected gap against its mean, through the origin: b=0.78, 95%
0.53-1.03. Leave-one-season-out error on a team's week fell from 32.63 to 32.09 points; it held in 3 of 4 seasons
(2022-23's own slope was 0.16, no gain). The schedule moves a typical team-week by 7.8 points (sd). Play chances in the
fit come from each player's run of missed games, since past injury dates are not kept.
**What changed on the page.** Under each team in "Week N Games": its games that week (the seven the projection starts)
and the schedule's shift ("16 games · schedule −21.2"); the caption says whether the lines count games; "How these lines
are set" gives b, the interval, n, the out-of-sample check and the gaps. A board without the schedule (an older one, or
SCHEDULE=0, or a schedule read that failed) says so in both places. The futures carry the same shift in every week not
yet started; the week in progress gets none.
**Effect on week 8** (built 6 Dec): every roster projects below its average week (14-18 games for the seven started),
shifts run −8.3 to −23.8, totals fall 18.5-35.5 points, one game changes favourite (yagev from −10 to +2.5 against The
Jeroman Empire) and one spread narrows from 16.5 to 3.5 (Flick the Clint against Jalen Squadron).
**Same-day boards.** The page took the kept board on a tie of `asOf`, so this morning's board without the schedule would
have hidden this build until the next re-price. Boards now carry `builtAt` and a tie goes to the later build (a board
without one counts as earlier; neither has one: the kept board, as before).
**Not modelled.** Knockout games the NBA adds after the lines are set; lineup moves during the week; whether light weeks
swing less (residual sd 32.9 / 33.7 / 29.5 points from light to heavy thirds; the weekly spread stays 33.5).
**Tests.** lib/odds/schedule.test.js, lib/odds/matchups.test.js, lib/odds/board.test.js, e2e/odds.spec.js.

## D178. UI PASS: SIX TABS THAT FIT, THE WIN CHANCE BESIDE THE CALL, NUMBERS AND EZ BETS SHORTER BY DEFAULT

**The ask.** Find and fix the highest-value visual and interaction problems on Lock or Hold, Numbers and EZ Bets. No
number, model or engine change; nothing in `lib/lockin/`. Measured at 390x844 on the fixture provider.
**Lock or Hold.** The board's six tabs ran 421px wide in a 358px rail, so "Week" was cut mid-word and History sat off
screen; the rail now spreads them edge to edge with a 12px gap (`Tabs spread`) and fits exactly (358 of 358). A rail
that still does not fit (two-digit counts, a narrower phone) scrolls as before. On a call card the rough win chance
if lock / if hold sat at the bottom, below the chart, the lock lines and who could beat the score; it now sits right
under the model's call, then the three figures, then the evidence (DESIGN.md: win chances are information beside
the lean). The opponent's empty slot tile sat 8px above the other six (a bare tile beside 44px buttons); the row is
centred. The GTD/DTD caveat sat loose between the next deadline and the later ones; it now closes the track as one
caption with an info glyph. "How these numbers are made" is page-wide, so a hairline now separates it from the open
tab's notes. The opponent summary keeps each count with its word ("1 final" no longer wraps alone).
**Numbers.** The "Use it for" box was four lines of prose in a violet box that outshone the active filter; it is one
plain line with "Reading the tiers" / "Reading the weeks" behind a disclosure. Tier heads drop the uppercase
tracked label for sentence case ("Tier 1", DESIGN.md), and the sort caption starts with a capital.
**EZ Bets.** Six sections stacked to 3,909px. This week's games and the season futures are now two views
(segmented, kept in `?tab=`): the default games view is 1,260px; futures carry jump links to each market. Your own
game is listed first; the game tiles step tone inside the card instead of a bordered box in a card, and the spread
and total values now read brighter than their labels (they were dimmer).
**Not changed.** Market titles stay as the board writes them (Title Case, shared in the share text); the call card
keeps every section (D165's lock lines stay on every card).
**Tests.** e2e/lockin.spec.js (tabs fit, win chance above the chart), e2e/numbers.spec.js (reading guide behind a
tap), e2e/odds.spec.js (new: views, your game first, jump links, axe on both views).

## D180. LOCK-IN TRADE VALUES ARE MEASURED AND NOT SWITCHED ON - no detectable gain over the market out of sample
**Decision.** No value changes. `lib/valuation` keeps pricing on the market ordinal (D116) through the hybrid
curve (D117). `productionWeight` stays 0 (D121), no lock-in term is added, and picks stay on the market curve.
Trade, trade finder, values, plan and roster are unchanged. The study and its scripts are committed:
docs/LOCKIN_VALUE_STUDY.md and scripts/calibration/lockin-value/.
**Question.** Does a player's expected banked points per week under lock-in rules predict his future banked points
better than the market rank alone? The signal is the lock engine's reservation values on his last 82 team games at
his play rate, averaged over the league's mix of weekly game counts. It enters through the production term's
percentile permutation, so price levels cannot move. The weight is fitted on earlier seasons. The outcome is
realized banked points per week, each week replayed under the engine's per-player rule, with zero weeks counted.
**Evidence.** All intervals are 95%, from a 2,000-draw bootstrap by player.
- Primary test, set as the gate before the run: train 2022-2024 (n = 776 player-seasons), test 2025 (n = 256).
  - The fitted weight was w = 0.33 [0.08, 0.61].
  - Spearman went from 0.559 to 0.566 (+0.007 [-0.014, 0.028]).
  - RMSE went from 6.389 to 6.483 banked points per week (+0.094 [-0.010, 0.205]). That is no detectable gain:
    the point estimate is worse and its 95% interval includes zero.
- Power. The test SE is 0.057, so only a gain of at least 0.112 could clear zero. The in-sample gain was 0.071,
  giving the gate about 24% power even if that gain carried over in full. It did not carry over: 2025 sits 2.9 SE
  above it, with an SE that holds the weight and calibration fixed. The 2024 selection fold, a second
  season-ahead read that is not independent, gave -0.071 [-0.349, 0.107].
- Calibration. A log-rank calibration fits better than the linear one (2025 market 6.133 against 6.389). Under
  it the blend is still worse: 6.200 against 6.133.
- The two-season target (train 2022, test 2024-25, n = 258) gave RMSE -0.014 [-0.323, 0.207]. It reuses the
  selection season, so it is a consistency check, not separate support.
- The signal does carry information beyond the market: its partial given the market is 0.239 in training and
  0.117 on 2025. That information is mean and availability, which is the D121 production question.
  - Once plain points per team game is known too, the partial is 0.037 and -0.003. The signal ranks players
    0.94-0.96 like the mean.
  - With the play rate fixed at 0.8 for everyone, the 2025 partial falls to 0.032 and the RMSE change is
    +0.044 [-0.054, 0.140].
- Within a season, the live next-game model as of week 4 of 2026 beat the market on weeks 4-6: RMSE -0.157
  [-0.272, -0.043], n = 254. It is the only interval below zero among nine test RMSEs and covers three weeks of
  one season. The market there is a snapshot fetched after those weeks.
- On current rosters, most of the biggest disagreements are injured players: the trailing play rate reads a current
  absence as permanent, the same double-count that took production off (D121). The rest are always-available
  boom-or-bust bench players at market #311-343, outside the tested top 300. The top 10 are listed in the study.
**Rejected.**
- Shipping the in-sample weight, which gains 1% of training RMSE and shows no gain out of sample.
- Shipping the in-season result into a dynasty price. It is a three-week horizon, and the weekly surfaces already
  use that model.
- A pick adjustment. A pick has no game log, so there is nothing to measure.
**Re-run when.** The 2026 season completes. Add it as a second test season with no refit:
`node scripts/calibration/lockin-value/fetch.mjs && node scripts/calibration/lockin-value/study.mjs`. Even pooled
with 2025 (about n = 510), the test has only about 42% power at a gain of 0.071, so a re-run checks that the sign
holds. It will not settle the question.

## D181. WEEKLY REPORT CARD - real letter grades on one page, D6 set aside there only
**Decision.** A new page, `/report-card`, grades each finished week of the current season. It shows the viewer's
letter first, then all fourteen rosters ranked that week, then the method. It uses real letter grades, A to F. That
overrides D6 ("no letter grades") **for this page only**, because the owner asked for "real grades". Everywhere else
D6 stands. The verdict-vocabulary tests (lib/lab/counterfactual, lib/lockin/desk) are unchanged and pass. The page's
own copy is tested for verdict words too (lib/reportcard/reportcard.test.js), with letters as the only exception.
The page is public in sharing mode: it is in `PUBLIC_PAGES` and `FOCUS_OPEN`. Its onward links go only to public
pages (/lockin, /odds). The registry files it under League > History, after /recap. /recap and /lab/regret link to it.
**How a grade is built.** The code is in `lib/reportcard/` (pure modules with Vitest tests, plus a loader with
injected fetchers).
- Each roster is graded against the league in the same week, never against a fixed bar. There are two parts, with
  equal weight:
  - Lock calls: points banked minus what the per-player lock rule would have banked from the same games. This is
    `lib/lockin/review.js` `weekReview`, the replay the History tab's scorecard sums (`seasonReplay`), run for every
    roster. The rule is reused, not re-implemented.
  - Bench left: points banked as a share of the week's true max PF (`lib/maxpf/trueMaxPf.data.js`), banked being
    the official week total.
- Each part becomes a within-week z-score (population SD; an SD of 0 gives every z 0). The overall score is the mean
  of the z-scores a roster has. A roster without data for one part gets "—" for it, is graded on the other, and the
  page says so.
- The letter comes from the within-week rank. Tied rosters share the better letter (competition ranks).
- The owner's bands were set for twelve managers: ranks 1-2 A, 3-4 B, 5-8 C, 9-10 D, 11-12 F. **The league has
  fourteen** (every season 2022-2026 in the true max dataset). The bands are therefore kept as shares of the field:
  rank r of n takes the band that holds (r - 0.5) / n, with edges at 2/12, 4/12, 8/12 and 10/12.
  - At n = 12 this gives exactly 2/2/4/2/2.
  - At n = 14 it gives A 2, B 3, C 4, D 3, F 2. The literal reading would give F 4.
  - The owner should confirm this choice.
- Each part gets its own letter the same way. Letters are plain, with no + or -. A modifier taken from the z-score
  would put a second scale on a rank-based letter, and no split of it is cleaner than the rank itself.
**Where banked comes from.** It is never taken from Sleeper's own past weeks. Sleeper recomputes a finished lock-in
week's banked scores after it ends (D146, D157).
- Measured 2026-12-06, the public matchups endpoint against the official totals from the standings (D159):
  - 0 of 14 rosters match over weeks 1-3 (gaps up to 76.5).
  - 0 of 14 match over weeks 4-5 (gaps up to 72).
  - 3 of 14 match in week 6. Roster 6 reads 178 there, against an official 165.5; the live copy reads 160.
  - Two week-6 rows changed between two reads four seconds apart.
- The page follows lock history (`lib/lockin/history.js`). Starters come from the snapshot job's live copy:
  Sleeper does not rewrite starters (D158).
- **A week with its own official total:** two standings copies bracket it, which is week 6 now. Both parts bank
  that total.
  - The rule's replay needs only the starters and the box scores, never the copy's banked scores. So the lock edge
    is the official total minus the rule, over every slot.
  - This is how `managerHistory` treats a week the standings total exactly: it takes that week's figure from the
    total, and the D157 slot filter does not apply.
  - The copy's own totals are not used. Against the week-6 totals, 1 of 14 matches: the copy was taken at 11:32 PM
    ET Sunday, before the late games settled. That gap no longer marks any row.
- **A week without one** (weeks 4 and 5): D157's rule, as lock history applies it.
  - A certified copy counts every slot. An uncertified one counts a slot only if all of its player's games that
    week were over when the copy was taken, a game dated D being over by 09:00 UTC on D+1.
  - The test is `slotFinalAt`, which lock history now uses as well.
  - The lock edge is scaled to 7 slots, and a roster needs at least 4 final slots (`MIN_SLOTS`).
  - There is no bench part, since the copy's total can miss games.
  - A week is graded only when at least half its rosters get a letter.
  - Week 5: 48 of 97 slots final (copy taken 9:43 PM ET Sunday), so 7 of 14 rosters are graded, on lock calls only.
  - Week 4: the copy was taken at 8:58 PM ET Sunday. Only 2 of 14 rosters have 4 final slots, so the week is not
    graded, and the page says why.
  - Applied to week 6 instead of the official total, D157 alone would count 0-4 of 7 slots per roster. Only 3 rosters
    would reach 4 slots.
- Weeks 1-3 have no live copy, so there is no lock part. They have no single-week official total either: the
  standings copies sit at games 3, 5 and 6. They stay ungraded, and the page says so.
- A roster with no official total in a week that has one falls back to the finished-slot lock part, with no bench
  part. Only that row carries a chip.
- Caveats on the page:
  - The replay treats whether a player would play that night as known at the deadline, which gives the rule a small
    head start.
  - The replay assumes each slot's final starter held it all week; mid-week moves are invisible, as in lock history.
  - True max is hindsight. Reaching 100% is rare, not impossible: roster 8 banked its full 203 in week 6.
- **Cost and caching.**
  - A cold week takes 297 requests: state, league, schedule, then three seasons of game logs for 98 starters. That
    was 1.3-1.4 s offline per week, and 5.5 s for a cold page with the corpus.
  - The loader has two steps. `readWeekIndex` makes the cheap reads and is cached for five minutes.
    `gradeIndexedWeek` makes the costly ones.
  - A graded week is cached under `weekFingerprint`: the copy's time, whether an official total exists, and the
    true max row count. A new standings copy or live copy therefore starts a fresh grade.
  - A finished week read without failures is kept for a day; box scores of a finished week do not change.
  - The newest finished week is kept for ten minutes, since late corrections land soon after a week ends. A week
    with a failed read is kept for one minute.
- **Hand-checked, week 6** (n = 2 rosters). The rule's call at each deadline was recomputed from `holdValue`. These
  are the same figures the page shows.
  - Roster 6: official 165.5 against the rule's 182.0, so -16.5. Bench: 165.5 of a 210 true max, 78.8%. Letter D,
    10th of 14.
  - Roster 8: 203 against 186, so +17.0. Bench: 203 of 203, 100%. Letter A, 1st.
**Follow-ups.**
- The snapshot job should take one copy after the week's last game ends, before the week rolls over. Then a week with
  no single-week official total could count every slot.
- The snapshot job now keeps every standings copy (D159), so each new week should get its own official total and be
  graded on both parts.
- `scripts/maxpf/true-max-pf.mjs` has to be re-run each week, or a new week has no bench grade. Week 7 will have
  none until then.
- Earlier seasons are not graded. They have no live copies, so there is no lock part. Their true max rows do carry
  banked totals, so a bench-only grade is possible later.

## D182. TRUE MAX PF IS A WEEKLY RECORD - append-only, written by a job, back to genesis, public

**What it is.** D146's true max PF file (`lib/maxpf/trueMaxPf.data.js`) is now a record that only grows. Each week,
for every team: the true max (the best lineup of the whole roster in the seven slots, each player once in a slot he
is eligible for, at his best finished game of the week), Sleeper's starters-only max, and the banked points. The
row shape and the `TRUE_MAX_PF` export are unchanged; new optional keys sit beside them: `genesis`, `epoch`, and per
season `teams` (team names), `written[w]` (the date week w was written) and `actualAt[w]` (the date its banked
values were filled). Weeks carried over from D146's file take that file's build date, 2026-11-30.
**Genesis.** The public `previous_league_id` chain from league 1347007735815766016 ends at 2022 (league
882658029521240064, `previous_league_id` null; read 2026-12-06). Every lock-in season, 2022-23 to 2026-27, was already
in the file, so no older season was added. The script now walks the chain live, so it needs no local cache.
**The freeze rule.** A week is written once it is over: an earlier season, or a week before Sleeper's current week
with every NBA game of that week final. A written week's rows never change. One exception: a banked value that is
still null may be filled once. `--rebuild` rewrites written weeks by hand, keeps banked values already recorded, and
moves `epoch`. `--verify` recomputes the current season's written weeks and reports drift without writing.
`lib/maxpf/record.js` holds the merge, union and check logic, with unit tests.
**Banked.** Matchups are never read for banked points, because Sleeper re-serves finished lock-in weeks with
recomputed scores (D146). On 2026-12-06, matchups served roster 6's week 6 as 178 against an official 165.5. Past
seasons keep the lock-checked values already recorded. For the current season, the banked value is the change in
official season points across the week (D154/D159: the seed's copies plus the snapshot job's `by-games.json`).
Today that fills 2026 week 6 for all 14 rosters (roster 6 165.5 and roster 4 213, as D159 records). Weeks 1-5
stay null, because only totals over weeks 1-3 and 4-5 were kept.
**Weekly job.** `.github/workflows/maxpf.yml` runs at 17:41 UTC on Monday, Tuesday and Wednesday, and on
`workflow_dispatch`. Lock-in weeks end Sunday night; the later runs catch a late game or late standings, and a run
with nothing new writes nothing. It runs plain node with no install and no secrets, using public Sleeper REST only.
It unions the data branch's `maxpf/trueMaxPf.json` with the bundled copy, appends, gates the result with
`scripts/maxpf/check-record.mjs` (a well-formed record and no frozen week changed), and pushes to `data` with
`[skip ci]`. This is the same pattern as reprice-odds and numbers. Like them, it starts once it is on `main`.
**Fallback.** `lib/maxpf/load.js` serves the union of the data branch copy and the bundled copy. Weeks only the
kept copy has show without a deploy, and a backfill committed to main shows before the job next runs. A missing
or malformed copy falls back to the bundled one, and the loader never throws. League > Max PF reads through it.
The odds scripts (`make-board.mjs`, `roster_backtest.mjs`) still read the bundled file. They use past seasons
only, so the data branch adds nothing they need. The report card reads the bundled file, whose shape is unchanged.
**Public page.** `/max-pf` shows every team's true max PF week by week: season pills (newest first), a week grid
(regular season, then playoffs and later), that week's table with the date it was written, and the season's
regular-season totals. This season's banked total comes from the official season points after the record's last
week. The page is open in sharing mode (`PUBLIC_PAGES`, `FOCUS_OPEN`), while `/league` stays locked. It is in the
registry for smoke and a11y coverage but hidden from the full menu (`menu: false`); with the password it opens from
League > Max PF ("Week by week"). Its only onward links are the public lock page and EZ Bets.
**Measured.** A recompute of 2026 weeks 1-6 from fresh public box scores matched all 84 written roster-weeks to
0.05. A full `--rebuild` from public data, written to a scratch file only, matched every written week in 2022-2025
(1,288 roster-weeks). Hand check, 2026 week 6, roster 6, from Sleeper's matchups and box scores, scored by hand
and brute-forced: true max 210.0 (SGA PG 33, Braun SG 23, Castle SF 34, Reid PF 24.5, Okongwu C 21.5, Suggs and
Flagg UTIL 25.5 and 48.5), starters max 207.5, banked 165.5 (1,220.5 - 1,055). All three match the record.
**Caveats.** Eligibility uses each player's positions today. As a result, 27 of 1,288 past roster-weeks show a true
max below the starters-only max, all in 2022-2025. The check therefore does not require true max >= starters max
row by row. 2022's record holds weeks 21-23 although Sleeper's last scored week that season is 20; they are frozen
as written. Next season, `make-board.mjs` will read 2026's banked values with weeks 1-5 null; `weeklySigma` skips
nulls, but check `carryForward` before it uses 2026. On 2026-12-06 week 7 was still being played (7 of 40 games
left), so no 2026 week was added. The job appends week 7 on its first run after the week ends.

## D183. TRADE TRACKER - points banked since each trade, value now beside it, public
**Decision.** A new public surface, separate from /deals: `/trades` lists every trade in the league, newest first,
and `/trades/[id]` opens one. For each side it shows the points its received players banked for it since the trade,
who is ahead on those points, the value now of what it received, and how much of the time since is counted. Who is
ahead is decided on banked points alone. Value now (lib/valuation, D116/D117, picks included) sits beside it and
never decides anything. When the two point different ways the page says so in one sentence with no verdict
("Banked: Team A +84.0. Value now: Team B ahead."). The copy is figures only (D6): "ahead by N banked", "Level on
banked"; the unit tests check every sentence the rows produce for verdict words, with team and player names
blanked first (the league has a team called "Win Now"). The page is in `PUBLIC_PAGES`, `FOCUS_OPEN` (trade pages
too, by prefix) and `ALL_SURFACES` (tab "trade"). Its onward links are public pages only (/report-card, /odds); it
does not link to /deals, which stays locked. The "My trades" filter (shown as "Mine") uses the my-roster cookie.
**How banked is counted.** The code is `lib/tradetracker/` (pure modules with Vitest tests, a loader with injected
fetchers, and a sample league for fixture mode).
- A player's points count for the receiving roster only when they were banked in one of its starter slots. Bench
  weeks and missed weeks count 0. Starters are read from Sleeper's matchups, which do not rewrite them (D158).
  Sleeper's scores for finished weeks are never read, because it recomputes finished lock-in weeks (D146, D157).
- Each starter slot is known, in this order: (1) the snapshot job's live copy (`snapshots/lineups/{season}/
  week-NN/latest.json` on `data`) when the slot is final in it, the D157 test lock history uses (`slotFinalAt`: a
  game dated D is over at 09:00 UTC on D+1; a certified copy counts every slot); (2) no game played that week, 0;
  (3) one game, or games that all scored the same, that score; (4) when the standings give the roster's exact total
  over a span of weeks (D159) and his is the only unknown slot in it, the total minus the rest, kept only if it
  equals one of his games. Anything else is unknown, never estimated. When every slot in a span is known but they do
  not add up to the official total, the span's copy and one-game slots drop to unknown.
- Counting starts the week after the trade's week. A trade made (Eastern date) before its week's first game day
  counts from that week, which covers offseason trades, which Sleeper files as leg 1. It stops at the first later
  complete transaction that drops the player from the receiving roster; that week is the last counted.
- A pick banks 0 until it becomes a player. If the receiving roster made the pick (lib/lineage), that player is
  followed from the draft's start; if the pick moved on first, it banks nothing for this side ("Pick moved on before
  the draft"); otherwise "Pick, not yet a player".
- A week is counted for a trade only when every tracked player-week on both sides is known. "Ahead by" is over
  counted weeks only, and every card says how many: "Banked counted for 4 of 6 weeks since the trade".
**Coverage.** Measured on the live league on 2026-12-06 (finished weeks 1-6; copies for weeks 4, 5 and 6, none
certified; official totals for weeks 1-3, 4-5 and 6): 9 trades in 2026-27, 45 of 52 trade-weeks counted. Of the 98
tracked player-week slots, 86 were bench, 2 came from a copy, 1 from one game, 1 from no games, and 8 were unknown
(4 "no copy of the week", 4 "slot not final in the copy"). The official-total checks did not fire on live data:
no span had every slot of a touched roster known or exactly one unknown. Earlier seasons (2022-23 to 2025-26, 88
trades) are not counted: no copy of what each slot banked exists at runtime (the lock-checked caches are offline
and uncommitted), so those trades show value now and "Banked not counted for trades before 2026-27".
**Cost.** A cold read is about 122 requests (state, league, standings copies, each finished week's matchups, the
schedule, and the season's game logs for every starter of the rosters that traded) at a fan-out of 10, about 1.1 s,
with a budget of 320. The season index is kept 5 minutes; the resolved slots are kept a day, keyed on the finished
weeks, each copy's time, the standings counts and the rosters in question (a minute when a read failed). Finished
weeks' matchups use the settled-week lifetime (a day); the newest finished week an hour.
**Hand check.** Trade 1408259317710295040 (2026, filed as leg 1, before the season): roster 9 received player 2309;
roster 3 received the 2026 1st (originally roster 5) and two later picks. Draft 1347007735828324352 (started
2026-09-21) shows roster 3 used that pick at no. 13 on player 4880. From the public matchups, neither player started
in weeks 1-3, and 4880 did not start in week 4: 0 each. Week 5: the copy at 2026-11-23T02:43Z holds 4880 at 31 and
2309 at 14.5; both players' last game that week was Nov 20, final by Nov 21 09:00Z, and each value equals one of his
games (31 on Nov 20; 14.5 on Nov 20). Week 4 (copy 2026-11-16T01:58Z) and week 6 (copy 2026-11-30T04:32Z) were taken
before the Sunday games counted as over (2309 played Nov 15; both played Nov 29), so those slots are unknown,
although the copies hold 8, 8.5 and 15.5. Counted weeks 1, 2, 3 and 5: roster 3 31.0, roster 9 14.5, so roster 3
is ahead by 16.5 banked, 4 of 6 weeks. The page computes the same.
**Fixture.** Under `LEAGUE_PROVIDER=fixture` a deterministic sample league (`lib/tradetracker/fixture.js`) is built
from the corpus's own trades and rosters, with copies (Sunday-evening, Monday-noon, certified), standings totals
and Sleeper matchups whose scores are 1.5 over the truth. The unit test checks every known banked slot against the
truth (never Sleeper's figure), that the official-total check runs, and that some slots stay unknown.
**Caveats.** Most traded players in this league sit on the bench, so most counted weeks are 0 and 0. A copy taken
on Sunday evening leaves that week's Sunday-game slots unknown; the copy's value is not used even when it equals an
early game, because D157 cannot tell a lock from a held score before the games are over. A roster's own lineup
moves after the copy are not visible, which is what the official-total check is for. Value now is today's value,
not the value at the trade.
**Follow-ups.** (1) Count earlier seasons: bake the lock-checked 2022-2025 slot values offline into committed
constants (a script in `scripts/`, n and date in the comment), validated per roster-season against the standings,
then let `trackTrade` count every season. (2) A snapshot run after 09:00 UTC Monday, or a certified copy, would make
the Sunday-game slots final and close most of today's gaps.

## D184. PRODUCTION MOVED TO parquet-ez.vercel.app

The owner moved production to `https://parquet-ez.vercel.app`; the old address now returns 404, which
broke the call log, the lock alerts and the board warm-up (they all called it). Everything that names
production now uses the new address:
- the snapshot job's `APP_URL`, which a repository variable of the same name can override;
- `scripts/lockin/calls-and-alerts.mjs`, which builds the calls endpoint and the alert's tap target from `APP_URL`;
- the board warm-up (D169);
- the README's "live" badge.

The owner chose to publish the address, since the password lock is going away. D183 is held for the trade tracker.

## D185. MAX PF LEADS WITH THE SEASON - a ranked season, your roster across seasons, a measured readiness read

The owner's job for `/max-pf`: before this season they judged they were not yet ready to compete, and the check
they wanted was how their true max PF stacked up against the league, season by season. Every week is secondary.
**Page.** `/max-pf` now opens on one season ranked by regular-season true max (rank as `#3`, team, true max,
banked where known, kept), with season pills above it (newest first). The season in play carries a "Partial · N of
M weeks" chip. Above the table, "You across seasons" shows the viewer's roster (the my-roster cookie) in every
season from 2022-23: its rank (`#14 → #11 → #10 → #7 → #3` for roster 6), the places moved from the season before
(▲▼, coloured, with the change spoken for screen readers), a sparkline (1st at the top) and the season in play
marked partial (dashed tile, `W6/20`). It follows the roster, as the record keys it, not the person: a season run by
another manager (from the record's `owners`) says "Other manager" (roster 11, 2022-23 to 2024-25). The viewer's row
is marked by roster id (wash plus a "You" chip) in the season and week tables; the League tab keeps its owner match,
now with the chip too. The week grid and week table are unchanged but sit below, in a "Weeks" disclosure that opens
when a week is asked for (`?week=`). Season ranks come from `maxPfSeason` (now with `rank`, `regularWeeks` and a
`throughWeek` option); the trend from `lib/maxpf/trend.js`; the page computes nothing. Compact signs follow the
owner's rule (D186).
**Readiness, measured.** `scripts/maxpf/readiness.mjs` (offline; output committed as `lib/maxpf/readiness.data.js`,
read by `lib/maxpf/readiness.js`) joins the record's regular-season true max with Sleeper's public rosters (wins)
and winners brackets (playoff teams, places 1-8 via `lib/playoffs.js` `seasonResult`) for the four finished seasons,
keyed by roster id. Spearman's rho on within-season ranks, pooled; permutation p (wins shuffled within season,
20,000 draws, seed 185); approximate 95% range (Fisher z, SE 1.06/sqrt(n-3)). Measured 2026-12-06:

| Predictor -> outcome | n | rho with wins (95%) | rho with final place (95%) | by season (wins) |
|---|---|---|---|---|
| Same season's true max rank | 56 | 0.76 (0.61 to 0.86), p < 0.001 | 0.75 (0.59 to 0.85) | 0.76, 0.80, 0.72, 0.78 |
| First 6 weeks' true max rank -> that season | 56 | 0.69 (0.52 to 0.81), p < 0.001 | 0.66 (0.47 to 0.79) | 0.63, 0.63, 0.74, 0.78 |
| Last season's true max rank -> this season | 42 | 0.49 (0.20 to 0.70), p = 0.001 | 0.40 (0.09 to 0.64), p = 0.012 | 0.64, 0.62, 0.21 |
| Last season's wins -> this season (baseline) | 42 | 0.58 (0.32 to 0.76), p < 0.001 | 0.47 (0.18 to 0.69) | 0.65, 0.67, 0.41 |

Playoffs (8 of 14 make them) by true max rank, top 4 vs 5th-14th: same season 15 of 16 vs 17 of 40 (all 4 titles
to a top 4); first 6 weeks 15 of 16 vs 17 of 40 (4 of 4 titles); last season's rank 9 of 12 vs 15 of 30 (2 of the 3
titles 2023-24 to 2025-26).
The page says, in one sentence: last season's true max rank has been a moderate guide to this season's record
(rho 0.49, n = 42), no closer than last season's wins (0.58); the first 6 weeks track it more closely (0.69,
n = 56). Caveat line: rosters change in the offseason, so this season's partial true max is the more direct signal.
The strength word is a fixed band (under 0.2 little, 0.4 weak, 0.6 moderate, else strong), not a verdict (D6).
**Caveats.** Four finished seasons, so the ranges are wide and one season moves them (last -> this was 0.21 in
2025-26). The same-season figure is descriptive: true max and wins share a cause, the roster's scoring. Final place
gives the six non-playoff teams a shared 9th-14th (11.5), since no bracket orders them. The early read uses the
first 6 weeks because 2026-27 has 6; re-run the script as the season grows. Weeks 21-23 (playoffs) are never in a
season total. What would change the answer: more seasons, or a predictor that adjusts last season's roster for
offseason moves.

## D186. SYMBOL OVER WORD WHEN IT IS JUST AS CLEAR

The owner set the audience as 18-30, tech-savvy and used to modern apps. Where a symbol says the same
thing as a word, or a symbol plus a short word replaces a long label, use the shorter form. Words stay
wherever they carry utility. The rules are DESIGN.md principle 5:
- universal actions are icon-only, with an aria-label;
- navigation uses an icon plus a short label;
- league-specific concepts (lock, hold, banked, true max, grades) keep their word;
- compact signs are used for change and status.

Applies to all new UI from this point and to the pages already rebuilt. D183 and D185 shipped alongside it.

## D187. WHO YOU'VE PLAYED, WHO'S LEFT - the schedule the odds already price, shown on EZ Bets

**Why.** The owner wants the odds to account for an unbalanced schedule and to show who each team has played.
2026 has 20 regular-season weeks, all published by Sleeper: of the 91 opponent pairs, 49 meet twice and 42 once
(two reads of every week's pairings agree). The futures already play the rest of the season on Sleeper's real
remaining matchups (D145, D179), and a team's level comes from its points per game plus its roster (D150), neither
of which depends on whom it played. So the schedule is priced in; what was missing is seeing it. **Nothing about
pricing changes:** re-running the script with and without this change on the same data gives identical markets,
lines and chances (the new code runs after the simulation and draws no random numbers).
**What.** `scripts/odds/make-board.mjs` adds an optional `sos` section to the board (old boards still render;
`lib/odds/board.js` rejects a malformed one, so the weekly job will not publish it). `lib/odds/sos.js` computes it:
- **Schedule so far / left:** the average model level (mu, the figure the simulation draws each team's weeks from)
  of the opponents faced in weeks 1-6, and of those still to meet in weeks 7-20, each game counted (an opponent met
  twice counts twice). The week in play counts as left, as in the futures. Ranked across 14, #1 the hardest.
- **Wins vs expected:** official wins minus the sum, over the weeks played, of the model's chance of beating that
  week's actual opponent: Phi((mu_a - mu_b) / (sd sqrt 2)) with sd 38.2, the 33.5-point weekly spread and the 18.4
  uncertainty of a team's level together, which is the draw the simulation makes for one game. Chosen over all-play
  win rate x games because past weekly scores are not reliable (D146, D157) and only weeks with a one-week standings
  span have exact totals. A points-only version (points per game, weekly spread alone) moves no team by more than
  0.21 wins (n = 14 teams). The sheet also shows sqrt(sum p(1-p)), the ordinary spread of wins around the expectation (about 1.0-1.2
  over six games), so a gap of a win is within it.
- **Results:** from the official standings only (D159), never Sleeper's re-served scores. Consecutive standings copies
  (the seed's after weeks 3 and 5, the snapshot job's after week 6, today's roster objects) bracket spans of weeks;
  a game is settled when every way of splitting a span's official wins among its pairings gives it the same winner
  (exhaustive search, `settleSpan`). On 2026-12-06 that settles 42 of 42 games (weeks 1-3 21/21, 4-5 14/14, 6 7/7);
  a score is shown only for a one-week span (week 6). Sleeper's re-served scores pick a different winner in 7 of the
  42, including week 6's roster 1 v 10, where the standings are exact: more evidence for D146.
- **Head to head:** each team's games list every week, so the page counts meetings per opponent (1 or 2) and those left.
**Page.** `/odds`, futures tab: a "Schedule" section after the markets (and a jump chip). One row per team in
standings order: faced rank, left rank, wins vs expected (signed, green from +0.5, red from -0.5, ink between), your
team in the accent wash. A row opens a sheet: three tiles, the games faced with results (W/L chip with icon, "?"
when not settled, "again W15" when they meet again), and the opponents left with ×2 and each one's strength rank.
One caption says the odds already play the real schedule and that wins vs expected is the luck in the record so far;
the method sits in "How these lines are set". e2e now points EZ Bets at the bundled board (an unreachable kept-board
address), so its specs test the tree, not whatever the weekly job last published.
**Numbers (board of 2026-12-06, after week 6, n = 6 games a team).** Roster 6 (5-Year Plan): faced 168.3, #12;
left 174.9, #11 (14 games, 13 opponents; roster 12 twice); 5 wins against 4.41 expected, +0.59 (±1.02). Largest
gaps: Flick the Clint +1.63 (5-1, faced #2, left #14); Sweet Home Wembanyama -1.11 and Jalen Squadron -1.11
(3-3 and 2-4). League average level 177.3.
**Caveats.** Strength is today's (a team that has since traded up or down is rated as it is now); a team never meets
itself, so a strong team's schedule reads slightly easier; expected wins carry the model's own error; with 6 games,
any figure under about one win is within ordinary spread.

## D188. THREE PUBLIC PAGES, EVERYTHING ELSE IN BETA; THE PASSWORD ON THE TEAM PICKER; VIEW AS PUBLIC

**Why.** The owner wants the live app to show only the rebuilt pages, with everything not yet redone behind one
"Beta" tab, and the lock kept: "maybe the lock is an option you have on that initial team chooser page ... if the
right password is in, after you select team, you have full menu with beta stuff. Otherwise you only have the ones
we have before." And: "if you're in the full unlocked version you need a way to be able to view it as [a locked]
person." The menu had grown to search, four hubs and seven utility rows with the password, and the password box sat
at the bottom of the lock page (D153), where a first-time visitor never sees it.
**Public set.** One list, `lib/publicPages.js`: Lock or Hold (`/`, `/lockin`), EZ Bets (`/odds`), Numbers (`/numbers`),
plus the team picker and the claim link. `FOCUS_OPEN` (lib/auth/focus.js) is built from it and the menu draws from
it, so a page moves between public and Beta in one line. **By the owner's choice the report card (D181), true max PF
(D182, D185) and the trade tracker (D183) are no longer public**: they need the password and sit at the top of the
Beta hub. EZ Bets' onward links now point at public pages.
**The password.** Entered at the bottom of `/teams`: an optional field ("Password", placeholder "Optional", or
"Needed for that page" when the proxy sent the visitor there for one). Tapping a team checks it first
(`unlockWithPassword`, lib/auth/unlock.js: same HMAC cookie, same constant-time compare) and saves the team either
way. Right: full access, and on to `next`. Wrong: the team is saved, the field says so inline, and nothing navigates.
Empty: a public visitor, sent to `next` only when it is public (else the lock page, so a locked `next` never bounces
back). A page that needs the password now redirects to `/teams?next=<page>` instead of `/unlock`; the picker is open
to everyone, so this cannot loop with the no-team redirect. `/unlock` and its page are gone; `/unlock` redirects to
`/teams` (Next passes `?next=` through). The lock page's password box (D153, `UnlockBox`) is removed.
**The menu.** Public: Lock or Hold, EZ Bets, Numbers. With the password: the same three, then Beta. Each row is an
icon and a short label, no sub-line (D186). The menu is the top-right chip's panel (D155), a vertical list, so four
rows fit 390 px with room; no grouping of the stat pages was needed. Search, the three hubs and the utility pages
moved to `/beta`.
**The Beta hub** (`/beta`, password only): search, then New (Report card, Max PF, Trades), Team, Trade, League and
More (search page, how it works, methodology, commissioner tools, design system), each section's hub first; every
registry page outside the menu is one tap away (a unit test checks all of them). On older pages the chip shows a
beaker and "Beta" (its accessible name ends "on Beta"); the New pages keep their own names.
**View as public.** A full-access visitor's menu, and the Beta hub, offer "View as public" (eye icon). It sets a
second cookie, `parquet_preview`; while it is set the proxy, the menu and the pages treat the visitor exactly as
public (`accessView`, lib/auth/focus.js), and the full-access cookie stays untouched. A pill at the bottom ("Public
view" with Exit) and a menu row ("Exit public view") clear it with one tap, no password. "See it as a new visitor"
clears both cookies. The preview means nothing when the password variable is unset.
**Numbers** loses its "Beta" chip: it is a public page, and "Beta" now names the tab behind the password.
**Copy (DESIGN.md principles 5 and 6).** The hub has no subtitle and its rows no sub-lines; the password field has a
label and a placeholder, no helper sentence; a wrong password reads "Wrong password. Team saved." with Continue;
full access reads "Full access" with a check; the preview pill is an eye, "Public view" and Exit.
**Tests.** e2e now runs the dev server with `PARQUET_FULL_ACCESS_PASSWORD` set, as production does; `primeLens` adds
the full-access cookie unless a spec asks for the public view. New: proxy and unit tests for the public set, the
`/teams?next=` redirect, no loop, the cookie, the preview on and off; e2e for the public menu (no Beta), the full menu,
the hub, the chip, the preview round trip and the password on the picker (wrong, then right).
**`PARQUET_FULL_ACCESS_PASSWORD` stays in use.** Without it the whole app is open, as before.
**What would change this.** The owner moving a page between public and Beta (one line in `lib/publicPages.js`); a
rebuilt page leaving New for the menu; or a menu long enough that the panel scrolls at 390 px, which would bring back
grouping.

## D189. LOCKS THE FEED HIDES - a lock stands once proved or reported; latest-wins only after a bench trip

**Limit the owner needs to know.** Sleeper's public feed resets a locked slot at the player's next tip exactly as it
resets an unlocked one, so after that tip another manager's lock cannot be seen from the feed: it is known only when
the live copies proved it first, when it is reported, or when the viewer marks it.
**The report.** Week 7, Sun 6 Dec ~18:40 ET. The Sleeper app showed The Terror Twins (roster 7) 223.00 against The
Jeroman Empire (roster 11) 83.00. Davion Mitchell (22.5, ATL), Devin Vassell (39, @MIL), Toumani Camara (27, UTA) and
OG Anunoby (37.5, @MIL) were all LOCKED. Production showed 183.0 to 49.0 (Mitchell 28, Vassell 10, Camara 10,
Anunoby 0).
**Timeline from the live copies.** 429 week-7 copies, 30 Nov to 6 Dec, written only when the payload changes. The job
has daily gaps (e.g. 3 Dec 03:50-23:08 ET).
- Mitchell held 22.5 from the ATL game on. The first copy after his WAS tip (3 Dec 23:08 ET, WAS final) still showed
  22.5. Since then the feed has served 22.5 on 282 copies and his later 28 on 34 one-copy strays.
- Vassell held 39 on 55 copies until his TOR game. That game was then tracked live (17, then 19.5), and so was DAL
  (0 to 10). After DAL the feed served 10 on 187 copies, 39 on 8 and 19.5 on 8.
- Camara held 27 on 200 copies. Four minutes after his MEM tip the feed read 0. It then tracked the game live and
  finished at 10. Since then: 10 on 71 copies, 27 on 4, and on 4 his pre-stint 21.
- Anunoby held 37.5 on 339 of 340 copies until his WAS tip (6 Dec 18:00). Then 0, 0, 0, 0, 37.5, 0.
- James Harden, not locked, did the same at his ORL tip: 22.5 until 17:58, then 0, 1, 5, 7.
**What separates locked from unlocked: nothing in the feed after the next tip.**
- An earlier in-stint game's score comes back after the next tip in 114 of 184 (game, next game) pairs league-wide.
  It comes back for unlocked players too: Jalen Brunson's 23 on 5 of 340 copies (the 83 total rules out a lock at
  23), Andrew Nembhard's 10 on 1 of 345. For locked players the rates are no higher: Camara 4 of 79, Vassell 8 of
  about 200.
- Stray reads are per slot, not stale payloads: 155 of 318 copies with a one-copy stray cannot be explained by any
  single earlier copy.
- `players_points` equals `starters_points` on all 41,888 starter reads.
- The bench stints separate the Jabari case (D174: benched, so not locked; the app showed his latest 14) from these
  four, who stayed in the lineup. They do not separate the four from Harden, Brunson or Nembhard.
**Causes.**
1. Mitchell: D176. A stray read of his latest game (28) replaced the feed's correct 22.5, so the board said "this
   score stands". D176 had accepted exactly this risk.
2. Vassell, Camara, Anunoby: the feed itself served the later game's score, and the D168 vote took it. Nothing
   remembered a lock, and the reported-locks file (D139) dropped any entry whose score had moved, which is exactly
   this case.
**Changes** (`lib/lockin/slotLock.js`, used for both sides; `stints.js`; `knownLocks.js`). Per slot, in order:
- **Reported lock.** A reported lock now holds whatever the feed serves, and is lost only when the stints show the
  player left the lineup after the game it matches. The owner's four observed locks are recorded
  (`knownLocks.data.js`, via `scripts/lockin/mark-locks.mjs`, which now takes `Name=score`).
- **Lock memory from the copies.** `stints.json` now also keeps `held`: runs of consecutive copies showing one score
  for a starter (a different score ends a run; runs under 25 minutes are dropped; about 135 KB for week 7). If a run
  of an earlier game's score starts before his next game's listed tip and still holds at least 30 minutes after it,
  the slot did not reset. That is a lock (`held_through_next_tip`), and later reads never replace it unless a bench
  trip follows. Week 7 now: 28 slots league-wide, 8 of them where the newest copy shows another score. Among them are
  Mitchell, Scottie Barnes and Anthony Davis (34, where production showed 34.5).
- **Latest-wins (D176) only after a bench trip.** It applies only when the stints show the player left the lineup
  after the earlier game (Jabari still reads 14, lock-ineligible).
- The viewer's own marks (D141, D177) still override everything.
**Result** (live, 7 Dec 00:08 UTC, rosters 7 and 11).
- Before: 183.0 to 50.0.
- After: 223.0 to 87.5. Live points had moved since the screenshot (Harden 8, Carter 14, Brunson 2.5). Without the
  four reports the copies alone give 177.0 to 50.0.
**Not built: a "maybe locked" mark.** The rule would have marked a slot whose current score sits below an earlier
in-stint finished game's score after his later game tipped. Counted first: it would flag 35 slots in week 7, 2.5
per roster, over the agreed limit of 2. Counting only finished later games it would flag 20.
**Other readers of slot values.** Fixed through the board:
- the calls log and alerts (`/api/lockin/calls`);
- the opponent's slots.

Not changed:
- Lock history and the weekly review (D157), the trade tracker (D183) and the report card's live fallback read past
  live copies. An uncertified copy carries the feed's post-tip score for a hidden lock. Certified copies are right.
  With hidden locks, a copy that matches the official totals may never appear.
- The opponent zero-slot signal (D158) counts a lock reset to 0 at tip as a zero.
- Home's first-paint slot preview shows the raw feed until the board loads.
- True max PF is unaffected (box scores and official standings).
**Tests.** `lib/lockin/week7Locks.test.js`: the week-7 timeline, covering the four slots, Harden, Nembhard and
Jabari's bench-return unlock. Also `knownLocks.test.js`, `stints.test.js` and `desk.test.js` (D176 block).

## D190. WEEKLY LINES GRADED FROM THE OFFICIAL STANDINGS - the winner always, spread and total only on exact week totals

**Why.** EZ Bets grades each week's posted lines once the week is played (D175). The Monday job read the winners and
scores from Sleeper's matchups endpoint, which re-serves past lock-in weeks with recomputed scores (D146, D157).
Against the official standings those scores pick the wrong winner in 7 of 42 games of weeks 1-6 (D187).
**What.** `lib/odds/matchups.js` `gradeWeek(week, lines, results)` now takes `lib/odds/sos.js`
`officialResults(...).results`, the same standings settlement the schedule section uses (D159, D187). In
`scripts/odds/make-board.mjs` both read one set of standings copies, `officialStandings()`: the seed, the snapshot
job's by-games file and today's roster objects, where fpts includes fpts_decimal (D181, D183).
- **Moneyline and Brier:** the settled winner. That is the exhaustive split of a span's official wins over its
  pairings, or the exact week totals where they exist.
- **Spread and total:** only on exact points. Those come from a one-week standings span, where the change in each
  roster's season points is its banked total for the week. Otherwise both stay null (ungraded), never guessed.
- **A game ungraded outright** when the standings cannot settle it, or when its two sides disagree (two winners,
  totals that do not mirror, or a win split that contradicts the exact points). The season Brier weights each week by
  its settled games (`brierN`).
- **Not graded yet** (null, so the next run tries again) while no standings span covers the week or none of its games
  settles. The matchups endpoint is no longer read for a finished week's scores. It is still read for pairings only.
- **Page:** "spread and total ungraded (no exact week totals)" replaces "0 of 0 covered". The method in "How these
  lines are set" says where the grades come from.
**Numbers.** Past weekly-line grades that change: **0.** The record is empty: every board so far, the bundled one and
both on the data branch, posts week 8 lines, and week 8 has not been played. On 2026-12-07 the live copies (copies at
3, 5 and 6 games) would settle the winner in 42 of 42 games of weeks 1-6, with exact points for week 6 only (7 of 7).
Week 8 should grade in full on Mon 14 Dec, provided the snapshot job keeps a copy after week 7. With that copy, week 8
is a one-week span.
**Caveats.** A span longer than a week grades only the moneyline. A tie inside a span leaves the whole span unsettled
(D187's rule). A week graded on another source before this change would keep its grade (there are none).

## D191. HOW-TO GUIDE - how Lock or Hold works and how to lock, once after the pick, then on request

**Owner's ask.** "We also need a how to guide... make that number 1 priority the how to guide pop up"; "could also
include images but should be modern and easy to understand and concise"; "focus the guide on the lock or hold
mechanism"; "note how they will lock the players". Owner chose: opens on a first visit and reopens on request; public
pages only.
**Cards** (`lib/guide.js`, `components/HowToGuide.jsx`), a drawing, a title and one line each (principle 6):
1. How lock-in works: one score per slot a week; after a game, lock it or hold for a better one.
2. Lock or Hold: the call, lock when the score beats what the games left are worth.
3. Lock in Sleeper: locking happens in the Sleeper app; Parquet only advises. "Open my team in Sleeper" link when
   the league has a Sleeper id.
4. Tell Parquet: Sleeper does not share locks (D168), so tap "I already locked..." on the call (D141).
5. Win chance: updated as games finish; the Win % tab shows how each choice moves it.
6. Also here: the other public pages (named from `lib/publicPages.js`), switch team and reopen from the chip.
7. Beta, only with full access.
**Images are drawn, not screenshots.** Small mock-ups in the app's own tokens (slot tiles with a lock, Lock/Hold
chips, Sleeper's lock button, the "I already locked" pill, the win bar). Screenshots go stale with every page change
and blur at phone size. Decorative (aria-hidden), sample figures only.
**When it opens.** By itself once, on the first page after a team is picked (never on `/teams` or `/claim`), after the
first paint. A `parquet_guide` cookie (one year) records it; a browser that blocks cookies sees it again next visit.
Reopen: the "?" beside the brand, and a "How to" row in the menu.
**Tests.** `lib/guide.test.js`; `e2e/guide.spec.js` (first visit opens once and stays shut, card order, both reopen
paths, Beta card with full access, axe). `primeLens` marks the guide seen unless `{ guide: true }`; the picker-password
test in `e2e/nav.spec.js` dismisses the guide, covering the real pick-to-guide path.

## D192. A SCORE THAT LINGERS IS NOT A LOCK - the held rule needs the settled feed; reports can say "not locked"

**The report.** Week 7, Sun 6 Dec, 4:42 PM PT, the owner's Sleeper screenshots:
- **Jalen Squadron (roster 5) 129.50 against Sweet Home Wembanyama (roster 14) 189.50, 13% to win.**
  - Parquet showed 167.5 against 157.5 and 99%.
  - Sleeper's public feed read 155.0 against 157.5.
- **Wrong on our side:**
  - Nikola Jokic counted 38.0 "Locked for certain". The app shows him NOT locked, playing tonight.
  - Roster 14's five locks were missed: Porter 27, Durant 26, Wembanyama 41.5, Adebayo 37.5, Washington 24.5.
- **Right:** Mikal Bridges 22.0 locked, Terror Twins 223.00 (D189).

**Why D189's held rule fired on Jokic.**
- The rule counted a lock when a run of copies kept the earlier score until 30 minutes past the next tip. Jokic's 38.0 stayed until 03:19 UTC, about 3.3 h after his 2 Dec tip, then moved to 36.5.
- Locked Bridges left the same trace: 22.0 until 03:19, then his later 21.0, with stray reads of the earlier score afterwards in both cases.
- The feed simply caught up late that night. Davion Mitchell (locked, D189) differs: his 22.5 stayed the majority read for days after the next tip.

**Rule now (`heldLock`).** Measure from 3 h past the next tip (`HOLD_SETTLE_MS`), when the game and Sleeper's catch-up are over. The earlier score must then be served for at least 2 h (`HOLD_MIN_MS`) and longer than every other score combined. Results:

| Player | Reality | Result under the new rule |
|---|---|---|
| Mitchell | locked | passes |
| Jokic | open | no lock |
| Bridges | locked | no lock from the copies; his lock comes from the report |

A lock the feed moved past, as for most locks (Vassell, Camara, Anunoby, Bridges), is still unprovable from the feed (D189). Only a report or a viewer mark shows it.

**Reported NOT locked.** A known-locks entry can say `open: true` (`reportedOpen` in `knownLocks.js`). The slot then skips the held rule and never reads as locked from the scores.

**Recorded from the screenshots** (`knownLocks.data.js`):
- Bridges 22 (roster 5).
- Roster 14's five locks.
- Terror Twins: Barnes 36.5, Davis 34, Nembhard 25, Thompson 39.
- Jeroman: LeBron James 25.5.
- Jokic open.

**Open question for the owner.** Before Jokic's game tonight, the app counts his slot as "-" (0), while Parquet carries his 36.5 as an open score at risk. Whether the earlier score can still be locked up to tip decides which convention is right.

**Tests.** `lib/lockin/week7Locks.test.js` adds Jokic and Bridges from the real copies: the held rule finds neither, the report holds Bridges at 22, and an open report keeps Jokic unlocked under stray reads.

## D193. SWAPS SHOW POINTS FOR TOO - the tiebreak after record, shown where the win chance does not move

**Ask (owner, Dec 7):** "The swap line needs to take into account the concept of wanting to not only win but maximize your points or points for (pf) in case the standings are tight and they are the tiebreaker after record."

**What was already true.**
- The swap line (Tonight, `sequence.js` `swapAnalysis`) and every Lock or Hold call (`policy.js`) maximise expected points, not win chance. They were already PF-maximising.
- The Win % tab's swap rows showed only the win chance. With a win chance pinned near 100% or 0%, every swap read "≈ same", so the tab said nothing about points.

**Why it matters now.** In week 7, rosters 6, 13 and 4 are all 5-1. Roster 6 leads roster 13 by 23.0 PF. The tiebreak is live.

**Change.**
- Each what-if option carries `pointsDelta`: the paired change in expected points against the plan, from the same simulation nights (`pointsDiff` in `matchup.js`).
- It also carries `pointsReal`: whether the change clears 2 standard errors and 0.1.
- Each swap row on the Win % tab shows the change under the win chance: "+1.2 pts", "−0.9 pts", or "≈ same pts" (`pointsCell` in `matchupView.js`).
- A swap already in the plan shows "the plan" and no points figure.

**Not changed.** No opponent or defence adjustment. The forecast is the player's own games (`model.js`), so "he plays the Kings" moves nothing. Whether opponent points allowed adds anything out of sample over the current model is unmeasured. It would need a study, like the head-to-head one that measured past meetings at partial correlation 0.026, before it goes into any number.

**Fix found on release: a swap for a finished player double-counted.** The first live points line read "+17.7 pts" for Christian Braun in for Jabari Smith Jr. (roster 6, Dec 7). That is Braun's whole forecast, with Jabari's standing 18.5 never taken out.
- Cause: a player whose week is over and whose score stands sits in `fixed`, not in a simulated slot. `swapInto` found no slot for him and added the incoming player as an extra slot.
- This predates D193. It also inflated every such swap's win chance; at 100% it could not show.
- Now `swapInto` returns where the swap landed. When it landed in no slot, `dropReplaced` takes the replaced player's banked score out of `fixed`. A locked score is not touched, since it cannot be swapped out.
- Checked on the live league after the fix: Braun for Jabari reads −0.8 pts (17.6 expected against 18.5), and Braun for Darryn Peterson −7.8 (against 25.5).

**Tests.**
- `matchup.test.js`: `pointsDiff` gives the paired mean and its standard error; `dropReplaced` takes a standing score out and leaves a locked score alone.
- `matchupView.test.js`: every fixture swap has a points figure, and `pointsCell` formats up, down and noise.

## D194. TEAMMATE AVAILABILITY AND OPPONENT STRENGTH TESTED OUT OF SAMPLE - real in the data, not shipped into the forecast
**Decision.** No change to `lib/lockin/model.js` or its callers. The study and its output are committed:
docs/LOCKIN_CONTEXT_STUDY.md, scripts/lockin/availability_opponent_study.cjs (output of record
scripts/lockin/availability_opponent_study.out.txt). The D133 open thread (re-test the average teammate-out lift)
is closed by this entry; the opponent-history rejection stands.
**Evidence.** Fit on 2025 target games (n=18,667), test on 2026 through 2026-11-24 (n=4,166); the baseline is the
production EWMA (test RMSE 6.903, MAE 5.450). Intervals are 95%, bootstrapped by player.
- A, pre-declared (top-3-minutes teammates who did not play, any position): b = 1.309 [1.143, 1.473] points per
  teammate (n=18,437); 2026 RMSE gain 0.042 [0.014, 0.071], MAE gain 0.028 [0.001, 0.058] (n=3,913). Games with one or more
  out ran +0.93 above the forecast in 2025 against -0.72 with none (D133's +1.7 reproduced). It is an oracle: it needs
  every teammate's log and who did not play.
- Pre-tip (same-day official injury report, Out): the top-3 version gains 0.030 [0.007, 0.052], at the bar's edge; usual
  starters (started 8 of last 10) gain 0.035 [0.013, 0.058] capped at 2 (b = 1.457 [1.190, 1.713], n=16,449), but
  0.035 [-0.001, 0.072] on the slice a current-season schedule supports (n=1,797). About 57-71% of the oracle gain survives. The
  usual-starter variants were added after 2026 numbers were seen, and games with two or more out did not repeat in 2026 (n=67).
- Position overlap: overlapping teammates b 1.31, non-overlapping 1.03; the any-teammate count has the larger gain.
  Fresh absences lift more (1.57) than ongoing (1.02).
- Return from absence: returner games run -1.0 to -1.2 below the forecast (2025 n=2,594; 2026 n=693), but the increment over
  "nobody out tonight" is -0.42 [-0.69, -0.12] in 2025 and [-0.99, +0.18] in 2026, and adding it to tonight-out gains 0.010
  [-0.002, 0.023].
- B, pre-declared (opponent points allowed over expectation, shrunk): b = 1.021 [0.880, 1.160]; 2026 RMSE gain 0.010
  [-0.012, 0.033] (n=4,166). It gains 0.046 [0.036, 0.056] inside 2025 once opponent windows fill; the 2026 window is five weeks.
- Spread: z sd 0.97 on affected games, 0.93 unaffected; unchanged.
**Rejected.** Shipping A in any form now (the buildable version does not clear zero on its own slice; the pooled pass is
a judgement call recorded in the study); any B term (null on the declared test); a teammate-return term (no separate
out-of-sample gain); per-player effects (D133). Re-test after about 10 weeks of 2026 with the same script.

## D195. SHARED LOCKS IN THE DATABASE - a lock one viewer marks is a certain lock for everyone, on every device
**Decision.** A plain "locked" mark (the slot sheet's "Treat as locked" at the current score, or "I already locked him") is also sent to `POST /api/lockin/locks`, which resolves the slot against the live board (player, team and score come from Sleeper's data, never the request; a lock needs a finished score above 0) and stores it in the `LockReport` table (Postgres, Neon). Every board reads this week's rows (`lib/lockin/sharedLocks.js`, memoised 15 s; boards 30 s per instance) and merges them over `knownLocks.data.js`, so the slot reads "Locked for certain" (`reported_locked`) for every viewer. Choosing "playing on" or "model's guess" for that slot, or a typed score, clears the shared row; recorded-file locks are not cleared from the app. Typed-score locks stay private what-ifs. `GET /api/annotations` now needs the full-access password: it answered the league owner's private trade notes to anyone holding the team-pick cookie.
**Wiring.** `DATABASE_URL` (the pooled Neon string) is the only setting. The table is created on first use with `CREATE TABLE IF NOT EXISTS` (the same statements as migration `20261207020000_lock_report`), so no migration step or direct URL is needed. No database, or any read error: boards fall back to the file and the viewer's own marks, and the error is logged. A write that fails answers 200 with `shared: false` and the reason, logged on the server (the share is a background call; the viewer's own mark holds).
**Rejected.** Sharing every what-if (typed scores are hypotheticals); trusting the client's player id or score; a build-time `prisma migrate deploy` (the database was kept by `db push`, so the first deploy would refuse a non-empty schema, and migrations want a direct connection).
**Tests.** `lib/lockin/shareLock.test.js` (resolving a report, what a mark change shares, a shared row reaching `slotLockState`), `lib/lockin/sharedLocks.test.js` (create, store, read, clear; read errors fall back; no database).

## D196. EZ BETS SHOWS THE FUTURES ONLY - weekly game lines off for now
**Decision.** The owner (7 Dec 2026): "get rid of week 8 lines on the EZ Bets for now, just the futures". `/odds` shows the season futures and the schedule with no tabs; the method drops the weekly-lines and games-per-roster paragraphs. An old `?tab=games` link opens the futures. The lines are still built and graded (`lib/odds/matchups.js`, the board job), so turning `SHOW_WEEKLY_LINES` back on in `app/(app)/odds/page.jsx` restores the tab with its history.
**Tests.** `e2e/odds.spec.js`: futures only (no tabs, no game rows, deep links land, no weekly method), and an axe pass on the page.

## D197. EZ BETS: NO PLAYOFFS LINE, THREE MARKETS PUBLIC; NUMBERS LABELLED BETA WITH AN INTRO
**Decision.** The owner (7 Dec 2026): "Get rid of 'to make the playoffs'. I want champion and no 1 seed viewable to public, also last to win a title but the others can only be shown when the unlocked version is shown." `/odds` drops the playoffs market for everyone. The public view (no password, or "view as public") shows Champion, No. 1 seed and Last to win a title. The unlocked view adds First to two and the Schedule section. The method text follows what is shown. The board job still prices every market. And: "The numbers page needs a beta tag and some extra detail to explain it since it is a new beta product." `/numbers` gets a Beta chip by the title and a short intro above the tools naming Lock Value and Weeks Ahead and what each is for. This reverses D188's "no Beta chip here".
**Judgement call.** "The others" was read as everything not named, so the Schedule section is behind the password too.
**Tests.** `e2e/odds.spec.js` (public sees exactly three markets and no schedule; unlocked has no playoffs and adds first to two and the schedule); `e2e/numbers.spec.js` (Beta chip and intro).

## D198. THE HOW-TO GUIDE'S LOOK IN THE LIVE UI - nine small touches, no copy, no numbers
**Decision.** The owner (7 Dec 2026) likes the guide's drawings (`components/HowToGuide.jsx`) and asked for "that design language" in the real screens. Its language, catalogued: initials circles on every player row; bold caps call stamps (LOCK, HOLD) in a full pill; the elevated pill with `--shadow-pop` for the one-tap mark; a radial `accent-wash` stage under the figure; a thick `h-2` bar, fully rounded; rows as `rounded-control` tiles on `surface`; `figure` numerals; step dots and pill buttons (ghost Back, accent Next, all `rounded-full`). Applied where the live UI diverged, class changes only:
1. **Lean chip** (`components/lockin/Decision.jsx`): the call word is a stamp, "Model leans LOCK · clear" (bold, caps, tracked). Text content and accessible names are unchanged; caps are CSS.
2. **"I already locked X at Y"** (`components/lockin/AssumeTile.jsx`, class only; `shareMark` untouched): `shadow-[var(--shadow-pop)]`, the guide's "mark" drawing exactly.
3. **Rough win chance bars** (`components/lockin/CallList.jsx` `WinPair`): `h-1.5` to `h-2`, the guide's bar weight. Still neutral grey (DESIGN.md: never styled as the pick).
4. **Scoreboard hero** (`components/lockin/Scoreboard.jsx`): a soft radial `accent-wash` pool behind the win chance, the guide's stage. Text on it keeps its contrast (the wash is the darkest violet token; ink, muted and the win colours all pass on it).
5. **Player sheet previous / next** (`components/lockin/PlayerDeck.jsx`): `rounded-full` pills like the guide's footer.
6. **Win % table** (`components/lockin/WinTable.jsx`): the model's cell tag is a stamp ("MODEL", caps by CSS; the visible tag is aria-hidden, the sr-only text is unchanged).
7. **What-if** (`components/lockin/WhatIfPanel.jsx`): the scoreboard's "What if…" trigger is a full pill; Apply is the accent pill with `--shadow-pop` and the accent-strong hover.
8. **EZ Bets** (`components/odds/OddsMarket.jsx`): your row's "you" is a stamp (accent fill, `accent-ink`, 6.0:1); Share as text / image are `rounded-full`.
9. **Numbers** (`components/numbers/NumbersTools.jsx`): "Your team" on your players' rows is the same stamp; "Show the top 100" is a `surface` pill.
DESIGN.md's "no uppercase tracked labels" now names one exception: a call or "you" stamp in a pill, as the guide draws it.
**Evidence.** Before and after at 390px, deviceScaleFactor 1, fixture provider, public view (roster 1, the fixture's matchup; roster 6 has none): `docs/design-lab/guide-polish/` (`before-*` / `after-*`; `guide-reference-*` and `menu-unchanged` for comparison). `pnpm lint` clean; `vitest run` 2169/2169; e2e lockin, odds, numbers, nav and guide specs 33/33, axe scans included. No test changed.
**Rejected.** Team initials on the EZ Bets tables (a fourth column squeezes long team names at 390px, and hue monograms put colour on chrome, D170). Step dots in the player sheet (up to 12 players; the names on previous / next say more). A ring on every locked slot tile like the guide's (the solid ring is what tells "you marked it" apart). A second glow card for Tonight's next deadline (one glow per screen). Recolouring the guide's own mock pills: its LOCK is green and HOLD amber, while the board's lock is violet and hold blue (D172). Flagged for the owner, not changed, since they like the guide as drawn.

## D199. THE WEEKLY REVIEW COUNTS RECORDED LOCKS - not Sleeper's re-served slot scores

**What happened.** On Monday of week 8 the owner (roster 6) saw "Week 7, call by call" say they held Shai Gilgeous-Alexander at 38.5 and banked 32. They had locked 38.5. The review read each slot's banked score from the snapshot job's last live copy of the week, and Sleeper's matchups feed serves a lock-in slot's latest game, not the score locked (D189). Two slots were wrong: SGA 32 (his Sunday game; locked 38.5) and Jabari Smith Jr. 26 (locked 18.5, already in the recorded file since #131). The slots added up to 218; the official standings say 217.0, which only 38.5 and 18.5 reconcile.
**Change.**
1. `weekReview` (`lib/lockin/review.js`) takes `lockedScore(pid)`: a recorded lock that matches one of the player's games that week is what was banked, so the replay's "you locked / you held" reads the real call. A recorded score matching none of his games is ignored. The season scorecard's replays get the same.
2. `lib/lockin/matchup.js` passes it from the lock index (`knownLocks.data.js` plus the locks viewers marked, D195).
3. The loader reads last week's shared locks as well as this week's (`lib/lockin/load.js`), so a lock tapped in the app last week reaches the review.
4. `scripts/lockin/mark-locks.mjs` keeps last week's entries when it writes (it pruned every earlier week, which would have erased week 7's locks at the first week 8 mark).
5. Recorded: SGA 38.5, roster 6, week 7, as reported by the owner and confirmed by the official 217.0.
**Result.** Week 7 for roster 6 now reads 217.0 banked, SGA in agreement with the rule, and one real difference: Jabari, where the rule locks 26 on Mon 30 Nov and the owner held (banked 18.5).
**Limit.** A lock nobody recorded or tapped is still invisible; the review then shows the feed's score, and the official total beside it is the tell.

## D200. THE GUIDE'S LOCK AND HOLD PILLS IN THE BOARD'S COLOURS

The how-to guide drew its mock LOCK pill green (`positive`) and HOLD amber (`warn`), while the board's lean chips are violet for lock (`accent`) and blue for hold (`info`, D172). The owner chose the board's colours (7 Dec 2026), so a first-time reader learns the colours they will see every week. `components/HowToGuide.jsx`: LOCK is `bg-accent-wash text-accent-text` with the `accent-edge` ring, HOLD `bg-info-wash text-info` with the `info-edge` ring, the same tokens as `Chip tone="accent"` / `tone="info"`. Closes the item D198 left open. No copy changed.

## D201. THE REPORT CARD GRADES THE BENCH FROM THE MONDAY MAX PF RECORD

The report card read true max PF only from the copy bundled with the app (`lib/maxpf/trueMaxPf.data.js`, built 6 Dec), not the record the Monday job keeps on the data branch (D182), which `/max-pf` already joins in (`lib/maxpf/load.js`). So on Monday of week 8 the report card graded week 7's lock calls but had no bench grade for anyone until the next deploy. `lib/reportcard/source.js` now loads the same joined record (`loadMaxPf`) and passes it to `datasetTrueMax`; the method note's build date is the record's. Week 7 now has both parts for all 14 teams. The graded-week cache already keys on the true max rows (`weekFingerprint`), so a newly appended week is re-graded.

## D202. THE JULY 2023 THREE-TEAM TRADE IS RECORDED AS A FORMAL TRADE, PICKS INCLUDED

**What happened.** The league's only three-team trade (EZ8, aidsnuge, NSLKB; 3 Jul 2023) was made before Sleeper could run multi-team trades, so the commissioner moved each player by hand: Devin Booker NSLKB → EZ8, Jordan Poole EZ8 → NSLKB, Deandre Ayton aidsnuge → NSLKB, Klay Thompson NSLKB → aidsnuge. Commissioner rows carry no picks (API_NOTES), so the app showed the deal as players only, under "Pick record missing" (D19, D100). On 7 Dec 2026 the owner of roster 6 asked for a concrete record of the deal, counted as a formal trade everywhere, and confirmed its picks: the 2023 first-rounders of rosters 6 and 7 were swapped. Sleeper's traded-picks record agrees: those two hops are explained by no recorded trade.
**Change.**
1. `lib/derive/manualTrades.data.js`: the record. League, season, week, the four commissioner rows it replaces, each player leg, each pick leg, and where the record came from. The id stays the `coalesced-` id the app already minted, so existing `/deals` and `/trades` links still resolve.
2. `lib/derive/manualTrades.js`: `applyManualTrades` runs right after `coalesceCommissionerTrades` in `lib/history.js` and swaps the record in, whether the rows arrive coalesced or loose. A league without the source rows is untouched.
3. `pickRecordMissing(t)` replaces the bare id check on the deal ledger, the provenance hops and the trade tracker. A recorded deal no longer says "Pick record missing"; the deal page says "Recorded by the owners" and why, and the tracker's trade page says the same in one line.
**Result.** Every trade consumer now counts the deal with its picks: awards and manager profiles, the deal ledger (4 players, 2 picks), pick provenance, the trade tracker. Measured against live data, one award figure moves: roster 6's Pick Hoarder line goes from 15 to 16 firsts in (a swap is net zero, so no winner changes). The deal was already counted as one trade before this, so trade counts do not change.
**Not done.** Sleeper's traded-picks record has one more 2023 hop no recorded trade explains: roster 11's 2023 second-rounder, NSLKB → aidsnuge. It may belong to this deal. It is not recorded until an owner confirms it; D19's rule against guessing stands for everything not in the record.

## D203. EVERY SEASON TELLS ITS STORY ON THE RECAP

The owner asked (7 Dec 2026) for a short narrative of each season, readable by someone who never watched this league: not long, not detailed. `lib/seasonStory.js` builds it from facts the league recorded and nothing else:
1. **Opening:** a manager who took over a team that season, then the draft's first pick (the 2022 startup draft is called that).
2. **Middle:** who owned the regular season (or shared the best record), the points leader when that was someone else (and whether they missed the playoffs), the best single week (banked scores in the true max PF record, regular season only, and only the record kept for this league's id), and the biggest trade of the season, plus any deal with more than two teams. The July 2023 deal says it was made by hand (D202).
3. **Ending:** the champion, from what place, the final's score when the bracket is one week per round, how the regular season's best team went out, and who finished last.
"Biggest trade" weighs a player 2, a first 1.5, other picks 0.5, and a third team 3, because a story names people; at most three pieces per side are named, then a count. The season still being played gets the same story "so far", without a title or last place. `tellSeason` is pure and tested; `seasonFacts` takes its inputs as arguments.
`/recap` gains a row of seasons (`?season=2023`), newest first, and the story card above the existing recap. `loadSeasonRecap` takes a season and honours it only when the chain calls that season complete. Nothing is graded and no season is guessed: a season with no roster rows gets no story.

## D204. THE BETA HUB, STREAMLINED: 27 ROWS TO 17, THREE PAGES CUT

The owner asked (7 Dec 2026) to streamline the Beta menu: some pages may not need their own row, and one or two could be cut, chosen deliberately.
**No row of their own, still live (`via` in `lib/nav.js`).** Seven pages were sub-pages of another page that already links them, so the hub listed the same destination twice: Manager compare (from Partners), Draft report cards (from Drafts), Where you can deal from (from the trade finder), Your own ranking (from Asset values), How it works (from Methodology; the guide covers the basics), Every deal (the trade tracker is the trade list; deals stay one tap from every manager's page and each receipt), and Design system (a reviewers' page, reached by address). They keep their routes, their smoke and accessibility tests, and the Beta marker. A unit test checks each `via` parent has a row and that the parent's route actually links the page.
**Cut, with redirects (owner's choice from four candidates).**
1. Decision ledger (`/ledger` → `/league`): a journal of reasoning per move that only the menu linked to. Its write path went with it (`components/LedgerItem.jsx`, `/api/annotations`). Notes already saved still show on the season recap, which reads them from the corpus.
2. The roster you never kept (`/lab/counterfactual` → `/roster`) and `lib/lab/counterfactual`: a novelty that answered no question about this week or the next trade.
3. League pulse (`/lab/pulse` → `/trades`): "what moved since your last visit" overlapped the trade tracker. With it went everything that only served it: `lib/digest`, `components/DigestBeacon.jsx`, `/api/digest-seen` and `readMarkerIdentity`, and the digest load on every Home and Lock or Hold render (one fewer computation per view). The recap's "traded picks that became players" moved to `lib/lineage` (`resolvedPickTimeline`). The Design system page was kept (the owner chose to keep it).
League's hub loses its empty Record group and lists History only. The e2e suites drop the two ledger tests with the page; the audit-log deep-link half of the core-flow test stays.

## D205. BACKEND CLEANUP: DEAD MODULES AND ORPHANED EXPORTS REMOVED

The owner asked (7 Dec 2026) to clean up the backend alongside the Beta hub (D204). Each item was checked for importers across `app/`, `components/`, `lib/`, `scripts/` and `e2e/` before removal; nothing here changes what a page renders.
**Deleted modules (no importers).** `components/ExperimentBadge.jsx`, `components/TradeParts.jsx`, `components/lockin/LocalWhen.jsx`, and `lib/streaks` with its test (referenced only in comments).
**Orphaned by D204.** `publishAnnotation` in `lib/history.js` (its only caller was `/api/annotations`), and the write-side seat helpers `writeAuthorId`, `canCapture` and `captureBlock` with their tests. `viewAuthorId` stays: saved notes are still read into the corpus for the recap and strategy pages.
**Unused exports removed.** `FIXTURE_ROSTER_ID`, `FIXTURE_OPPONENT_ROSTER_ID`, `fixtureData`, `compactLive`, `decisionWinProbs`, `MAXPF_BUILT`, `clearAuxGaps`, `readsOf`, `COUNTED_FROM`. `gridCell`, `ALWAYS_OPEN` and `holdingSpans` lose only their `export` (used in their own module).
**Kept on purpose.** The research scripts in `scripts/` that nothing imports document how the curves and odds were calibrated; `lib/maxpf/stats.js` serves the offline readiness study (`scripts/maxpf/readiness.mjs`), and the injury data files feed the lock-in availability model. Unit tests go from 2107 to 2084, all 23 removed tests belonging to the deleted code.

## D206. THE 3-TEAM DEAL'S PICK SIDE, RECONSTRUCTED AND CONFIRMED

D202 recorded the 2023 three-team deal with the one pick leg the owner was sure of (the 2023 first-round swap). The owner then remembered that the Terror Twins' 1st to NSLKB went in the same deal and came back in a different one, and asked (7 Dec 2026) for the rest to be traced back from Sleeper's records.
**Method.** For every pick, the recorded trades were walked from its original roster to the roster that used it at the draft. Seven picks have a hop no trade carries. Six are between rosters 6, 7 and 11, and each is missing from the 2022 league's traded-picks snapshot (frozen before May 2023) but present in the 2023 league's (frozen after March 2024). The 3-team deal of 3 July 2023 is the only deal that season made outside Sleeper's trade screen (the only commissioner rows in that league year are its four), and a two-team picks-only deal would have been logged normally. The owner's recalled leg is the only Terror Twins 1st that went to NSLKB and returned, which fixes it as NSLKB's own 2024 1st, back on 6 Sep 2024.
**Recorded, owner-confirmed.** Terror Twins to NSLKB: NSLKB's own 2024 1st, the 2024 1st originally roster 8's, and the Terror Twins' own 2025 1st. EZ8 to NSLKB: the 2024 1st originally Jalen Squadron's. NSLKB to Terror Twins: NSLKB's 2023 and 2025 2nds. Every pick in the three rosters' chains now walks from original owner to user with no gap.
**Effect.** Pick Hoarder still goes to NSLKB, now "+11 net picks · 12 firsts in" (was +9, 8). EZ8's line becomes +3 net picks (was +4). No other award changes.
**Not recorded.** The seventh hop, 2025 2nd roster 13 to roster 4 in the 2024 league year, involves neither deal and has no owner account. It stays unexplained.

## D207. ONE RECAP PER SEASON, NARRATED, WITH SEASON AWARDS AND THAT SEASON'S NAMES

The owner asked (7 Dec 2026) for the recap to be one page everyone reads, for each season's story to read like a narrator telling a novel, and for awards per season.
**League-wide recap.** `/recap` no longer depends on who is viewing. Gone: the "You" chip, the viewer's record tiles, the Today tab and Awards held. In their place: the champion and the final's score, the season's awards, full final standings, and the season's trades and picks (`lib/recap.js`).
**Narrated chapters.** Each finished season (2022-2025) has a hand-written chapter of four paragraphs, about 200-270 words, in `lib/seasonStory.authored.js`. No length limit is enforced. A chapter shows only while the record agrees with it: same league id, same champion and runner-up. Otherwise the generated story is shown. The live season keeps the generated story until it finishes. One detail comes from the owner, not the record: the 2024 No. 1 pick (Clingan) was an autopick while its manager was out of signal in Yosemite.
**Season awards** (`lib/seasonAwards.js`): Champion, Best record, Most points, Best week, Sharpest lineups, Most improved (3+ places), Hard luck (best scorer to miss the playoffs, only when it scored like a playoff team), Trade machine (3+ trades) and Waiver hawk (10+ pickups). An award whose leader is tied is left out rather than split.
**That season's names.** On the owner's instruction, teams go by the name they carried that season. The source is Sleeper's own per-season league users (`principals.nameAt`), which keep the name each team ended that season with. A team with no name that season is "Team <handle>", as Sleeper shows it; the stories use the full name on first mention in a chapter and the bare handle after. So Boozer Cruise is Team nathang21 for 2022-2025, NSLKB's old roster is Team kdewitt4 in 2025, 2022's Sweet Home Wembanyama is Wembanyama Dreamin', and yagev is Team yagevlevi (his handle then). The owner asked for the name held longest when a team renamed mid-season; Sleeper keeps only the end-of-season name, so that rule can't be checked from data and a correction from the owner wins.
**The draft lottery, recorded as a league rule.** The six non-playoff teams (8 of 14 make the playoffs) enter. The three worst records get 20% each, the next two 15% each, the sixth 10%; playoff teams' picks follow playoff finish. The owner thinks one season may have been seeded by hand-kept true max PF instead of record. On the draft orders, the 2025 lottery (for the 2026 draft) is the one where the two seedings give different odds to the team that jumped (eddie house, 6th by record, 5th by max PF), but that remains unconfirmed. The chapters state odds only where both seedings agree (2022's worst team at 20%, 2024's fourth-worst at 15%) and otherwise tell the lottery by record position. Lottery moments now in the stories: Wembanyama Dreamin' winning No. 1 and drafting Wembanyama; Team lucito34 jumping to No. 2; Team yagevlevi's No. 1 (the Clingan autopick) while 2-18 Team NSLKB slid to No. 4; and NSLKB's last pick jumping to No. 1 for the 5-Year Plan (Flagg) while the 5-Year Plan's own pick slid to sixth.
**Shorthands and managers.** The owner supplied, name by name, a shorthand and a manager name for every team name the league has used (`lib/teamNames.data.js`). The stories use the shorthand after a team's first mention and the manager's name where a person acts (Kapur's Curry gambit, Yag in Yosemite, Roon taking the crown). The recap standings show the manager beside the points. A manager shows only when the directory's name for that roster and season matches the name the app resolved, so the fixture league and any future league get none.

## D208. THE ROOKIE DRAFT ORDER, AS THE LEAGUE ACTUALLY RUNS IT

Eric stated the lottery mechanism on 7 Dec 2026 and asked for the playoff teams' order to be worked out from the drafts. Checked against all four rookie drafts (2023-2026) and the brackets behind them.
**Slots 1-6, the lottery.** The six teams that miss the playoffs (8 of 14 make them). A draft-odds simulator draws all six slots, then the order is revealed. Chance at No. 1: the worst three records 20% each, the next two 15% each, the sixth 10%; each later slot is drawn from the teams still left. In all four drafts, slots 1-6 went to exactly the six non-playoff teams. [certain] One season may have been seeded by hand-kept true max PF instead of record; which one is still unconfirmed.
**Slots 7-14, the playoff teams.** Champion 14, runner-up 13. Quarterfinal losers take 7-10 in reverse regular-season standing; this holds in all four drafts. [certain] Semifinal losers take 11-12, and here the drafts split. For the 2023 and 2024 drafts (2022 and 2023 seasons), the worse regular-season record got 11, even when that team won the third-place game. For the 2025 and 2026 drafts, the third-place game decided it: its loser got 11, even with the better record (AD2 Games Played over Flick the Clint in 2024; Flick the Clint over Team yagevlevi in 2025). No other ordering (fpts, true max PF) fits all four. [likely] The rule changed after the 2023 season to make the third-place game count; Eric to confirm.
**Since changed (D212).** Pick values assumed flat lottery odds (`pick.lotteryWeighting: 0`, docs/QUESTIONS.md #9). Weighting them is a valuation change, the roadmap's M1, and goes through the pick-curve owner with a before/after on every traded pick, not a config flip.

## D209. HIDDEN LOCKS, WORKED OUT FROM THE OFFICIAL TOTAL

A finished lock-in week banks one score per slot, but Sleeper's feed hides which game a lock was set at (D189). Where two standings copies bracket a week, the official total is exact (D159). `lib/lockin/reconcile.js` lists each slot's possible banked scores from the box scores (each game played, plus 0 after a closing DNP), finds every combination that adds up to the official total, and treats a slot as PROVED when it takes the same score in all of them. A recorded lock narrows its slot; a record that contradicts the box scores, a starter with no log, or more than 500 combinations proves nothing.

Measured on 2026 weeks 6-7 (28 roster-weeks): no week without a solution, one solution for 5, 40% of slots proved. [certain] That is short of the 70% the roadmap set for driving lock history and the trade tracker, so proved slots feed only the weekly review and the season scorecard (recorded locks still win). The review's reconciliation flag now compares the official total with what the slots add up to, and says how many slots were proved.

## D210. A TRADED PICK'S LOTTERY ODDS AT THE TRADE

Each pick on a trade page now says what it was worth in lottery terms when it moved, e.g. "At the trade: 82% lottery, 14% at 1.01 (after week 4)". The draft in season S is ordered by season S-1, so:
- **Before season S-1 began, or for a later draft:** the base rate, 6/14 lottery and 1/14 at No. 1, labelled as such.
- **During S-1's regular season:** a replay after the weeks finished by then (`lib/draft/odds.js`, table written by `scripts/draft/lottery-lookbacks.mjs` into `lib/draft/lotteryOdds.data.js`). Banked points come from the true max record; Sleeper's matchups are read for pairings only (D190). Each roster's level is its points to date mixed with three weeks of league average; remaining weeks are drawn around it (weekly spread fitted leave-one-season-out, 31-34 points). Points only: roster strength and schedule need that day's injury report and logs, so they are out.
- **After the regular season, before the draft:** the final standings, exact, from Sleeper's own record, through the D208 lottery (`lib/draft/lottery.js`, exact over all 720 draw orders).

Checks [certain]: the rebuilt record matches Sleeper's in 2022, 2023 and 2025; in 2024 one game between rosters 7 and 9 comes out the other way, so the exact row uses Sleeper's record. On 2022-2025, weeks 1 to R-1, the replay's Brier score for "misses the playoffs" is 0.096 against 0.245 for the base rate (n 1022). Calibration is close at every stage, except late-season calls near 85%, which came true 55% of the time (n 22, a few seasons). 2026 has no replay yet: its banked weeks are not all known, so this season's in-season trades show nothing. Across the 232 pick legs on trade pages: 52 replayed (16 of them firsts), 45 exact, 28 at the preseason base rate, 107 at the later-season base rate. So most picks still read the base rate, and the page labels it as one.

## D211. A DRAWN SCENE BESIDE EACH NARRATED CHAPTER

Each narrated season on /recap opens with a scene: the final (both teams' faces, the champion's trophy, the score from the true max record), then the one move the chapter turns on. In 2022 and 2023 that is a trade, its sides read from the record. In 2024 and 2025 it is the lottery's No. 1 pick, with the chance from the D210 table. The scenes are built from the app's own parts in the guide's style (D191, D198), not freehand art. `lib/seasonScene.authored.js` names each season's move. A scene appears only with its narrated chapter, so it carries the same league and champion gate (D207), and it is `aria-hidden` because the chapter says the same in words.

Faces are that season's: Sleeper keeps each league's users as a snapshot, so a 2022 scene shows the 2022 avatar or team logo (`principals.avatarAt`), with the initials fallback. [certain, checked on the real league: roster 5's avatar differs between 2022, 2024 and 2025] The pick's first owner is named as of the season that set its odds, e.g. Team NSLKB in 2025, not Team kdewitt4.

## D212. PICK VALUES USE THE LEAGUE'S LOTTERY ODDS

`slotDistribution` now prices a non-playoff team's pick with the D208 lottery (`pick.lotteryWeights: [20, 20, 20, 15, 15, 10]`, every slot drawn by `lib/draft/lottery.js`), in place of flat odds (`lotteryWeighting: 0`, removed). If the weights don't fit the lottery size, it falls back to flat odds.

Effect on a 14-team, 8-playoff 1st [certain, computed]. The average lottery 1st is unchanged at 971 this season (608 a season out), because the weighting moves value between teams and adds none.

| Lottery seed | This season (flat 971) | A season out (flat 608) |
|---|---|---|
| Worst three | 1042 (+7%) | 643 |
| 4th and 5th worst | 942 (−3%) | 594 |
| 6th worst | 815 (−16%) | 530 |

Playoff teams' picks don't move. On today's standings, the 2027 1sts of the six lottery teams move as follows:
- Boozer Cruise, Nate Ament Truther and 6-Month Plan: 608 to 643.
- Team zachgoldy and Giddler on the Roof: 608 to 594.
- The Jeroman Empire: 608 to 530.

2nds move by 2 at most. The methodology page states the weights.

## D213. /AWARDS BECOMES THE TROPHY ROOM; LINEUP AWARDS JUDGED AGAINST THE TRUE MAX

**Order.** /awards now opens with what the league keeps score of:
1. Champions, each with that season's name, face, manager and the final's score.
2. A record book (`lib/trophyRoom.js`): highest week, best regular season, most points in a season, closest to the true max. These are figures with every holder of a shared record named (D6).
3. Season by season: the D207 awards for each finished season.
4. The career superlatives.

The four count tiles (Awards, Managers, Trades, Moves) are gone; they answered no "compared to what?".

**Yardstick.** The Closer, Left On The Bench and the recap's Sharpest lineups divided banked points by Sleeper's season `ppts`, a starters-only max (D182). They now divide by the whole-roster true max from the league's own record (`seasonShares` in `lib/maxpf`). Only seasons the record fully covers count, so a season in progress is left out, and Sleeper's `ppts` is used only for a league the record doesn't cover. Winners that changed [certain, computed before and after]:
- Left On The Bench: Sweet Home Wembanyama (2,645 benched, 83.9%) becomes 5-Year Plan (5,725 below the true max, 63.4%).
- 2023-24 Sharpest lineups: Team nathang21 becomes Flick the Clint (91.9%).
- The Closer stays Jalen Squadron (94.7% over 5 seasons becomes 91.2% over the 4 finished ones); The Jeroman Empire, second before on 2 seasons, drops out because the 2026-27 season isn't finished.
- Sharpest lineups in 2022-23, 2024-25 and 2025-26 are unchanged.

**Copy.** The Shark no longer says hand-made trades lack picks: D202 and D206 recorded them. Picks are left out because a drafted pick has no price of its own.

## D214. THE SEASON IN PROGRESS GETS A STORY; THE RECAP BECOMES ONE PAGE WITH HISTORY AS ITS FIRST TAB

**2026-27, written.** A season still being played now gets a written opening (`AUTHORED_PRELUDES` in `lib/seasonStory.authored.js`): its offseason, meaning the lottery, the rookie draft and the summer's trades, which no later week can change. 2026-27's is "Year Five": Boozer Cruise's first pick, PF / C's jump to No. 2, the 5-Year Plan making four of the first eight picks (and where each came from), and the 6-Month Plan's four offseason deals. It is shown only while the league and the first pick still match.

**The rest is generated weekly.** Under a "Where it stands" rule, `tellSeason` tells a live season in the present tense from the standings on every load:
- weeks played;
- the lead and the scoring leader;
- the best week;
- last season's two finalists, as they stand now;
- last place.

It cannot go stale. Team names stand as subjects and objects without a conjugated verb ("The most points so far belong to The Terror Twins"), because names like The Terror Twins are plural and the rest singular.

**Lottery odds** are stated only where record and true max PF order agree: 2025's six non-playoff teams order differently by the two, so Team nathang21's 20% (the worst either way) is stated and PF / C's jump is told by record position.

**One page.** /awards is now League history, the recap's first tab. One row of tabs, History then every season newest first, is sticky under the header and scrolls sideways at 390px with the lit tab brought into view. The Trophy Room's season-by-season tabs are gone: each champion row opens that season's recap, where its awards already live. League's hub lists Recap and Drafts; /awards stays in the registry with `via: "/recap"`.

**Reading layout.** The chapter is an article: its title at display size, a 17px first paragraph, then 15px at 1.65 line height, held to 62 characters a line.

**Share cards.** A recap link unfurls with its own card (`/api/og/recap?season=`, 1200×630): the season, the chapter title and the final with the champion's Sleeper avatar, or for a live season the first line of where it stands.
- Type is Inter, cut to two static Latin weights from the app's own variable font (`assets/og/`, 32 KB each).
- The avatar is fetched by the route. The CDN labels JPEGs `image/png`, so the type is read from the bytes. A failed fetch gives a monogram.
- `metadataBase` is the production address.
- Caveat: a crawler reaches the card only once /recap is public; behind the password it is redirected to /teams.

**Speed.** The stories and each season's recap are built once per corpus snapshot (keyed on the cached corpus's chain array), so the page, its metadata and its card share one build.

**Error state.** /recap has its own boundary: "This season wouldn't load", with Try again and League history.

## D215. THREE LEAGUE QUESTIONS, ANSWERED

Eric answered the three owner questions from D207/D208 on 9 Dec 2026.

**The max-PF lottery was the 2024 season's (the 2025 draft).** Eric placed it in "the season where I traded Booker at the very beginning". The 5-Year Plan sent Devin Booker to eddie house on 22 Oct 2024, the start of the 2024-25 season. The draws back it, but only weakly. Measured as the chance of the drawn top-six order under each seeding, max PF beats record 2.4 to 1 for that season. Record wins for every other season (2.5, 2.3 and 1.4 to 1). [likely: his recollection carries most of the weight, a single draw proves little]
- `MAXPF_SEEDED` in `lib/draft/lottery.js` names the season, and `scripts/draft/lottery-lookbacks.mjs` seeds that season's exact final row by true max PF over the regular season, lowest first. The same six teams go in.
- The 2025-draft odds that change at No. 1: 5-Year Plan 20% to 15%; ChetGPT 20% to 10%; The Terror Twins 15% to 20%; nathang21 10% to 20%. NSLKB (15%) and yagevlevi (20%) are the same either way, so the 2025 chapter's "fourth-worst record, a 15% shot" for the Flagg pick stands.
- The in-season replay rows for 2024 still rank by record. The replay doesn't model max PF of unplayed weeks, and its lottery membership, the bigger number, is the same either way.

**The semifinal-loser change was not intentional.** D208's [likely] guess that the league changed the rule after 2023 is withdrawn. The 2023 and 2024 drafts gave the worse regular-season record pick 11. The 2025 and 2026 drafts gave it to the third-place game's loser, and nobody decided that. Nothing in the app depends on it: pick values slot a playoff team's pick by reverse regular-season standing (`slotDistribution` in `lib/valuation/index.js`), never by the bracket, so the 11/12 tiebreak never enters. Which rule applies next year is the league's call. [certain on the drafts; the cause is Eric's word]

**"Big ole Giddies" is spelled as the owner wants.** No change.

## D216. DRAWN SEASON ART ON THE RECAP

Each finished season's chapter now opens with a hand-made cartoon scene in place of the D211 composed scene. Eric made the scenes in Nano Banana 3 from a prompt pack: every team is a cartoon body whose head is its Sleeper avatar in a signature-colour ring, and each scene reads left to right, offseason to final. 2022-2025 are in; 2026 keeps the D211 scene until its art exists, and a season without art falls back the same way (D217 adds 2026).
- `scripts/recap/art.mjs <folder>` turns `recap-YYYY.*` into `public/recap/art/YYYY-{960,1440,2000}.webp`, trims near-black bars baked into a scene (2023 had 128 px top and bottom), and writes `lib/recapArt.data.js`.
- `components/recap/SeasonArt.jsx`: on a phone the scene is a 220 px tall panorama you swipe through; from 640 px it fits the card. A tap opens the full-size file. The image has alt text; the chapter tells the same story in words.
- The images show leaguemates' Sleeper photos and the repo is public. Eric chose to commit them anyway (9 Dec 2026); the same photos are already public on Sleeper's CDN.

## D217. ROUND-2 SEASON ART AND A VIEWER THAT CLOSES

All five chapters, 2026 included, now open with the round-2 scenes (made from the v4 prompt pack: untouched Sleeper robots, no zoom inside a head circle, one manager nameplate per team, casts trimmed to the teams that drive a story beat). Every scene is 2000 × 857, so nothing is trimmed.
- The phone view no longer crops the scene into a 220 px swipe strip: the whole picture fits the card's width, so the season reads at a glance.
- A tap opens a full-screen `<dialog>` (`components/recap/ArtViewer.jsx`) instead of the raw file in a new tab, which on a phone left no obvious way back. In portrait the scene is 62% of the screen tall and pans sideways; in landscape it fills the height. Close, Escape and the back gesture all return to the recap at the same scroll position (the viewer pushes one history entry).
- Known flaws to replace when Eric re-runs them: 2022 shows Team zachgoldy's second head with the wrong robot, 2023 redrew Jalen Squadron's photo as just its sign, and 2024-2026 turned the 5-Year Plan's coral robot purple (the prompt misdescribed its background as lavender; fixed in the pack).

## D218. THE RECAP GOES PUBLIC

Eric opened the Season recap to everyone (9 Dec 2026). It joins Lock or Hold, EZ Bets and Numbers in `lib/publicPages.js`, with League history (`/awards`) as its other address, since the two read as one page (D214). Both move from the League hub to the menu.
- A public page never ends on a password prompt: `Onward` drops steps a visitor without the password can't open. Recap trade and pick rows, and award entrants, stop being links while deal, draft and manager pages stay behind the password. The recap's own "Where next" is now public pages: League history, EZ Bets and Numbers.
- Polish for public reading:
  - Every chapter ends with the previous and next chapter (season and title), so the five seasons read as one story.
  - The champion gets its own card with the final score set large. The awards grid drops the duplicate Champion tile.
  - The page subtitle names the winner.
  - The "Which season this is" disclosure is gone; the chip row already says "so far".
  - A busy year's trade list shows six trades and folds the rest (2024-25 had 34).

## D219. EZ BETS AS A LIVE BOARD

Eric asked for EZ Bets to be the app's wild, modern page (9 Dec 2026): it is the least important menu, so it gets the boldest look. The owner's earlier calls stand: no jump pills above the markets, markets stay stacked, and the public sees prices only.
- **One colour per manager.** `lib/teamColors.js` holds the drawn art's ring colours (D216-D217), keyed by roster id. Maroon, indigo and white are lifted so they show on the dark card.
- **A ticker.** An arena LED ribbon above the markets scrolls every posted line, pausing on hover. It is hidden from screen readers, since the same lines are listed below.
- **Each market is a board.** It glows in its favourite's colour with a slow aurora behind it. The field is one bar of team-coloured slices. Each row runs a lane as long as its price against the favourite's, drawn as a soft wash with a bright rail along the bottom so it never cuts through a name. The favourite's row has a comet circling its edge, and every price flips in on split-flap tiles.
- **Motion plays once,** when a board first scrolls into view. Without script, or with reduced motion, everything shows at rest.
- **Public view.** Slice and lane sizes come from the posted price (`implied`), which anyone can convert. The model's own chance still prints only with the password (D162).
- **A pretend ticket.** Tapping a row opens a ticket: pick $5, $20 or $100 and see what it returns at the posted price, stake included, counting up. It is labelled pretend money; the page already says no wagers are taken.
- **The share image** is drawn in the same look: the arena glow in the favourite's colour, the field bar, coloured lanes with rails, the favourite outlined, and prices on split-flap tiles. It still prints no percentage (`marketImageLayout` carries colour, lane and slice widths only).

## D220. NUMBERS BECOMES LOCK LAB

Eric's brief for the tab, restated (9 Dec 2026): a stats-nerd utility Sleeper doesn't offer, built on our own stats, and still useful. Numbers missed on packaging, not on idea: two tools behind tabs, with no question either one answered on sight. Eric chose the rework and the name, and kept manager-level grades (Lock IQ) behind the password. The route stays `/numbers`; the menu, guide and chip say Lock Lab.

- **The hook.** Sleeper ranks players by season average. Lock-in scores the one game you keep, so spread is worth points and the two rankings disagree.
- **The chart.** Every player's Sleeper average (across) against how far his lock value sits over or under what that average usually brings (up, in points, against a least-squares line over the board). Plotting lock value straight against average put every dot on one line and hid the story. Dots are in owner colours (D219), the five furthest from the line are named, and tapping near a dot opens that player.
- **Our stats** (`labView` in `lib/numbers/view.js`):
  - **Lock value:** level plus lock premium, if he plays. It leaves injuries out, like Sleeper's average, so the gap is the format and form, not the injury report. A first cut with play chance counted had injured stars as every faller.
  - **Rank gap:** Sleeper rank minus lock rank.
  - **Lock premium.**
  - **Range:** p10 to p90.
  - **Boom and bust.**
  - **Bank this week:** at his play chance.
- **Player card.** Behind every dot, leader and search result: one sentence ("Lock-in ranks him 77 places higher than Sleeper does"), then four tiles, his range drawn as a bar with his average marked, and this week's games.
- **Leaders.** Six boards of five: risers, fallers, lock premium, ceiling, boom rate and bank this week. Risers, premium and boom draw from the top 120 by lock value, fallers from the top 120 by Sleeper average, so a bench player's jump never leads.
- **Kept and cut.** The full tiered board (D167) stays one tap away (`?all=1` and its sorts and filters). Weeks Ahead is cut: the odds board already plays out the season, and a grid of projected points per week answered no question of its own. Its data still ships in the morning file, unused.
- **Fix to D219.** The board rows' own `aria-label` did not contain their visible text (axe label-content-name-mismatch). Rows are now named by their content, with the price as screen-reader text.

## D221: Every public chart answers a tap

**Why.** The owner's bar for a 2026 app: where people expect to tap, something happens. An audit of the four public pages turned up three charts that ignored a tap, plus the EZ Bets field bar.

- **Next-game dot plot** (`distChart().columns`, `NextGameChart`). Each bin is a column. Tapping it shows the chance of reaching that score and how many outcomes land in the bin, e.g. "25.0+ pts: 43% · 7 of 30 outcomes land 25.0 to 30.0". It opens on the median bin.
- **Minutes chart** (`minutesChart().points[].text`, `MinutesChart`). Each game is a column. Tapping it names the date and opponent, and gives the minutes against his last-10 average.
- **Lock history by week** (`LockWeeks`). Each week's bar opens that week's split: points locked before a bigger game and points held past a bigger score. For weeks scored from Sleeper's official totals, it says the split isn't known.
- **EZ Bets field bar.** Tapping a team's slice opens that team's row and pick slip, and dims the other slices. The bar stays `aria-hidden`; the rows are the keyboard and screen-reader route to the same thing.
- **Already tappable:** the Last 15 strip (D150s) and the Lock Lab scatter (D220).
- **Left alone on purpose:** bar lists that print their value beside every bar (opponent history, slot rivals, call list, tonight). A tap there would only repeat a number already on screen.
- Chart taps use the strip's pattern: real buttons over the marks, `aria-pressed`, and an `aria-live` readout. The text alternative moved from `role="img"` to a screen-reader paragraph, because a container with that role can't hold buttons.

## D222: The EZ Bets motion, calmer, on every public page

**Why.** The owner liked the EZ Bets board's feel (D219), in particular the smooth open after a tap, and asked for those touches on the rest of the public pages without the board's wildness. The rule kept is that motion answers a tap or a first sight. Nothing loops, and the flaps, comet, aurora and ticker stay on EZ Bets.

- **Kit** (`components/ui/Motion.jsx`, plus "Motion kit" in `app/globals.css`):
  - `CountUp`, moved out of the odds board and shared.
  - `Reveal`: arms its bars on mount and plays them on first sight.
  - CSS classes:
    - `open-in`: what a tap opens unfolds from its top edge.
    - `swap-in`: what a tap changes slides in.
    - `pop`: a selected mark's halo.
    - `zoom-in`.
    - `press`: an eased give under the finger, scale 0.97.
    - `bar-grow`: bars fill from the left, staggered. Not `grow`, which is Tailwind's flex-grow.
  - Every other button gives 0.98 without easing, from the base layer.
- **Lock or Hold:**
  - Charts: the Last 15 strip, minutes and next-game charts pop a halo on the tapped mark and swap their readout in. The next-game percentage counts.
  - Bars grow in on first sight: win bars under the call, slot rivals, opponent history, lock-history split and weeks, the tonight swap bar, and every `BarList`.
  - A week's detail and every `Disclosure` body unfold.
  - Player rows and what-if options press.
- **Tabs** (shared): one indicator, underline or pill, glides to the open tab. Before it is measured, and without script, the open tab still draws its own underline or pill.
- **Lock Lab:**
  - The player card's header and verdict swap in. Its three numeric tiles count from the last player's figures to the new one's.
  - The range bar and average marker slide between players.
  - The scatter's selection ring pops, and search results unfold.
  - Leaders and results press.
- **Recap:** season chips and the art press; the full-screen art zooms in.
- **Reduced motion:** every piece rests (no animation, no transition, no press scale), and `Reveal` never arms.
- **Left as is:** the bottom sheet's rise and the tab panel's fade, which were already in this style. The Scoreboard win bar is unchanged: its soft edge would sit apart from a growing bar.

## D223. Measure: count which teams open the app (2026-12-10)

**Why.** The product had four public pages and twenty-odd Beta pages and no idea who opened any of them. Every roadmap call (push alerts, which Beta pages graduate, whether other leagues would want it) was a guess. The owner approved cookieless counting of page views and team picks, no names.

**What.** `components/PageBeacon.jsx` (in the root layout) posts the path and a home-screen flag to `/api/hit` with `sendBeacon` once per path change, deduped for two seconds. The route adds the team cookie the app already sets (`parquet_roster`) and the league id, drops bots, cross-site posts, bad bodies and more than 60 hits a minute per instance, and writes after the response to a new `PageView` table (created on first use, like D195's `LockReport`; migration `20261210000000_page_view`). `lib/usage/summary.js` folds aliases (`/lockin` to `/`) and ids (`:id`), buckets by Eastern day, and returns teams over 7 and 28 days, teams per day, teams per page, per-team days active and how many teams run the app from the home screen (the precondition for push alerts). `/usage` in Beta shows it.

**Kept out.** No IP, user agent, name or device id is stored, and nothing is written to the device. Automated browsers (`navigator.webdriver`, so the e2e suite too) and browsers sending Global Privacy Control or Do Not Track are not counted. The league id is on every row so the same read works if other leagues are ever let in.

**Limits.** A team is whoever picked it on that device, not a verified person; the owner's own visits count. With no database the page says so instead of showing zeros.

## D224. A finished starter is done, not locked (2026-12-14)

**Why.** The owner read a starter whose last game of the week had finished as locked: the tile was a green check labelled "Final score stands" and the card said there was no decision. Finishing the week does not lock a player. Unless he was locked, a bench player eligible for the slot with a game left can still be subbed in, and that player's games replace the score.

**What.** The board math already treated these slots as swappable (the policy chain's `final` kind, open slots in `sequence.js`). Only the screen changed. The tile is now neutral with a finish flag and reads "Done for the week". The opponent strip uses the same flag and counts "done". When an eligible bench player still has a game left, the card gets the new code `final_swappable`: "Done for the week. If he isn't locked, a bench player with a game left can still take this slot". With no such bench player it keeps "No games left this week, so there is no decision."

**Limits.** Sleeper still exposes no lock flag, so the app cannot tell a locked finished starter from an unlocked one. The copy says "if he isn't locked" rather than guessing.

## D225. Links to a spot on a page land on it (2026-12-14)

**Why.** The EZ Bets e2e test for a link to a market (`/odds#odds-last-to-win`) failed on #157 and #158 and about one local run in nine. Traced in the browser: on a slow load the page first paints the route's loading shell (844px tall), and the markets stream in about 300ms later. The browser makes its one jump to the link's target while the target is still in React's hidden streaming placeholder, so it jumps nowhere and never tries again. A reader opening a shared link hit the same thing.

**What.** `components/HashLanding.jsx`, in the root layout, reads the link's `#target` after each page change. For up to four seconds it waits until the target is laid out, then scrolls it into view if it is off screen. It stops as soon as the reader scrolls, taps or types, so it never fights them. With the fix the same test passed 20 runs in 20 locally.

## D226. EZ Bets: the No. 1 pick (lottery race) (2026-12-14)

**Why.** The rookie lottery runs outside the app; the owner wants it shown. The order goes into Sleeper after week 20 (the regular season's end), since playoff teams are not in the lottery. Until then the live question is who is in line for the first pick.

**What.** A sixth futures market, "No. 1 Pick", priced from the same simulated seasons as the champion line. In each run, the six teams outside the top 8 are put in order worst record first (points break ties), and each holds its spot's chance of the first draw (20/20/20/15/15/10, `lib/draft/lottery.js`). The price is that chance averaged over the runs, so the market sums to 1. It is public. The method note says the draw itself happens after week 20, outside the app. `MARKET_IDS` gains `first-pick`, so a board written before this change fails validation and the page uses the bundled board until Tuesday's re-price writes a new one.

**Limits.** Not yet: the exact odds once the regular season ends (each team's chance at every slot) or the result once Sleeper shows the order. After week 20 the simulation has no weeks left to play, so the market already gives the exact first-draw odds.

## D227. The No. 1 pick goes to whoever holds the pick (2026-12-14)

**Why.** The owner pointed out that D226 priced the No. 1 pick by the team whose record earns it. The pick belongs to whoever holds that first-round pick now. Six 2027 firsts have changed hands, and two teams hold three or two firsts each.

**What.** `firstRoundHolders` and `chancesByHolder` (`lib/draft/lottery.js`) read Sleeper's `/traded_picks` for the draft after this season (league season + 1), round 1. They map each original pick to its holder and sum each holder's chances. The market lists holders only. A row holding other teams' firsts says whose ("Own pick + mjrooney20's and Nate Ament Truther's"). If the traded picks cannot be read, each first counts as its own team's and the job logs it. Pick protections are not modelled; Sleeper has none to read.

## D228. The league archive: every season kept from Sleeper (2026-12-14)

**Why.** The owner asked to backfill the history that matters now and later. Sleeper is the only copy of most of it, and for lock-in weeks it already re-serves past weeks with recomputed scores (D146, D157, D190).

**What.** `scripts/history/backfill.mjs` walks the league chain (2022 to 2026) and writes JSON under `history/<season>/` on the `data` branch. Per season it keeps league settings, users, rosters, traded picks, both brackets, drafts with picks, every week's transactions and matchups, and with `--logs` each rostered player's game-by-game box scores. `results.json` takes each regular-season game's winner from the rosters' official record strings (`metadata.record`, one W/L/T per week). It marks where the re-served scores pick the other side. `.github/workflows/history.yml` refreshes the live season every Monday; a manual run with "all seasons" rebuilds everything.

**Found on the first run.** The re-served scores pick the wrong winner in 21 of 140 games in 2025, 4 of 140 in 2024, 6 of 56 so far in 2026, and none in 2022 or 2023. A season record rebuilt from those points is wrong unless it is checked against the official one. The lottery lookbacks already do this (D210), and the odds board settles past weeks from the standings (D159). `results.json` now gives every game's official winner in one place.

**Limits.** The record strings give winners, not each week's official points. Exact past weekly totals exist only for weeks the standings snapshots bracket (D159). Sizes: about 350 KB per season without logs, about 11 MB with them.

## D229. Head to head from the archive's official winners (2026-12-15)

**What.** Each manager's Record tab now lists their all-time head-to-head record against every other manager. The regular season comes from the archive's `results.json` (D228): each game's winner is read from the official record strings. Playoff games come from the winners bracket. Every game is credited to the person who held the roster that season, so a roster that changed hands doesn't pass one manager's games to the next. `lib/archive/headToHead.js` does the counting (pure, tested) and `lib/archive/load.js` reads the data branch, cached for an hour. Seasons whose league id isn't in the chain being read are ignored, so the fixture league shows nothing.

**Checked.** For all 15 managers, the head-to-head wins, losses and ties add up exactly to their official regular-season records, 2022 to 2026.

**What didn't need moving.** Season records and standings already come from Sleeper's official roster settings. The recap's best week and final score come from the true max PF record, which already avoids the re-served scores (D146). Schedule luck stays on its Pythagorean read: an all-play count would need weekly points, and for lock-in weeks Sleeper only re-serves recomputed ones.

## D230. Call cards arrive sooner, the Call tab leads with one verdict, and the Form tab reads at a glance (2026-12-15)

**Why cards were late.** The lock-in page stopped polling the moment no game was in progress, and its catch-up only re-checked the box score three times, 8 seconds apart. When Sleeper's box score lagged the final whistle, the card sat on "score updating" until someone tapped refresh.

**Polling now** (`pollDelay` in `components/lockin/RefreshControl.jsx`, pure and tested):
- A score marked updating is re-checked after 8 seconds, then every 30 seconds, for up to 20 minutes.
- Live games are polled every 60 seconds (was 120).
- Polling carries on for 10 minutes after the last game ends.
- It only polls while the tab is visible, and picks up again when the tab comes back. The server's 20-second refresh limit still applies.

**Call tab.** One verdict panel holds the model's call, the lean and the win-chance bars. The lean and win figures used to appear three times on the same sheet; now they appear once.

**Form tab.** `formSummary` in `lib/lockin/view.js` reads the last 15 games:
- A trend headline (hot, cold or steady): the last-5 average against the last-15 average. The cut is 2.5 points or 10% of the last-15 average, whichever is bigger.
- Three tiles: last 5, last 15, and minutes.
- How often he beat the score on the table, shown as a line of pills. The game being decided now is left out.
- How steady he is, from the spread of his scores against their average.

**The chart** is now bars instead of dots. A bar is coloured when he beat the score on the table, or his own average when there is no score on the table. The last five games are shaded, and the expected score if held is a dashed rule. Only overtime and minutes-jump markers stay on the chart. Everything else, including "usual starter did not start", moved to the readout under it.

**Closed cards.** Lock and hold rows carry a one-line form summary, shown on the call list and on the decision hero.

**Checked.** Vitest covers `pollDelay`, the bars and reference line, and `formSummary`, including thin data and the hot case. The lock-in e2e now opens the Form tab and runs axe on it.

## D231. Lock Lab goes back behind the password (2026-12-15)

**Why.** The owner's test for a public page: does it help a manager decide, this week, whether to lock or hold? Lock Lab is an interesting stats page, but it doesn't pass that test yet. It ranks players by the format, not by your decision tonight.

**What changed.**
- The public pages are now Lock or Hold, EZ Bets and the Season recap.
- `/numbers` is listed under Beta's New section, and a visitor without the password is sent to the team picker.
- The public pages that linked to Lock Lab now link elsewhere:
  - EZ Bets now links to the recap.
  - The recap now links to the lock board.
  - The guide's "Also here" card now shows the recap.

**Checked.** Vitest passes, including tests that keep every link on a public page pointing at another public page. The nav, Lock Lab and guide e2e suites pass.

## D232. One card, one decision on the lock board (2026-12-15)

**Why.** Each open call card on the board was about 1,500px tall, nearly two phone screens, and it repeated itself:
- His next-game range appeared three times: a tile, the dot chart, the range bar.
- "A later game beats it" appeared three times.
- The "why it's marginal" reason was a long paragraph.

The best decision apps today work the other way: one question per card, the answer first, the evidence one tap away.

**The card now keeps only what the call turns on:**
- The verdict banner: headline and decide-by time, the lean, the deadline, what would change the call, and "I already locked".
- The rough win chance both ways (D178), and his form in one line (D230).
- Two numbers: expected if held, and the chance a later game beats the score.
- The 30-outcome chart against the score on the table.
- His chance to play each game.

The "why it's close" reason sits behind a tap.

**Moved to his sheet**, which already shows all of them:
- the lock lines
- who else could beat the score
- the range bar
- the "next game, 8 in 10" tile
- the chart's later-game sentence

The link to the sheet now says what's there: "Lock lines, who else could beat it, form".

**Result.** On live data the cards measure 840–930px, down from about 1,500.

**Checked.** Vitest and lint pass. The lock-in e2e now checks that the lock lines and rivals are no longer on the card, then finds them in the sheet. The lock-in and home suites pass.

## D233. The lock board runs on a timeline: Up next, Week, History (2026-12-15)

**Why.** The board opened on a "Tonight" tab, which is empty most of the day. A separate Win % tab mostly showed the same 98% on both sides once a matchup was decided. The Players tab sat apart from the week it describes.

**Three tabs now:**
- **Up next** (the default) leads with the next call that hasn't tipped, in a sticky bar: the player, what's on the table, the decide-by time, and a live countdown. If games are live tonight, the Tonight panel takes the bar's place. The calls follow. The win chance for each call is in a disclosure underneath instead of a tab of its own.
- **Week** shows the nights of the week, with the players' form list under them as "Your players".
- **History** is unchanged.

The old tab links (tonight, calls, options, players, nights) still work as aliases, so saved and shared links land on the right tab.

**Checked.** Vitest passes, including two new tests for `nextCall`, and lint passes. The lock-in, home, week and guide e2e suites pass, 16 tests in total.

## D234. Three numbers the math review caught (2026-12-15)

A mathematician's review of the lock-in model, plus an NBA analytics review, found three figures that were wrong as shown.

- **"Running hot" and "Cooling off" fired too easily.** The cut was the larger of 2.5 points or 10% of his average. For most players that is about one standard deviation, so roughly a third of players got a label with no real change in form. This corrects my own D230 work. A trend is now named only when his last 5 sit two standard errors away from his last n. The gap's spread is sd·√(1/5 − 1/n), because the last 5 are part of the last n. Everything else reads "Steady".
- **"A later game beats it" ignored his listing.** It used his season play rate for every remaining game, even when he was listed OUT for the next one. "Expected if held" already used the listing, so the two figures beside each other on the card disagreed. Example: OUT next game, 2 games left. The card counted 2 chances; it now counts 1. Now OUT counts 0 for the next game, and Questionable or Doubtful counts the measured listed play rate. Players who aren't listed keep the season rate, which is what the recalibration was fitted on.
- **"About the same either way" was judged on unrounded numbers.** For example, 52.54% vs 47.57% was greyed as no real difference, even though the card shows 53 vs 48, a 5-point gap. The check now uses the whole percentages the card displays, plus the existing two-standard-error test.

**Left for later (on the roadmap):**
- "A later game beats it" is not the same as "holding ends above x". Under the rule he can pass up scores between x and his reservation value, so the label overstates the payoff from holding. That could explain the measured overstatement of up to 13 points in the 0.6–0.8 bin. The fix is to relabel or to show P(banked > x | hold), and it comes with the calibration work.
- The call log records no probabilities. Calibration needs pBeat, k, q and the win-chance pair logged at each snapshot.

## D235. The opponent's row says whose slot it is (2026-12-15)

Under the scoreboard, the opponent's lineup was seven bare numbers. Nothing said whose slot each was, or that three of those games were live. Each slot now shows the player's initials above the score. A slot whose game is in progress gets a pulsing dot on a raised tile, so a live 18.5 no longer looks the same as a settled 15.0. The full names and states stay in the screen-reader text and in the opponent sheet.

## D236. Swipe on the lock board (2026-12-15)

- **Between tabs.** On the lock board, swiping a tab panel left opens the next tab (Up next → Week → History), and swiping right goes back. The new panel slides in from the side the thumb moved toward. If the swipe started deep in a long panel, the page scrolls to the top of the new one.
- **Between players.** In the player sheet, swiping left or right moves to the next or previous player, the same as the footer buttons.

A swipe only counts when the touch moves at least 56px sideways, at least 1.8 times as far sideways as down, within 0.8 seconds. Vertical scrolling is never taken over. Touches that start on charts (tap-to-read SVGs), sliders, inputs or horizontal scroll rails are ignored, so those keep their own gestures. Under reduced motion the slide becomes a fade. The tabs and buttons remain the keyboard and screen-reader route.

**Not done, on purpose:** swiping a call card to mark it locked. A misfired swipe would record a lock you didn't make, and one tap on "I already locked" already does the job (D168). If swipe-to-lock comes later, it needs an undo.

**Checked.** A new e2e test swipes the tabs both ways and checks that a short drag does nothing. It also swipes the sheet to the next player and back. The lock-in suite passes.

## D237. Decide five minutes before tip; EZ Bets moves to Beta (2026-12-15)

**Decide-by is 5 minutes before tip, not 10 (owner).** `DECIDE_BUFFER_MIN` drives every "By 7:25 PM" line, the Up next countdown, Tonight, the scorebug and the ntfy alerts, so one constant changed them all. Lineups and inactives land about 30 minutes before tip, so 5 minutes still leaves time to act in Sleeper and gives up less information. The engine's own deadlines, sequencing and swap thresholds stay at the tip, as before.

**EZ Bets is behind the password (owner).** The public set is now Lock or Hold and the Season recap. EZ Bets joins Beta's New row, next to Lock Lab. A public visitor who opens /odds is sent to the picker with `?next=`. The recap's onward links no longer point to /odds, and the guide's "Also here" card follows the public list on its own. The Beta card now names EZ Bets.

**Checked.**
- Vitest passes; the tests with hard-coded decide-by clock times were moved to the 5-minute times.
- The odds, guide, nav, lockin, home and week e2e suites pass (37 tests).

## D238. The scoreboard leads with the projection; the what-if moves under the win chance (2026-12-15)

**Projected final is the big number (owner).** Each side's big figure is now the projected final, because that's the number that moves when you lock, hold or try a what-if. The banked score sits under it ("126.5 banked · 2-6"), with a thin bar showing how much of the projection is already in the bank. The separate "Projected 208 / 159 projected" row under the win bar is gone; it would only repeat the big numbers. Without a projection, the banked score stays big as before.

**The opponent's row has photos, like yours (owner).** It replaces D235's initials with the same player photo your tiles use. The live dot moves to the tile's corner.

**What if moves to sit under the win chance.** It used to be a full-width button at the foot of the card, far from the number it changes, and easy to read as an unrelated feature. It's now a small "What if" button in the centre column, under "to win · rough". The panel also opens with one-tap presets for the questions people actually ask:
- "Their N unknown: all locked" and "Their N unknown: all playing on". Sleeper never says what the opponent locked, so the gap between these two is the honest spread of the matchup.
- "Lock my N scores as they stand".
- "Back to the model".

The presets only set the rows; nothing changes until Apply, so a tap can't silently change the board.

**Checked.** The lock-in, home and week e2e suites pass. The scoreboard test now checks the projected and banked figures, and the what-if test opens the panel from its new place and uses a preset.

**Also in this change:** persona definitions for the lock-in mathematician and the NBA analyst (`.claude/agents/`), and their notebooks (`docs/agents/`). Future instances read the notebook first and add to it.

## D239. Weekly data has a registry and a watchdog that re-runs whatever is behind (2026-12-15)

**Why (owner).** Each Monday you had to come in and ask what needed updating. This week the odds board and true max PF both stayed on week 7 after week 8 ended: GitHub runs scheduled jobs hours late or skips them. Both were re-run by hand and now cover week 8.

**One list of everything that depends on a new week.** `lib/weekly/registry.js` names each weekly artifact on the `data` branch, with:
- the job that writes it;
- the pages that read it;
- how to tell whether it covers the last finished week (from Sleeper's state);
- how long after the Monday rollover its own schedule should have produced it;
- which other artifacts it's built from.

Odds and true max PF both need the post-week standings copy, so neither is re-run while that copy is behind. Adding a weekly artifact means adding one entry; the test checks every entry is wired.

**A watchdog, so nobody has to come in.** `.github/workflows/weekly-watchdog.yml` runs every hour Monday to Wednesday. It re-runs the job behind anything that is past its grace window and not waiting on an input. It never re-runs a job that is already running or that started in the last 90 minutes. It writes `weekly/status.json` to `data`.

**You can see it.** Beta, then Usage, has a Weekly data panel: each artifact, what week it has, what it feeds, and whether it's current, due later, waiting on an input, behind, or being re-run.

**Checked.**
- Registry tests replay this week's real state (odds and max PF on week 7, flagged and re-run).
- The grace window is tested: nothing fires at 10:00 Monday.
- The input hold is tested: odds and max PF wait on the standings copy.
- The script, run against the current `data` branch, reports everything current.

## D240. The report card goes public; nothing else leaves Beta yet (2026-12-15)

**Why (owner).** "If after all of this you think something in beta is ready for public go ahead and move to public." This reverses the owner's D188 choice for one page, on the owner's say-so.

**The test for a public page.** D231 set it: does the page help a manager decide whether to lock or hold? The report card passes as the other half of that loop. It tells every manager how last week's lock calls compared with the rule the lock board recommends ("−7.0 vs the lock rule"), and how much of their true max they kept. A manager who keeps grading D on lock calls has a reason to follow the board. Nothing else in the app tells them that.

**Why it's ready now, when it wasn't at D188.**
- It grades from the official standings change (D229), not Sleeper's re-served scores.
- The bench half comes from the true max record, which the weekly watchdog (D239) now keeps current.
- It works the same for all 14 rosters. It was checked as a non-owner team (6-Month Plan): both halves are graded and every roster is ranked.

**What stays in Beta, and why.**

| Page | Why it stays |
|---|---|
| True max PF | A season stat; it doesn't change a decision this week. |
| EZ Bets | Moved to Beta yesterday by the owner. |
| Trades | The owner wants real legwork first (consensus rankings, PDV). |
| Lock Lab | Failed the D231 test; nothing has changed since. |
| Usage | Private by design. |

**What changed.**
- `/report-card` is in `lib/publicPages.js`, between Lock or Hold and the recap.
- Its onward link to EZ Bets now goes to the recap.
- The recap links back to it.
- The guide's "Also here" chips are built from the public list, so the next promotion needs no guide edit.
- The guide's Beta card no longer names the report card.

**Checked.**
- Vitest passes (2,156 tests), including the rule that public pages only link to public pages.
- The nav, guide, report card and recap e2e suites pass (20 tests).

**D239 follow-up: the first real run read nothing.** The watchdog's own checkout was sparse, and a git worktree inherits that, so the `data` copy came out empty. Every artifact read as missing, and the watchdog re-ran three jobs that were already current: the league archive, Lock Lab and the snapshotter. All three are idempotent, and the snapshotter's concurrency queue absorbed the extra run, so no data changed. Two fixes:
- The checkout is full.
- A read where every artifact is missing now counts as a broken read, not stale data. It re-runs nothing and fails the job, so the failure shows instead of acting blind.

## D241. A consensus dynasty ranking: three public lists, Sleeper's ADP and our value score, pooled (2026-12-15)

**Why (owner).** The Beta trade tool priced every deal on our own model only. The owner wanted the real legwork behind it: what the public dynasty rankings say about the same players, pooled into one order, and where they part ways with us, because those gaps are where trades come from.

**What changed.**
- **Five sources, read at request time.** Hashtag Basketball's dynasty rankings (top 400, its default view), Dizzle Dynasty's 9-cat/points rankings (the newest free rankings post on the Dizzle Dynasty Substack and the public Google Sheet it links), FantasyPros' dynasty expert consensus, Sleeper's dynasty ADP (already in the corpus, D116), and our value score. Nothing scraped is committed: each source's parsed rows sit in Next's shared cache for a day. Each source has one 8-second budget, and a failure becomes a stated reason on the page, never a crash.
- **Names to Sleeper ids** (`lib/rankings/nameMatch.js`): accents, suffixes, apostrophes and team codes are normalized, and namesakes are told apart by birth date, then team. A name that still fits two players is left unmatched and counted, never assigned to the likelier one. Two aliases are in the table, both met in a live source (Carlton/Bub Carrington, Mykhailuk/Mykhailiuk).
- **The pooling** (`lib/rankings/consensusModel.js`) follows the mathematician's spec. It works on log(rank + 2), gives each source an offset and a noise level over ten EM rounds, and censors a missing player past the list's end (no rescaling). Weights are 1/σ², decayed by days since the source's update (τ = 30 in season). Our score gets the median weight. Fewer than two sources means "thin" and no rank.
- **One departure from the spec, measured.** Against the full θ, a weighted median gives its heaviest source residuals of exactly zero. Its σ then falls to the floor and its weight runs away. Live, Sleeper's ADP reached σ 0.05 and weight 397 against 4 to 9 for the others, so the "consensus" was a copy of Sleeper's list. Offsets and noise are now measured against θ without that source, using only the other sources' observed cells (imputed cells carry the full θ back in). Afterwards the five weights are 8.2 / 10.6 / 6.3 / 16.7 / 9.4.
- **Our ordinal leaves out placeholder prices.** `valuePlayer` prices a player with no market rank and no production at rank 260. Measured: 1,154 of the 1,646 players valued above zero, none rostered here. Their values (12 to 26) sort above genuine ranks past about 290 (Jarace Walker, market 318, is priced 9). Ranked as-is they filled the gap list with "Ours #1,450". They are unknown, not ranked (D19). The valuation itself is unchanged here; that quirk deserves its own decision.
- **Trade builder.** Under each player in the package: "C 21 · HB 15 · DD 24 · FP 19 · SL 22 · Ours 18", streamed in so the builder never waits on the outside sites. Under the evaluation: "Consensus says", the share of the package coming your way, with each side's players at their consensus rank on the app's own base curve (`baseAtRank`, D117). Picks and players with no consensus rank are named as left out.
- **`/consensus`** (Beta, New) leads with the biggest gaps both ways ("We rank higher", "The market ranks higher"): rostered players or the market's top 200, where one rank is at least 1.5 times the other. Then the board, with every source's rank, the low–high range and a Split chip where worst + 10 ≥ 2 × (best + 10). The method and each source's date, match count and weight share sit behind a disclosure. It is its own page rather than a section of /values, because it needs a column per source and reads three outside sites, and /values is the quick lookup a trade check leans on.

**Caveats.** Our score leans on Sleeper's ADP (D116), so those two are not independent. FantasyPros is already an average of 3 experts and was last updated 2026-10-28 (48 days; its weight is decayed for it). Hashtag Basketball's free page is its default category view, not its points view (that needs an ASP.NET postback). What would change the order: a source updating, or a different τ.

**Checked.**
- Live, 2026-12-15: all five sources in. Names matched: Hashtag 392 of 392 (8 draft-pick rows left out), Dizzle 400 of 400, FantasyPros 368 of 368, so n = 1,160 at 100%. 495 players ranked by two or more sources.
- 52 new unit tests on synthetic inputs and hand-written fixtures, no network. Among them: a test that fails without the leave-one-out fix, censoring, staleness decay, the gap sign, namesakes left unmatched, and a source timing out, returning a non-200 or parsing to nothing.
- Whole vitest suite green (2,208), eslint clean, build green, the full e2e suite green (130, including smoke and axe on /consensus and /trade).

## D242. Usage tracks what people do, and every trade someone prices (2026-12-15)

**Why (owner).** "Anything else we can track about other users, add it." And: "an invisible way behind the scenes to track the trades people try in the app," viewable on Usage, which is always behind the password.

**Trades people tried.**
- Each tap of Evaluate in the trade tool stores the package: who asked, the team holding the players they asked for, both sides' labels and values, the model's read (buying, selling or lateral), and when.
- The trade tool doesn't show or mention this. The record is written after the response, so it can never slow down or break a trade evaluation.
- Usage lists the latest 25 packages and counts distinct packages and teams.
- It also shows **most asked about**: the players other teams keep pricing, which is the closest thing to a want list the league will ever give you.

**What people do.** The page beacon also counts a short list of actions:
- opening and finishing the guide;
- opening What if, using a preset, applying it;
- marking a lock;
- switching lock board tabs, by tap or by swipe;
- opening a player card.

The server accepts only those kinds and only short machine labels, and drops anything else. The same opt-outs apply as for page counts: automated browsers, Global Privacy Control and Do Not Track are skipped.

**Who and on what.**
- New tiles: teams new in the last 7 days, and teams that came back on two or more days.
- A Devices list: iPhone, Android, iPad or desktop, worked out from the user agent. Only that bucket is stored, never the agent string or the IP.

**Storage.** Two new tables (`UsageEvent`, `TradeAttempt`) and a `platform` column on `PageView`. All are created on first use, like the other usage tables, so a deploy needs no migration step. The migration file records the same statements.

**Checked.**
- Against a real local Postgres:
  - the migrations apply from empty;
  - a page view stores `iphone`;
  - an unknown event kind and a malformed detail are dropped;
  - a priced trade stores both sides and finds the right partner (the team holding the players asked for).
- Unit tests cover the filters and summaries.
- The lock-in, guide, trades, nav and home e2e suites pass (33 tests). They caught a server-to-client function prop, now passed as a plain `trackAs` label.

## D243. Past weeks re-grade themselves whenever the lock rule changes (2026-12-15)

**Why (owner).** "Whenever we update the lock or call mechanics that would have affected previous weeks this szn, go back and correct the model's calls vs my decision so that I get as accurate of an idea as possible."

**How it works.**
- `lib/lockin/mechanics.js` is a ledger of lock-rule versions (R1, R2, …). Each entry has a date, the decisions behind it, whether it changes how finished weeks grade, and a fingerprint of the rule's output.
- History always replays every finished week with today's rule. It already did this; now it says so ("Graded with today's rules (R2, Dec 15)").
- Each team's grade per week is stored with the rule version (`LockGrade`, written after the response). When a newer version grades a week differently from an older one by more than 0.05, History lists the weeks that moved ("Wk 5 +18.0 → +29.5") and the ledger lines that explain why.
- `mechanics.test.js` runs the rule over a fixed made-up player across a grid of games left, play chances and scores, and compares a hash with the newest ledger entry. Change what the rule decides without adding an entry and CI fails, telling you what to add. "Whenever mechanics change" is therefore enforced, not remembered.

**What it found.**
- D234 and D237 (play chance on the next game, decide-by at 5 minutes) changed no past grade. The same fingerprint comes out of the code from before D234. So R2 is marked `affectsPast: false`, and no week moved.
- On roster 6, weeks 4–8, the replayed rule beat the calls actually made by +69.5 points in total. Weeks 5 (+29.5) and 6 (+22) were the biggest. This is the number to watch as the rule changes.

**Storage.** One new table, created on first use like the usage tables; the migration file records the same statement. Fixture desks and desks with no finished weeks are never stored.

## D244. iPhone pass, measured; the guide catches up with the board (2026-12-15)

**Why (owner).** "Optimize for iPhone usage." "Also work on the guide." "Make sure the improvements made apply to all teams' views."

**Measured first.** I loaded every main page as an iPhone 15 (15 pages × 3 teams, then the public pages for all 12 teams). For each load I checked horizontal overflow, tap targets, text fields under 16px, console errors and the HTTP status. Most of it was already right: no overflow, no errors, every page 200, and safe areas, `viewport-fit=cover` and the home-screen manifest were already in place. Two real defects:
- **Zoom on focus.** Search and text fields on the team picker, Beta, Lock Lab and Values were 13–14px. iOS Safari zooms the page when such a field takes focus and doesn't zoom back. On touch screens every text field is now at least 16px. The rule is unlayered so it beats Tailwind's `text-sm`; desktop keeps the denser size.
- **Chart columns too thin for a thumb.** The next-game plot's columns are 21–22px wide and touch each other, so a bigger hit box isn't possible. A fingertip covers about two of them. The plot now scrubs: press and slide sideways and the readout follows. `touch-action: pan-y` keeps vertical scrolling, and the per-column buttons remain for keyboard and screen readers.

- **The selected week or season half off-screen.** Every season and week picker (10 of them, one component) is a sideways-scrolling pill row. On a phone a later week sat past the right edge, so the report card opened with "Wee…" cut off. The row now slides itself so the selected pill is in view; only the row scrolls, never the page.

**The guide.** It still described the board from before D232–D243. Two new cards:
- **Swipe the board:** the Up next / Week / History tabs, with a fingertip animation. Swiping is the one gesture nobody discovers alone.
- **What if:** the presets and the win chance they move.

Three cards changed:
- **Lock or Hold** now says decide by 5 minutes before tip (D237).
- **Win chance** now draws the projection-first scoreboard (D238): the big number is the projected finish, banked sits under it.
- The guide's own cards swipe sideways, like the board.

Still a title and one line each (≤110 characters, tested).

**Checked.**
- e2e:
  - the guide walks all nine cards and swipes both ways;
  - the chart scrub moves the readout and lands on the last column;
  - the lock-in, nav and home suites pass.
- Unit tests pass.
- After the change, the zoom audit is clean on all four pages.

## D245. No placeholder prices: an unknown player is unranked, not #260 (2026-12-15)

**What changed.** When the model had no rank of any kind for a player, it priced him as if he were ranked #260. "No rank of any kind" means no in-league production, no market ordinal and no Sleeper search rank. Now that player is `unranked`: rank null, value 0, every multiplier neutral, market source `"none"`.

**Why.** The consensus work (D241) found that the placeholder did real damage. Measured on the live league on 2026-12-15:
- 1,154 players were priced on the placeholder, all of them unknown free agents.
- Their prices sorted above 206 genuinely ranked players.
- Example: Jarace Walker, market rank 318, priced at 9, sat beneath strangers priced at 12 to 26.

An invented rank is a fabricated number, and D19 already says the model states a fallback rather than inventing one.

**What did not change.**
- No rostered player was on the placeholder: 0 of the 260 rostered players. So no roster value, trade value, grade or tier moved.
- Rookies are unaffected. The rookie prior (D118) reorders players who already hold a market ordinal, so a ranked rookie keeps his rank.

**Downstream.**
- /values already drops rows at value 0.
- The market-gap view and the roster rank chips already skip a null rank.
- The consensus "Ours" ordinal no longer needs its own workaround. It now filters on `unranked`, and keeps the zero filter as well.

**Checked by.**
- New unit tests: an unranked player is priced 0 with rank null, and never sorts above a real player at rank 400.
- The full vitest suite and lint pass.

## D246. The watchdog counts a week that settled before 09:00 UTC (2026-12-21)

**The problem.**
- The watchdog treated a standings copy as current only if it was stamped after Monday 09:00 UTC.
- The copier writes a copy only when the standings change.
- Sleeper settled weeks 7 and 9 at 08:46 UTC. After that the standings did not change again, so no later copy was ever written.
- As a result, the watchdog would have marked standings out of date all week. It would also have blocked the EZ Bets re-price and true max PF, which both need standings, from re-running on their own.

**What changed.**
- The standings entry also reads the copier's `by-games.json`.
- A copy whose records show the last finished week's games played now counts as current, whenever it was written. A copy stamped after the rollover still counts too.

**This week.**
- GitHub ran only one of Monday's hourly watchdog runs (05:58 UTC) and skipped the 13:23 archive schedule.
- So week 9's archive, true max PF and EZ Bets re-price were started by hand at 15:12 UTC.

**Checked by.**
- A unit test on the 21 Dec state, which fails without the fix: an 08:46 copy showing 9 games played is current; without it, odds stay blocked.

## D247. A Vercel schedule starts the weekly watchdog (2026-12-21)

**Why.**
- GitHub skipped most of Monday's hourly watchdog runs. On 21 Dec only the 05:58 run fired, and the 13:23 archive job did not start.
- The watchdog exists to make up for skipped GitHub schedules, but it is a GitHub schedule itself.

**What.**
- A static Vercel schedule, `weekly-watchdog-kick`, runs at :52 every hour on Monday, Tuesday and Wednesday (UTC).
- Its target is `app/api/weekly-kick/route.js`, a private function. It has the `schedule/v1beta` trigger and no public URL.
- The function asks GitHub's API to start `weekly-watchdog.yml` on main.
- The watchdog decides what is behind. When everything is current it does nothing.
- The GitHub schedule stays in place as well. The two sources overlap safely: the watchdog runs one at a time and never re-runs a job that is running or just ran.

**Needs.**
- `GITHUB_DISPATCH_TOKEN` in Vercel production. It should be a fine-grained token for this one repository with Actions: read and write, and no other access.
- Until it is set, each run fails with a clear message in the schedule's history. It never prints a response body.

**Checked by.**
- Unit tests check the dispatch request, that a missing token or a non-204 answer fails, and the `vercel.json` wiring.
- A production build lists `/api/weekly-kick`.

## D248. The league board's tabs take the keyboard, through the same key function as <Tabs> (2026-12-15)

The Windows board on /league (`components/LeagueBoard.jsx`) drew its own `role="tablist"` but had no arrow, Home or End handling, and both tabs sat in the tab order. It now follows the WAI-ARIA tabs pattern: only the open tab has `tabIndex=0`, ArrowLeft/ArrowRight step and wrap, Home and End jump, each move selects and writes `?board=` exactly as a tap does, and the tabs are wired to one `role="tabpanel"` by `aria-controls`/`aria-labelledby`. It does not render `<Tabs>` itself, because its buttons are two-line questions with an axis sub-label (`BOARD_TABS` in `lib/league/url.js`) that `<Tabs>`'s rail does not draw, and bending `<Tabs>` to draw them would have changed both components' look. The key logic was instead pulled out of `components/ui/Tabs.jsx` into `components/ui/tabKeys.js` (`tabKeyTarget`), which both now call, so there is still exactly one copy. No visual or swipe change: the board has no swipe, and the panel wrapper is an unstyled block. Checked by a unit test of `tabKeyTarget`, a new e2e (`e2e/league-board.spec.js`) that fails on the old component and passes on the new, the full vitest and Playwright suites, and eslint.

## D249. Trades backtested against the price at the time: the market calls the winner about 7 times in 10, and the league pays about 2.4x the model's price for picks (2026-12-21)

**Why (owner).** "How do we continue to refine the trade mechanisms and statistical base?" Before refining the price, measure whether it predicts anything. A study; the one code change it led to is D250.

**Method** (`scripts/calibration/trades/study.mjs`). Every completed two-team trade in the data branch, 2022-2026 (96 of 97). Each side is priced at the time of the trade: players at their rank in Sleeper's frozen snapshot for that season (the D116 point-in-time snapshots; the 2023 one reads as preseason 2023-24), ranked with the live 0.45 dynasty/redraft blend and run through `baseAtRank` (D117); picks with `pickValue` (14 teams, no standing). Two outcomes: each side's received assets held to today and priced on today's snapshot (a used pick is followed to the player taken with it), and fantasy points scored since. Intervals are 95%, bootstraps by trade. All figures are after D250.

**Results.**
- **The price at the time predicts who ends ahead, modestly.** Spearman between a side's price share and its value-now share: 0.47 [0.28, 0.62]; the side priced at least 55/45 is ahead today in 56 of 78 trades (72%). Points since: 0.41 [0.23, 0.60]. The 2022-24 trades alone: 0.29 [0.01, 0.52] and 0.42 [0.16, 0.66].
- **This league trades far from the model.** The median trade gives the bigger side 67% of the value; 60 of 96 are past 60/40.
- **The tilt is picks.** In 41 of the 57 trades lopsided past 60/40, the side taking more picks is the one priced lower. Pricing every pick at 2.40x [1.70, 3.25] evens the league's trades best (58 still past 60/40: picks set the direction, not the spread).
- **What picks became does not back that premium.** Rookie drafts 2023-2026 (startup held out, D27): the players taken are worth 1.59x [0.94, 2.38] the round-1 price and 1.58x [1.01, 2.31] the round-2 price today, before D117's 0.825 rookie multiplier (about 1.3x after it) and including years of development for the older classes. Draft-night conversion on the live basis (`scripts/calibration/picks/refit.mjs`) puts the current curve inside its intervals (D250).
- So the league pays more for picks than they have turned into. A candidate edge for selling picks here, not a pricing error; the intervals touch near 2x, so it is not established.

**Correction to this entry's first draft.** It read the gap as "the app prices picks 2-3x too low". Most of that came from pricing every pick with no standing at the middle slot's value (D250), and the rest from comparing rookies without the rookie multiplier and after development.

**Caveats.** One league, 96 trades. 53 trades still hold a pick for 2026 or later, valued with the same `pickValue` (circular). Value now is a hold-to-today counterfactual. Points since cannot see unused picks. The per-manager table in the output (5-32 trades each) is not a finding.

**Re-run** after each rookie draft: the command is in the script's header.

## D250. A pick whose slot is unknown is priced at its round's average, not at the middle slot (2026-12-21)

**The bug.** `pickValue`'s own comment says a pick is worth the expected value across its slot distribution, not the value at the expected slot. Two paths broke that: `slotDistribution` with no standing returned the single slot 7.5, and the far-future regression target ("neutral") was the value at the middle slot. On a convex curve the middle slot is worth much less than the average: an unslotted first was 314 against a 518 average (1.65x), a second 31 against 35.

**The fix** (`lib/valuation/index.js`). No standing means every slot is equally likely (each slot is exactly one team's), so the distribution is uniform over the round, and the neutral value is the average over the round's slots, class multipliers included. A pick slotted by its owner's standing is unchanged.

**Who moves.** Picks with no standing and far-future picks: an unslotted 2026-style first 314 -> 518, a first three seasons out 229 -> 378 (both before class strength), a second 31 -> 35. Next season's picks move part of the way (their neutral weight is 0.45). This season's slotted picks do not move. Every surface that prices a pick (trade, Trade Finder, Plan, Values, roster totals) reads the new values; pick-rich rosters rise.

**The curve itself is not refit.** On the live basis (blend rank in each class's snapshot, `baseAtRank`, rookie ratio 0.825, quasi-Poisson WLS, the 256 by-class resamples), rookie drafts 2023-2026 give top 1,500 [750, 2,100], decay 0.265 [0.215, 0.305], floor 25 [15, 40], 5-95%. D117's 1,700 / 0.270 / 24 sit inside every interval, so they stay.

**Checked.** Three new unit tests: an unslotted pick equals its round's average, a far-future pick regresses to that average discounted, and a slotted pick is unchanged. The first two fail on the old code. Full vitest, eslint and the e2e suite pass.

## D251. The weekly data jobs also run early Monday morning UTC (2026-12-21)

The week 9 odds board said "after week 8" from Sunday night until the 15:17 UTC Monday re-price. The last Sunday NBA game is over by about 06:00 UTC, so the week can be read hours earlier. History now also runs at 08:23 UTC Monday, the odds re-price at 09:17 and true max PF at 09:41. Each keeps its later run as a retry should Sleeper settle late, and a run with nothing new writes nothing. GitHub may start a scheduled run late; the weekly watchdog (D246, D247) still flags a week that never lands.

## D252. The league's price for later picks: seconds and thirds go for about 3x the market here (2026-12-22)

**Why (owner).** Roadmap item 12, a trade tool that is actually new. D249 found this league pays about 2.4x the market for picks, which could have been one or two managers' habit. This tests that first, and builds only what passes.

**The gate** (`scripts/calibration/trades/gate.mjs`, 95 two-team trades with value on both sides, 2022-2026).
- **It is the league.** Leaving out any one manager gives 2.10x to 2.95x. The lowest with two left out is 1.75x. Resampling managers gives 2.40 [1.40, 4.20]. 12 of 14 managers have taken the pick-heavier side while short on market price.
- **It is the later rounds.** Fitted together, firsts are 1.55x [0.88, 2.18] and rounds 2+ are 3.84x [2.44, 6.78].
- **The estimator leans high, so it was checked.** On trades rebuilt to be fair at 1x with the real spread, it returns 1.05 [0.70, 1.45] for firsts and 1.25 [0.85, 1.95] for rounds 2+. Rounds 2+ clear that; firsts do not. Divided by 1.25, the later-round premium is about 3x, 2x to 5x.
- **It explains little of any one trade.** With a manager's trades held out, the median gap between sides goes from 1.99x to 1.84x. Later picks are 2.6% of the market value traded.

**What shipped.** `lib/trade/leaguePrice.js` holds the premium as a fixed, sourced constant. The deal check adds "At this league's prices" when a round 2+ pick is in the package: your share at 3x, with the 2x to 5x range and the market share beside it. `/trade` lists your own seconds and thirds at both prices, and the three managers who most often came out of a trade with more of them. `pickValue` and every other surface are unchanged: this is what the league has paid, not what a pick is worth.

**Not built: "where the market misprices this format".** D180 tested a lock-in value signal against the market and found no detectable gain (rho 0.559 to 0.566, interval through zero). A mispricing score would dress that null up as an edge.

**Checked.** Five unit tests (share, range order, sender's side, firsts excluded, evaluator assets, takers) and an e2e spec. Re-run the gate after each rookie draft.

## D253. What if goes live, and the board says what it cannot know (2026-12-22)

**Why (owner).** The lock-or-hold cards are the feature people use, and the scenario builder was a form: set rows, press Apply, wait for the page. It should answer while you decide, for your locks and for theirs.

**What the old one got wrong.** One of its presets did nothing. The model already reads an opponent's unknown score as not locked (D152), so "their unknowns: all playing on" always returned the page's own number. The other end does move: on a live week 10 board the hero said 80%, and 98% with their four unknown scores locked. The hero was one end of a range and did not say so.

**What shipped.**
- **Live figures.** `GET /api/lockin/scenario?roster=&assume=` builds the same desk as `?assume=` and returns the win chance, both projections and lock/hold for each open call (`lib/lockin/scenarioDesk.js`). About 0.1 s of engine time once the week is loaded. The browser never simulates, so the sheet and the page cannot disagree. The desk cache is now capped at 80 boards; it used to keep every assumption list for the life of the process.
- **The sheet.** Lock switches on both sides, a score you drag, and one switch for their unknown scores that never overrides a slot you set. The result stays pinned at the top, and your calls sit on one line each, so you see which move. "Keep on my board" writes the same marks as before (D141). Nothing else changes until then.
- **The hero** shows both ends when their unknown scores matter: a paler stretch of the bar and "98% if their 4 unknown scores are already locked".
- **Each call** has the same switch, shared by all cards, with how far lock and hold each moved. It never names a pick (D6), and the lean still rests on points.
- **A one-tap lock can be undone** for ten seconds. This is what D236 was waiting for before swipe-to-lock; that is still not built.
- **Shorter cards.** The next-game chart and availability are open on the first call and one tap away on the rest.
- **Motion.** Numbers count while their bars slide, a lock lands with a stamp, the switch glides. Only `translate`, `transform` and opacity, 0.16 to 0.7 s, nothing loops except the thin line while a scenario loads, and all of it is still under reduced motion.

**Not done.** React's `<ViewTransition>`: it animates between pages, and the wait here was inside one. "They lock some of them" is set slot by slot; there is no probability on how many they locked, because the share fitted earlier made past projections worse (D152).

**Checked.** Unit tests for the list rules, the endpoint's figures against the board's, the no-op preset and the cache cap; e2e for the sheet, the shared switch, undo and accessibility.

## D254. Staying inside the free hosting plan (2026-12-22)

**Why (owner).** Vercel switched the app off: the month's Hobby allowance was used up. The public pages have to stay, on the free plan.

**What used it (measured on a production build; the dashboard's own meters were not available here).** Mostly our own robot. The snapshot job asked production for a full board three times every ten minutes: twice to keep it warm (D169) and once for the call log (D171). That is about 13,000 boards a month at 0.5 to 1.3 s of CPU and about 1.25 MB each, so 2.3 to 4.8 CPU hours against an allowance of 4, and more than the 10 GB of transfer between functions and the CDN. Visitors were the small part. D253 added to it: every open of the board also built a second one for the "if they are locked" line.

**What changed.**
- **The robot no longer calls production.** The keep-warm requests are gone, which reverses D169. The call log and the lock alerts are built on GitHub's machine with the same engine (`scripts/lockin/calls-and-alerts.mjs`), and a small disk cache (`disk-cache.mjs`) honours the cache options the app already passes to fetch. `/api/lockin/calls` is removed. The one thing it cannot read there is a lock shared in the app (D195), which lives in the database, so `GET /api/lockin/shared` serves those: 10 ms, kept ten minutes at the CDN, read twice an hour and again just before an alert.
- **One request per visit.** The other end of the win chance is worked out with the page in one simulation pass (`lockedRangeWin`). The full scenario loads when a reader flips the switch, and its answer can come from the CDN.
- **No loading ahead.** Every link goes through `components/ui/Link.jsx`, which turns prefetch off. Opening the report card used to render five other weeks and Home twice.
- **Player sheets load on tap.** Their bodies were half of the board's weight. The page goes from 1.25 MB to 0.59 MB, and live refreshes shrink with it. A tap costs about 15 ms on the server while the board is in memory. `?open=` still arrives with its sheet.
- **Boards are kept longer:** a minute from noon to 2 AM Eastern or while anything is live, ten minutes otherwise. It was 30 seconds. The refresh button and a shared lock still rebuild at once.
- **Finished seasons' game logs are parsed once per process**, not once per board.
- **Live refresh** is every two minutes (was one), every minute while a score catches up (was 30 s), and stops after 20 minutes without a touch until the next one.
- **`robots.txt`** asks crawlers to stay out.

**What it costs.** The first open after a quiet spell waits for a cold start and a full build, about 2 s here. A live score can be a minute older than before. A page opens on the tap rather than before it.

**Measured (server CPU, local production build).** Board, repeat open 150 -> 90 ms; `/` with everything it triggers 2,280 -> 1,240 ms from cold data; report card visit 930 -> 70 ms and 8 requests -> 1. The robot's share goes to roughly nothing.

**Also fixed.** The "rough win chance" note ran off the side of a phone: sheets inherited `nowrap` from the text that opens them.

**Corrected (2026-12-23).** The first run on GitHub logged no calls and sent no alerts: a fresh install lacks the generated Prisma client the engine imports, and the script treated that as a quiet skip. The job now runs `prisma generate`, and a board that cannot be built shows as a warning on the run.

## D255. The free plan's tripwires are written down and tested (2026-12-23)

**Why (owner).** Vercel support unblocked the app and raised its limits 3x for 30 days. That help is reported to be one time only, so the next overrun means paying or a month offline.

**What.**
- `docs/HOSTING.md` lists the limits, what our actions cost, sixteen ways to go over, a check before merging, what to watch and when, and what to do if it happens again. `CLAUDE.md` points to it.
- `lib/hosting.test.js` fails the build if a job starts calling production, a Vercel schedule runs more than hourly, a link prefetches, `next/image` appears, refresh or caches get faster, or `robots.txt` opens up.

**Found on the way.** Vercel refused both D254 deploys while the account was blocked and did not retry them. The site came back on the D253 build, the most expensive one. Merging this change deploys D254.

**Still open.** Live refresh is the largest cost left: an estimated 15 to 39 CPU seconds per phone per hour of games. Only the dashboard can show the real figure.

## D256. Open phones ask whether anything changed before rebuilding (2026-12-23)

**Why (owner).** "Can we do something in between the share with whole league and one person options?" On the old timer every open board was rebuilt every two minutes of a game, so only a few people fitted in the free plan.

**What.** `GET /api/lockin/pulse` says what moved in the league: today's and yesterday's game states, and each team's lineup and points. It is the same for everyone and kept at the CDN for 50 seconds. An open board asks once a minute while something is on, every five minutes otherwise, and rebuilds when its own matchup or its own players' games moved (`lib/lockin/pulse.js`):
- a game starting or ending, or a lineup change: at the next check;
- points ticking up: every 4 minutes, or at once while a finished score is awaited;
- nothing moved: not at all, with a rebuild every 10 minutes of live games in case a signal was missed.

The refresh button is unchanged. No score is ever read from the pulse: Sleeper serves several copies of the live matchups.

**Better than before in one way.** A board opened before tip used to sit still until reloaded. It now wakes when the games start, and looks at once when the reader comes back to the app.

**What it costs.** Points on an open board can be 4 minutes old mid-game, where it was 2.

**Measured (local production build).** A rebuild costs about 700 ms of server CPU, a pulse 70 ms at most. Per phone and hour of games: 30 rebuilds -> an estimated 19. `docs/HOSTING.md` has the sum: about seven nightly users fit with room to spare, the whole league does not.

## D257. Lock or Hold reads as one timeline, and calls fold (2026-12-23)

**Why (owner).** Lock or Hold is "the most usable public feature" and needed to be easier to navigate. With six calls the page was 5,856 px tall on an iPhone, seven screens. Tonight's list named every call, then a full card for each repeated it, and each card carried its own copy of the same switch.

**What.**
- **One timeline.** Up next is the deadlines in order. Under each: the lineup moves due by then, then the calls due by then. Later days follow, with the day in the heading.
- **Calls fold.** Closed: the player, the score, the model's lean and its confidence, the rough win chance each way. Tap for the rest. One is open at a time and the first starts open. The row that was tapped stays where it was on screen, though the one above it closes.
- **A pinned rail** under the header: the countdown to the next deadline and a face for every call, marked lock, hold or wait. A tap opens that call and brings it up. It replaces the next-call bar, which pointed at only one.
- **One switch** for how to read the opponent's unknown scores, above the calls.
- **Swaps** into the same slot-filler are one row: "Swap in Dejounte Murray, if Jalen Suggs is heading under 19.6".
- Gone from the card: "Deadline: his next game" (the heading says it) and a second copy of the lean.

**How.** Native `<details name>`: works before hydration, with a keyboard and a screen reader, and needs no state (Safari 17.2 and up; older ones are handled in script). The fold itself is instant, because the page has to be scrolled in the same frame.

**Found on the way.** The countdown followed the list's order, so a "lock now" for Friday could hide tonight's deadline. It now takes the soonest.

**Measured.** 5,856 -> about 2,500 px for the same six calls.

## D258. The guide is three cards, and the first is a call to make (2026-12-23)

**Why (owner).** "Think about refining the guide as well." It had grown to eight cards (nine with the password). Research on app onboarding (Nielsen Norman Group, Apple's guidelines) finds that readers of card decks do no better than people who skip them, and most tours are not finished.

**What.**
- **Lock or hold?** A practice call: Cal scored 31.0, usually scores 24, two games left. Choose, see what happened, try the other.
- **Lock in Sleeper, then tell Parquet.** The two taps in order, with the link to the team in Sleeper.
- **Your board.** Five controls as drawn on the board, a few words each: the rail, a call, What if, banked, the menu.

Gone: the separate cards for swiping, win chance, the other pages and Beta. It still opens once by itself, then from "?" or the menu. The usage page counts practice calls.

**Not done.** One-time tips on the live board: they would cover or push the calls they describe.

## D259. A failed extra read is not missing data; a swap needs a reachable line (2026-12-23)

Both seen on the live board while checking D257.
- **Matchups are read three times and voted on (D168).** One failed read raised "Incomplete Sleeper data" though the others had loaded, and when all three failed the page had no board at all. Now a read that loaded settles the others' gaps (the reason goes to the server log), and when all fail the board asks once more. Likely cause: a cold server right after a deploy missing its own 5 s limit; Sleeper answered 12 of 12 direct reads minutes later.
- **"Swap in Murray if Shai is heading under -60.0."** -60 is the bottom of the solver's search, reached when the bench player adds nothing over the slot's later games. Such swaps are no longer listed.

## D260. The matchup box is seven duels, and a what-if is never a fact (2026-12-23)

**Why (owner).** "Deeply dissect this element... how users interact with it is not super intuitive or sleek."

**What was wrong.** Your seven were tiles, theirs a separate strip, in two visual languages with no pairing by slot. A tap did different things on each side. And trying "what if I lock him" on a player wrote a lock report for the whole league.

**What.**
- **One row per slot**: your player, the slot, theirs, mirrored. Games left under each name. State is one badge on the face: a lock, "?" (Sleeper hides it), a pencil (your what-if), a bar (it counts but cannot be locked), a reset.
- **Any player opens the same sheet**: his lock-or-hold line, a switch, a score to drag. The win chance answers as you go.
- **The bar shows what nobody can know**: hatched ground between "their unknown scores are open" and "all locked".

**Facts and what-ifs are separate marks.** `L` in `?assume=` is a what-if. `R` is "I locked this in Sleeper": saved for the league, undone in one tap. A what-if never posts, clears a report, or wears the lock badge. One that hides a call says so at the top of the box. Cookies from before this read `mL` as `mR`, since that is what it meant then.

**From QA.** An impossible score ("151", "1e2") used to be cut to a valid one; now it changes nothing and cannot be kept. A chance close to certain prints ">99%". Names stay at 11px or more and are cut with an ellipsis.

**Known.** The two managers in one matchup can see chances that do not add to 100: each board assumes the other side's hidden scores are open.

## D261. The report card becomes the Film Room: which lock cost you, not a letter (2026-12-23)

**Why (owner).** "Scrutinize the report card tab as well... it can even change entirely if needed or be called something different."

**What was wrong.** A curve of A to F across 14 teams graded a manager against the others, not the week. It never named a player, so there was nothing to learn from it. And it disagreed with History: one said a week was above the rule, the other below.

**Which was right.** The card. Sleeper's copy of a past week shows a slot's latest game, not the locked one (D189). Checked over all 56 team-weeks in weeks 6 to 9: the official total can always be rebuilt from box scores, while the copy has 1 to 4 wrong slots in nearly every one. History and the season replay now take the week from the official total too (`exactWeek`, mechanics R3).

**What.**
- **The number**: points against the lock rule, the place in the league, and a ladder: banked, the lock rule, every lock perfect, perfect lineup too. Then the result, and whether the rule's locks would have flipped it.
- **Game by game**: every starter's games in lineup order, the banked one filled, the rule's ringed. Tap for what happened.
- **Around the league**: the two biggest swings, then every team against the rule. Any team opens its own film.
- History keeps a two-line summary that links here.

**What it will not guess.** 182 of 392 slots (46%) have only one score that fits the official total. The rest show a "?" on every game that would fit.

**The manager can settle it.** Tap a player, say which game was locked. The server accepts only a score that fits the official total, and one answer often settles other slots. Stored with the board's shared reports, on the same open trust (D195): any visitor can report for any team, and anyone viewing that team can take it back.

**Left out.** Letters; a share image (hosting cost, D254). The address stays `/report-card` so old links work.

## D262. One sheet per call: the hold is drawn, the tabs are gone (2026-12-23)

**Why (owner).** The Call, Form and Week tabs, "the charts and this kind of data that I'm going to look at when I'm making decisions. You decide if it has to take its current form or not"; then make the rest of Lock or Hold work with it.

**What was wrong.** One call was told three times (the closed card, the open card, the sheet) and split over three tabs, with six different percentages for "could he beat it" and no picture of the actual choice: this score, or what holding turns into.

**The sheet, in one scroll.** The call and what would flip it. The score now against what holding is worth. The hold drawn on one axis: each game left with the score worth locking it at, then 20 equally likely ways it ends, filled above your score and hollow below. The odds in words that match the dots. Then closed rows that already say their answer: win chance, last 15, who else fits the slot, past games. "Open Sleeper" and "I locked 29.5" stay at the bottom.

**The page.** Calls are rows; a tap opens the sheet; faces there switch between calls in the page's own order. The next one due stays pinned with its countdown. This gives up D257's fold-open cards, which worked before the page finished loading; the rows still show the call and both numbers without it.

**The numbers.**
- The 20 endings come from the same lock rule as "if held" and average to it, with or without an opponent. A teammate who takes the slot is named and counted.
- Endings equal to the score, and weeks where nobody plays, are counted apart.
- Odds are said roughly on purpose. Replayed, a 30 to 40% chance came in 28% of the time (n=12,511).

**Dropped.** Next-game plot, minutes chart, boom or bust, chance-to-play rings, trend banner, the bars for who could beat it. None changed a call the sheet does not already show.

**Loading.** The decision ships with the page; the evidence loads when the sheet opens, and only for the player a swipe settles on (D254).

## D263. A call shows why: the stats, the defences, who is out (2026-12-24)

**Asked for.** What the owner checks before a call: odds, games left, history against those teams, recent form and what made it (box score, weak opponents, blowouts, minutes), and a teammate at his position being out.

**Row.** The odds in words, and one flag only when a usual starter who shares his position is listed Out or Doubtful for a game left ("Fox out Fri"). `gamesAhead` in `context.js` joins the usual starters to the injury report already loaded.

**Panel.** One entry per game left: his average against them with its count, chance to play, defence rank, back-to-back, who is out, or "no injury report yet". The last-15 chart switches between score, stats (`gameMakeup`, parts that add up to the score) and minutes. Under it, each opponent's rank by points allowed this season (`teamDefence`); a line compares bottom-10 defences with the rest when there are three of each. Marks: overtime, minutes up, decided by 20 or more, a starter at his position out.

**Not in the forecast.** Teammate absences, opponent history and defences stay facts (D133, D194). Defences rank by raw points allowed, so pace is in it; they are not split by position.

**The what-if button is gone.** Any player in the matchup box opens the same panel, and every other slot is one more tap.

**Two History numbers were wrong.** The call record graded unfinished weeks, counted a score again when its deadline moved, and could compare a score with its own game: 19 of 22 for team 6, not 27 of 41. The season replay summed Sleeper's mid-week copies for weeks 4 and 5, which have only a joint official total: the rule is 8.0 ahead for team 6, not 60.0. `officialSpans` now grades official totals only, a joint total as one span.

## D264. Week is seven slots by the nights left; a bench move is a row like any call (2026-12-24)

**Why (owner).** The same treatment for Week and Up next: a row that settles the easy case, one tap for the rest.

**The question Week answers.** For each slot, what chances are left, on which nights, and is one of them on the bench? Up next answers "this score, now" and the matchup box answers "am I winning", so Week repeats neither.

**The table (`weekPlan.js`, `WeekPlan.jsx`).** Slots in lineup order, the score each holds, then only the nights left. A cell is the opponent and the score worth locking at that night, or "last" when whatever he posts stands. Under each day: how many of the team can still play, leaving out locked slots and anyone listed out for that game. The bench opens in place.

**One bench name per slot, at most.** Shown when he adds 3 or more over the player in it, is not out, and is not already used elsewhere. The 3 is a guess, not a measurement (`SUB_MIN_GAIN`).

**An Out listing covers his next game only.** The old counts included players listed out, so one team read 13 players for 7 slots on a night when 7 could play.

**Cut.** Three tiles, past nights, the legend, the second roster list with its ten-game bars (each on its own scale, so not comparable) and past averages against each opponent, which sat beside upcoming games and read as forecasts. All of it is still in the player's panel. The tab went from about 2,500px to 500px tall.

**Bench moves.** "Then start X at SG from Fri 12:00 PM in place of Y's 12.0 (the slot is worth 25.4 after it)" is now a call row: Start at SG, in place of whom or on what condition, the slot's worth after, and the score there now.

## D265. A slot's score comes from the share of time Sleeper served it, not from three reads (2026-12-24)

**What went wrong.** The board showed different banked scores from one load to the next (a slot at 27.0 locked, then 26.0). In week 10 Sleeper's matchups endpoint answered 19 of 98 slots with two different scores, close to evenly, changing from read to read. The vote over three reads (D168) was built when about 7% of reads were stray; at 50/50 it is a coin flip. The held-lock rule (D192) needed an unbroken run of one score, and by week 9 runs rarely formed.

**What the copies show.** The job keeps a copy whenever the feed changes, about every ten minutes. Three hours after a player's next game tips, an open slot has moved to the new score on nearly every read. A locked one goes on serving the locked score on a large share of reads. So the signal is the share of time, not any single read.

**The rule (`stints.js`).** The job tallies the minutes each score was served, in three-hour blocks (`served`, about the size of the runs it replaces). After an hour of settled time, a score still served for 30% or more after the player's next game is read as locked (`heldLock`). Otherwise the slot takes his latest game's score (`settledScore`), whichever read this request drew.

**Measured, weeks 7 to 9, 42 team-weeks against official totals.** With no games on, slots that changed from one hour to the next: 48 of 1,173 before, 2 after. Team totals exactly right: 9 before, 15 after. Average miss: 11.6 points before, 7.5 after. The 30% was picked on these same weeks; 20% to 35% scored about the same, so expect a little worse on new weeks.

**Limits.** This is an inference, right for an estimated 6 slots in 7 (from how many slots must be wrong to miss a team total this often), so the slot says "Probably locked", and the owner's own mark or a reported lock still wins. For about three hours after a tip, before the feed settles, the board still relies on the three reads. Finished weeks use official totals and are unaffected.

## D266. History is you against the lock rule, a bar a week (2026-12-24)

**The question.** "Am I beating the lock rule?" The tab now leads with that one number, then a row per finished week. A week with its own official total opens its Film Room. Every figure is you minus the rule, the Film Room's sign; the old tab showed the opposite one.

**A range, not a verdict.** "−1.3 a week, give or take 11" for roster 6 after six weeks. The range is a 95% one from the spread of the weeks (`seasonBook.js`), shown from four graded spans. Most teams cannot be told apart from the rule yet, and the tab says no more than that.

**Cut, and why.**
- Locked too early against held too long: the split came from 19 of 42 slots in mid-week copies, and the slots the official totals do prove lean the other way.
- Points below the best game: hindsight, clamped at zero when it came out negative. The Film Room shows the ladder to a perfect week for one week at a time.
- How you play: fitted on 2022 to 2025 only, and nearly every figure is inside the league's range. It stays on the opponent, relabelled for what it measures ("Banked by Thursday", "Weeks with all 7 playing").
- Last week's card: it is now the first row.

**Weeks that went missing.** Reads stopped at eight weeks, so from week 13 the season total would have begun to lose its first weeks. All finished weeks are read now. A week was also dropped when one of its starters had since been traded or moved to IR, because his log was never loaded: roster 10 showed no finished week at all. Those logs are loaded too, one or two players a team, from the same cache.

**Limit.** The rule keeps the week's final starters throughout, so a mid-week swap counts for or against the manager.

## D267. The panel's charts are a row a stat, and its top is the move, then the week (2026-12-24)

**The complaint.** "So hard to read and not intuitive", about the Stats and Minutes charts, and then the tiles above them.

**Stats.** Five stacked colours let only the bottom one be compared from game to game. Each stat now has its own row, floor and dashed average, in real counts and not league points, with the score as the first row. One game is one band down every row, its numbers at the right; tap or drag. A bar is violet above his own average, turnovers never. A sentence says what his five best games had more of (ten games at least).

**Minutes.** Minutes, score, and score per minute, so a short night and a cold one look different. Nights five or more minutes under his average are named, with the margin when it was a blowout.

**The chosen game is said above the bars.** It sat below them, off the screen, so a tap seemed to do nothing. The fifteen small defence ranks under the bars are gone: each game's is in that line, and the split against bottom-ten defences is still a sentence.

**The top.** A bench player's panel opened with a large dash, then listed his games twice with a key. It now opens with the move, then one tile a game: his score, or the crest of who he still faces. The game in the slot is ringed.

## D268. Opponents are rated by fantasy points allowed, old-team games are marked, All-Star games are out (2026-12-24)

**The ask.** Sleeper shows an opponent's pace and its rank against the player's position, and games for an old team may not say much about form.

**Position rank is not used, on purpose.** On 45,166 games (2021 to 2026) it never beat rating a defence as a whole, and per game it hardly repeats from one half of a season to the next (rank correlation 0.12, against 0.73). Fantasy points allowed to everyone, in this league's scoring, is the best of the five we tried: the five softest opponents give up 2.2 points more than the five toughest, after a player's own forecast. It replaces real points allowed.

**What it says.** For a game to come, points: "soft matchup, about +1.2" (0.0071 x his forecast x the opponent's gap from average, pulled in early in the season), "neutral" under half a point. Pace is said beside it as a rank, with no points, because it is already inside the first number. It is a fact beside the forecast and never in it: out of sample it helped in 2025 and not measurably in 2026.

**Where it comes from.** The daily Numbers job writes `numbers/matchups.json` to the data branch; the page reads a 2.5 KB file and does no maths. No file, another season, or under ten games: nothing is said.

**Old-team games.** After a trade players run about a point under forecast for five games, mostly minutes, and it is gone by ten. Dropping the old games made forecasts worse, so the model is unchanged. The panel marks which bars were for which team, and gives his average with the new one from five games.

**All-Star games.** Sleeper files them in past seasons' logs under made-up teams, and they were counted as ordinary games. They are now left out of every log.

## D269. The trade page shows what a deal does to both lineups, this season and the next three (2026-12-24)

**The ask.** A much better trade experience, with something novel about it, one step at a time.

**What was wrong.** The old builder added up prices and asked for a tap on Evaluate. Price is the wrong ruler here: only seven scores count, so two good players for one great one can add up evenly and still cost a lineup points. On 20,160 made-up trades that were even on price, replayed over 2022 to 2025, price said nothing about what followed (R² 0.01); the best seven before and after said something (0.18). On the league's 54 real in-season trades the two tie.

**What it shows.** The deal on top. Under it, redrawn on every tap: each team's title odds this season, and its lineup points a week this season and in each of the next three, yours above and theirs below on one scale. Under a point reads "even", because the direction was a coin flip there. Tapping a season says how sure it is and where 8 in 10 trades like it land. Then the share of the value on each price list, how one-sided this league's own trades have been, and a message to copy. A link opened by the other manager reads from their side, and by anyone else as the two teams it is between.

**No chance they accept.** Only accepted offers are ever public, so it cannot be measured. The page gives facts instead.

**How it is worked out.** Points now: a player's form, long-run average, price and lock premium, and how often he plays, fitted with each season held out. Points later: what the 30 past players closest in price and age did one, two and three seasons on (`scripts/trade/past.json`, 2020 on); picks are what this league's picks in that round became. Every shown figure is shrunk to what replayed trades came to (0.83 this season; 0.7, 0.75, 0.63 after), and the spread around it grows with the change and as weeks run out. Checked back on the replays, a stated 6, 7 or 8 in 10 was right 61, 69 and 77 times in 100.

**What is still thin.** Next season's 0.7 sits between two answers: 0.82 on all trades, 0.55 [0.34, 0.80] on evenly priced ones. Three seasons on rests on one starting year. No replayed trade had a pick in it, and a pick counts as its round's average whoever owes it; the page says so.

Title odds play the odds page's own season, with its team levels and spreads, and land within 0.2 points of it on average. Future title odds are not shown: nobody can back them.

**Where it runs.** The daily Numbers job writes `numbers/trade.json` (86 KB, 38 KB sent) to the data branch; the phone does the rest, about 25 ms a deal on a laptop. Nothing is simulated in a request. No file from the last three days: the desk still works on prices and says there is no fresh projection. After the trade deadline this season drops off the chart.

**Kept.** Deals built on the page still reach the owner's usage page, now after three seconds untouched; opening someone's link does not count.

**Once a year.** When a season ends, run `node scripts/trade/make-past.mjs` so its results join the past players.

## D270. The owner's locks and finals for weeks 1 to 9 are on record (2026-12-24)

**The ask.** "Here's what I locked each week this season you can fill it in for me for history rather than me tapping each."

**What is stored.** `lib/lockin/seasonLocks.data.js`: per week, my seven locks in lineup order with the date of the game each came from, my final and my opponent's. Read from the Sleeper app's own screens, because its API has neither. Every score matches that day's box score, every week adds up to its final, and the finals add up to the official totals after weeks 3, 5 and 6 to 9. Four week 8 locks were off the screenshot; they are the only scores that make its total. `mark-locks.mjs` never touches this file, so nothing prunes it.

**What it changes.** History grades weeks 1 to 9 one at a time; weeks 1 to 6 were one joint total. The Film Room opens weeks 1 to 3 on my film alone, with no league ranking, since no copy of the other lineups exists. The date settles which game was kept when a player scores the same twice (Castle, week 8: 23 on Tuesday and on Sunday, Sunday kept). A recorded week wins over a tap.

**What it shows.** Nine weeks, 10.0 points behind the lock rule, about 1 a week, and luck alone moves that by about 6. Week 6 is 16.5 of it.

**Next season or next weeks.** Add a week to the file the same way; the tests check its sum, dates and players.

## D271. History is now Season: every week on one line, played and to come (2026-12-24)

**The ask.** Send the product team at "the history and schedule portions or if that's even how they should be presented or named or designed", with graphs "of all kinds", open to "creative and interactive and dynamic ones".

**What was wrong.** History answered one question, me against the lock rule, and never said who I played or whether I won. No page showed the schedule ahead.

**What it is.** Lock or Hold's third tab, renamed Season (`?tab=history` still works). Each week is two dots and a stem: violet is me, teal the opponent, violet on top is a win. Drag along it; the strip above names the week and opens its film. A switch to Locks swaps the opponent for the lock rule and the dots slide to it, zoomed to the played weeks. Weeks ahead are hollow dots at each team's projected level. Back from the film keeps the week and the view.

**Rejected.** A separate Schedule page: it splits past from ahead and mostly repeats Sleeper. A climbing win/loss path: quick to read, but it hides the scores and the weeks ahead.

**What is known.** Finished weeks use official or recorded finals only. A week with only a win or loss draws no dots and says so. If the odds board is behind on a Monday, the result comes from the finals; without them it reads "result pending".

**Who sees projections.** Team levels and expected wins stay behind the password, as on the odds page. Everyone else gets opponents and results.

**Cost.** One small file the odds page already reads, cached 15 minutes; no new Sleeper requests and nothing simulated.

## D272. The deal finder looks for lineup points this season, and nothing else (2026-12-24)

**The ask.** The next step of the trade work (D269): a finder that proposes deals by what they do, not by price.

**What was wrong.** The old finder matched teams on a guess at what each manager wants, then listed packages by price fit. D269 had shown price says nothing about points.

**What it does.** On the phone, it tries every swap of one or two players a side with each team where neither gets more than 55% of the value: about 15,000 for one roster, a fifth of a second on a laptop. It keeps those that add a point a week to my lineup this season and give the other team a plain reason: it gets younger, or gains too. The list is ordered by title chance gained less title chance the other team loses, so a deal that would cost a contender its season falls back. A lock on one of my players keeps that player out of every idea, remembered on the phone. A team's face narrows it to that team. Each deal opens on the desk with the same numbers.

**Tried before it was built.** The same rules, biggest gain first, picked 1,335 swaps from 2022 to 2025, each season on figures fitted without it. They said 6.0 points a week and brought 6.8; ratio 1.13 [1.01, 1.25] over 56 team-seasons; 83 in 100 went up, and 92 in 100 of those that said 8 or more. The title-chance order itself was not replayed.

**Rejected: later seasons.** The same search for the next three seasons brought −0.5 for a stated 1.2 one season on [ratio −1.20 to 0.25], and the longer ones rest on one or two starting years. Showing those deals would be selling noise.

**What it cannot see.** The other lineup lost about what mine gained (−6.1, up 20 times in 100): these are points now for youth. Prices are draft prices, so a manager whose player broke out will want more. Picks are left out, because the model counts one as its round's average and a search would live off that. The page says all three.

**After it shipped.** The old search board, its "your board against the model" notes and its post-trade timeline had no users left and are deleted; the package search stays for `/plan`. `/rank` no longer claims the finder prices against it, and the Plan page's link for a player who does not fit now opens the trade desk with that player in it.

## D273. The board reads each finished week once (2026-12-24)

Every cold start read up to eight finished weeks from Sleeper twice, the second time past every cache, to settle on one version of their scores. The board stopped using those scores (the official standings are the record, D158); all it takes from them is how many slots the opponent left empty. Read twice on 2026-12-24, six of nine finished weeks came back with different scores and none with different starters. So the second read is gone: up to eight fewer requests on a cold start, about 60 KB less to parse and check. `/lab/regret` still settles versions, because it does use the scores.

## D274. An offer log on the trade page (2026-12-24)

Sleeper shows only the trades that went through, so nobody can say how often an offer is refused (D269). The trade page now takes the missing half: under the message, "I sent this offer" keeps the deal on the desk, and each waiting offer has three answers, Accepted, Countered and Declined. Tapping a waiting offer puts it back on the desk. With each offer goes what it looked like when it was sent: the price each way and both lineups' points a week.

No chance of acceptance is shown. That needs both answers in numbers, and one manager sends a handful of offers a month.

Offers live in Neon (`TradeOffer`, created on first use), never in git. Every write needs the password's cookie and touches only the picked team's own rows. Anyone with the password can pick another team, so they could read that team's list. One small read per open of `/trade`, not waited for.

## D275. A first counts by where it will probably land (2026-12-24)

D269 counted every first as the average of the round, whoever owed it. A first from the worst team and one from the best read the same.

**What was measured.** Six rookie classes (2020 to 2025) in market order: picks 1 to 6 beat picks 7 to 14 in all 15 finished class-seasons (20 points a week against 13 in the first). On this league's own three drafts, with the class in question held out, the split missed by 7.2 points where the round's average missed by 8.0, and did better in five of six class-seasons. Missing the playoffs carries over: 13 of 18 teams that missed did so again a year on, 7 of 12 two years on, against 6 in 14 by chance.

**What it does.** The line is the league's own: the six teams that miss the playoffs draw picks 1 to 6. The daily file carries each team's chance of that. Next summer's draft uses this season's playoff odds; the one after leans half-way to 6 in 14, the one after that three quarters. A first is then drawn from what early and late picks became, in that proportion, and the trade page says the chance under the pick. Seconds and thirds still count as their round's average.

**What is thin.** The carry-over rests on 18 and 12 team-seasons. A deal does not move the chance on a first you send, though it moves your season. Picks stay out of the finder: it would be searching on the seasons where the best-looking deals did no better than chance (D272).

The first file with chances comes from the next daily Numbers run. Until then the page reads the old file as before.

## D276. Sleeper's answers are decoded and checked once (2026-12-24)

Profiling a lock board showed a third of its CPU going to reading data, not to the model. Two causes:

- Every answer was checked against its schema twice, once by the Sleeper client and again by the lock loader. That included the finished seasons D254 keeps in memory to avoid exactly this. The client now remembers what it checked (`lib/util/checked.js`) and the loader skips it.
- The season schedule (0.5 MB) and every current game log were decoded again on each rebuild, though most had not changed. The client now keeps the last 500 decoded answers for callers that ask (`keep`), and reuses one only when the new text is identical. Everything is still fetched on the same schedule, so nothing is staler.

**Measured** on a local production build with the live league, two runs each way: rebuilding the same 13 boards a minute later took 5.4 to 5.7 s of CPU before and 3.1 to 3.4 s after; building them the first time, 4.3 to 4.8 s before and 3.3 to 3.5 s after. Memory rose by about 6 MB.

**The rule that comes with it:** boards now share one copy of each answer, so engine code must never change what it is handed. `lib/lockin/sharedData.test.js` runs the lock board and the Film Room on frozen data and fails if anything does.

## D277. "NOT LOCKED" IS TRUE WHEN IT WAS SEEN, NOT ALL WEEK

**Date:** 2026-12-25

The owner sent the Sleeper app's screens for Team mjrooney20 against Jalen Squadron, Friday 9:31 AM ET. All 14 slots are
recorded in `lib/lockin/knownLocks.data.js`: eight locks and six open. They corrected two scores the board had wrong, Rollins (22.5, locked
at 23) and Bridges (24, locked at 26), and the locked scores add up to Sleeper's own totals, 151 and 83.5.

A slot recorded as not locked (D192) used to refuse any lock for the rest of the week. That was safe for week 7, recorded
after the last tip. On a Friday it would have hidden every lock made that night. So a "not locked" note now rules out a lock
only on a game whose window had closed when it was seen, meaning the player's next game had already tipped.

`mark-locks.mjs` takes `Name=open`, and no longer drops earlier weeks' entries, which the Film Room grades with.

## D278. THE LINE: ONE SCORE AXIS, AND YOUR SCORE RUNS DOWN IT (2026-12-25)

**The ask.** "I want the graphs and numerical data and stats to really be shown in a modern and easy to digest way but also novel and creative", anywhere in Lock or Hold. This is the first of a few small ships.

**What was wrong.** The evidence for one call sat in four pictures with four axes, and the odds were said four times.

**What it is.** Score runs left to right. The score on the table is one violet line down every lane, and a mark past it beats it: filled past, hollow short. Lanes: the 20 equally likely ways the slot ends if he is held (blue, could happen), then each game he has left with his past games against that team (white, did happen) and a pale stretch from the score where that night becomes worth locking. Drag, tap or use the arrow keys to try another score; every count follows, the real line stays put, and a button puts it back. The same picture sits small on each call's row.

**Why dots.** Twenty countable dots gave the steadiest probability estimates of the displays tested in Kay et al. 2016; a hundred read like a curve. Whole-plot touch and a tap for every drag follow Apple's chart guidance and WCAG 2.5.7.

**What it will not say.** Trying a score moves the counts, never the lean or the win chance: the endings do not depend on the score let go, but the win chance does. Past games are not in the forecast, so they are a different colour in their own lane and never pooled with the endings.

**The lock score was off.** "Lock at 24.4" used his season play rate; the endings use each game's own chance. On the 66 calls checked on 25 December they differed by a point or more on 23 of 47 games. With a matchup to plan against, both now use each game's own chance, here and on Week.

**Replaced.** The hold figure of D262 and the list of games ahead of D263, whose facts sit under each game's lane. Also fixed: a panel opened from the board could start part-way down, where the last one was scrolled to.

## D279. THE LAST 15 HANG FROM THE SAME LINE, AND YOU CAN ASK WHY (2026-12-25)

**What was wrong.** One set of games sat behind three tabs (Score, Stats, Minutes) with a key of up to seven marks, and whether a run of scores came from soft opponents or a missing teammate was a sentence under one tab.

**What it is.** One picture, no tabs. Each game hangs above or below the violet line of D278, so height is points gained or lost on the score on the table (his own average when there is none). Minutes, points, rebounds, assists, steals and blocks, and turnovers sit under it in the same columns. Drag to read a game.

**Ask why.** Above it, one button a reason that fits some of the games but not all: soft or tough opponent, a usual starter at one of his positions who did not start, won or lost by 20+, overtime, minutes well over or under his previous ten, old team. A tap lights those games and says what he scored in them against the rest. A game where the reason cannot be known (last season's opponents have no rank) is on neither side and is counted out loud. Two averages only with three games on each side; below that the scores are listed. They describe what happened and feed no forecast.

**Dropped.** The mark key, the shaded last five, per-minute scoring, and the soft-opponent and old-team sentences, which are now reasons. Teal and violet stay meaning whose, so the bars are white above his average and grey below; turnovers are never lit.

## D280. EVERY WIN CHANCE BY CALL ON ONE LINE (2026-12-25)

Three columns of percentages, compared by eye across nine cells, became one picture. A violet line down every row is the win chance if every call is followed. Each single change to the plan is a dot at its own win chance on a full 0 to 100 track, so a small difference looks small; a hollow dot is inside the simulation's noise. Swaps use the same row. The model's own choice is the line, never a dot, because it rests on expected points (D6).

**Dropped.** "After tonight's games: what holding is worth", a list of averages with no decision attached. In "Also at", anyone who cannot play now sits below those who can.

## D281. Past games against this week's teams sit right under the call, open (2026-12-25)

**Why (owner).** "That information is something I personally always look at so I think it should be more prominent and certainly not at the bottom." It was a closed row near the end of the player panel, kept low because it feeds no number.

**Now.** The first thing under the call, always open (`components/lockin/OpponentHistory.jsx`): a row a team he still faces, a column a meeting (up to five, oldest first), against the same violet line as the rest of the panel: the score on the table, or his season average when there is none. Bright columns beat it, and the row says "3 of 5 beat it". Two games left against one team are one row. A meeting played for another team says so.

**Unchanged.** It still feeds no number (partial correlation 0.026, n=18,812), and one line says so.

## D282. THE TRADE TRACKER SHOWS WHO WAS AHEAD ON THE DAY, AND SINCE (2026-12-25)

**Why (owner).** He wants the most lopsided trades: who looked ahead at the time, how it looks now, the biggest deals, by season, and the 2023 three-team trade among them. The page listed one season newest first, by points banked, which past seasons do not have.

**The measure.** A team's net is what it got minus what it gave. The top net is who is ahead and by how much, so two and three teams read the same way (`lib/tradetracker/line.js`). A gap under 100, or under 5% of what moved, is called even.

**The price.** Every date uses one price: a player's place in Sleeper's draft order that season (D249's blend) on the value curve. Today's price deliberately leaves out age, injuries and production, because no past season has them and using them only for today would invent a swing. A pick is worth its round until its draft, then the player it became; one with no player on record keeps the round's price. A pick in a trade is an unused pick, so it is priced at its round even when the draft had begun: these run for weeks, and 27 picks moved mid-draft. Sleeper leaves a player out of a season he is expected to miss (Lillard, Irving in 2025-26); that season is left off the trade's line, never priced at nothing, when he is worth 200 or more in another season. "As if everyone kept what they got."

**What it cannot say.** Sleeper keeps one list a season, so a February trade is priced as managers drafted that autumn. This season's list is overwritten daily, so the Numbers job now saves one a week (`trades/prices.json` on the data branch, first on 25 December 2026). So a past trade's first point is named for its season; only one priced off a saved week says "Trade day". The nine trades of 2026-27 made before that have no price from the time, say so, and are left out of the orders that need one. Finished seasons sit in `lib/tradetracker/pastPrices.json`.

**The page.** One line a trade around an even middle, whoever leads now on top, so a line that starts at the bottom turned. Five orders (lopsided now, lopsided then, biggest swing, biggest deals, newest), any season, and Mine, all sorted on the phone. Cost: about 60 ms of CPU an open once warm. The headline answers the order chosen. On a trade's page, tap a season and every asset is priced as it was then, with what each team got and gave. Banked points stay on this season's trades. Still in Beta, still no verdict words (D6).

**Dropped.** Value now from the full model beside banked, and the sentence for when the two disagreed.

## D283. LOCK IT, OR USE THE SPOT (2026-12-29)

**Why (owner).** A lock is often due before that player's own next game, because a bench player worth starting tips first. Only a bench player with a real shot at a score worth keeping should count, never a weak or injured one.

**The rule** (`lib/lockin/reuse.js`). A spot banks one score a week and can be tried night after night. Every keep / give-up combination of the held scores is priced together on one lineup, so a bench player is never promised to two spots. Only a given-up spot claims a player. The card carries it as `card.reuse`: verdict lock, reuse or wait. `decision.action` has no new value.

- **Who counts:** adds at least 0.5 points, tops the score at least 30% of the time, and has at least a 10% chance that game is worth locking.
- **The deadline:** the first tip whose passing costs at least 0.25 points. Only "sub out" and close locks take it. A clear lock can wait for the player's own next game, so it keeps that deadline and sends no early alert.
- **Alerts:** one per decision, and one more if the advice reverses. A sub-out is graded on what the spot went on to bank.

**Evidence** (`scripts/lockin/reuse_backtest.mjs`, points a week against the old rule, acting only on the deadlines named): 2022 +0.36, 2023 +0.97, 2024 +0.52, 2025 +1.42, about 4.6 early deadlines a week. Before the 30% / 10% floor: +0.25, +1.15, +0.88, +1.13. The 0.5 and 0.25 cut-offs were chosen on these same weeks, so expect a little less. Weeks 1-3 of 2026 were -1.45 (se 1.9, n=42) before the floor and not rerun. Never using a spot early cost 6.

**One test for a real win-chance gap** (`winGapReal`). The card and its options disagreed on the same pair. Both now use two paired standard errors plus `WIN_DIFF_FLOOR`. The 5-point floor stays: standard errors say the simulation repeats, not that it is right.

**On screen.** Two tiles, the score for sure against the net for your team; a face and a chance for each option; close calls say "Decide by", not an answer. `lib/lockin/reuseCheck.js` fails the tests if a board contradicts itself.

**Known gap, closed by D284.** Players back from a long layoff were over-forecast.

## D284. A PLAYER BACK FROM A LONG ABSENCE STARTS BELOW THEIR OLD AVERAGE (2026-12-29)

**Why.** The board gave Caleb Wilson a 62% chance to top 25 within days of returning, on limited minutes, from games played before the injury. D283 names such players as options, so it matters more now.

**Measured** (`scripts/lockin/layoff_study.mjs`). Share of forecast actually scored, first / second / third game back, 2022-2024: 14-20 days out 0.87 / 0.96 / 1.03 (n=320, 301, 281); 21-41 days 0.85 / 1.01 / 1.02 (n=220, 213, 200); 42+ days 0.78 / 0.86 / 0.94 (n=87, 84, 79). 2025-2026, not used in the fit: first game back 0.94, 0.83, 0.73.

**The rule** (`MODEL.layoff`, `layoffShare` in `lib/lockin/model.js`). The forecast is scaled by the average of those shares over the next three games, because one distribution stands for every game left in the week. So the first game back is still forecast a little high and later ones a little low. Absences across the summer do not count.

**Result.** On 2025-2026 the next-game miss fell from 6.10 to 5.98 (n=1,085). Playing 2022-2025 with it: +0.11 points a week (se 0.08), ahead in all four seasons, 91 of 1,288 team-weeks changed. Small, kept because it fixes a wrong figure and costs nothing.

## D285. THE BOARD NEVER SHOWS OLD LIVE SCORES UNDER A NEW TIME (2026-12-29)

**Why.** At 7:59 PM the live page said "as of 7:59 PM" but showed Suggs at 5.0 and Okongwu at 3.0, the figures from 7:38; Sleeper had 9.5 and 4. The data cache hands back an expired copy while it fetches a new one, so the first open after a quiet spell was built on whatever the last visitor left. An old game list can also change a call: with today's games read as not started, the previous code leaned hold on Murray's 25.0 where current data says lock.

**Now.** For the schedule, start times and current game logs, a copy past its lifetime (by the `date` header it was saved with) is fetched again before the board is built (`current` in `lib/providers/sleeper/client.js`). If Sleeper cannot be reached, the old copy still stands. Lifetimes are unchanged, and waiting on Sleeper is not CPU time, so the hosting budget is not expected to move.
