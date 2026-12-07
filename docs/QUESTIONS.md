# QUESTIONS.md - Things only Eric can answer

Numbered. None of these block v1 - reasonable defaults were chosen and logged in
DECISIONS.md. This is the decision queue for when Eric is back.

1. **League confirmed on Sleeper.** EZ8 → user_id `882695796544577536`, league
   "NSL Fantasy Hoops", full 5-season chain (2022-2026), `league_id`
   `1347007735815766016`. No a no-API platform fallback needed. ✅ (No action; FYI.)

2. **Which roster is yours?** The app currently identifies "you" by matching
   `owner_id` to the resolved user_id. Confirm your team name/roster_id so the
   home screen "you vs them" framing is right if co-owners exist.

3. **Player headshots.** `NEXT_PUBLIC_USE_PLAYER_PHOTOS` defaults false (monogram
   avatars). NBA/Getty headshots aren't licensed for redistribution. Do you want
   real photos for personal local use only, and should we invest in background
   removal for the monogram fallback? (Deferred per brief.)

4. **Stats source upgrade.** v1 valuation uses Sleeper `search_rank` + age/role.
   Do you want to wire a free external stats API (free tier) for real per-game production to
   sharpen values? It's abstracted behind `StatsProvider`; a drop-in swap.

5. **Scoring is a points league** (pts 0.5, reb 1, ast 1, stl/blk 2, TO -1, 3PM
   0.5, DD +1, TD +2, 40/50-pt bonuses, technical/flagrant -2). The valuation
   weights positional scarcity off this. Confirm these are current for 2026 -
   they're read live from the league object each ingest, so they self-correct.

6. **Anthropic API key.** Set `ANTHROPIC_API_KEY` to enable the conversational
   analyst. Without it the analyst degrades to a deterministic rules summary.
   Which model do you want it on? (Default: latest Sonnet for cost; Opus available.)

7. **Deployment target.** Ready for Vercel. Postgres swap is one env var + one
   schema line. Do you want a hosted Postgres (Vercel Postgres / Neon) provisioned,
   or keep it local SQLite for now?

8. **Notable non-trade decisions.** The ledger auto-prompts on trades. Should it
   also prompt on big waiver claims (FAAB over some threshold) and drops of
   rostered starters? Default: trades + FAAB claims above the league-median bid.

## 9. Lottery odds: flat or weighted by record? (MATERIAL to pick values) - ANSWERED (7 Dec 2026, D208), APPLIED (D212)
Confirmed with Eric: all non-playoff teams are lottery-eligible, then reverse standings
order, champion picks last. With 8 of 14 making the playoffs that means picks 1-6 are
lottery and 7-14 are the playoff teams in reverse order.

What is NOT confirmed is the ODDS. The model currently assumes FLAT odds
(`pick.lotteryWeighting: 0`), which has one consequence worth knowing: under flat odds
every lottery team's first is worth exactly the same, because they all share the same
distribution. Finishing dead last buys you nothing over finishing 9th.

If the lottery is weighted toward the worst record, set `lotteryWeighting` above 0 and
the worst team's first becomes the most valuable pick in the league. This is a real
fork in how rebuilding is valued, so it is worth answering.

**ANSWERED (7 Dec 2026, D208): weighted, and all six slots are drawn.** Eric: all six
lottery teams go into a draft-odds simulator that draws every slot, then the order is
revealed. Chance at No. 1: the three worst records 20% each, the next two 15% each, the
sixth 10%; later slots are drawn from whoever is left. So `lotteryWeighting: 0` (flat) is
wrong. Not yet changed in the model; see D208 for what changing it involves.

## 10. Lock-in is handled for the weekly decision; the valuation model still ignores it
Eric confirmed this is a LOCK-IN league (`game_mode: 1`). Updated 2026-11-16.

**Done:** the weekly bank-or-hold decision now has its own engine, `lib/lockin/`
(D130-D133), built on per-player game logs (one row per team game, DNPs included). The
data gap this item named (per-player games and minutes) is closed for that purpose.

**Still open, for the owner:** should dynasty VALUES reflect lock-in? They do not. The
base curve is now the measured hybrid (D117, `rankDecay: 0.015`, `rankPower: 0.35`);
nothing in it prices games played, availability or depth. Outside evidence says the format
pays for volume: picking the best game from 2, 3 or 4 banks about +14%, +22% and +28%
over a player's average, and 2-game against 4-game weeks differ by about 12% (research
note, 2026-11-16, n=56 game logs). Changing values on that basis needs its own offline
study against this league's banked scores, not a hand-tuned curve.

## 11. Ranking sources and custom rankings (Eric's idea, worth building)
Eric proposed ingesting ranking sources plus letting the user build their OWN ranking,
compare it against consensus, and have the difference feed back into values. The model
is well positioned for this: player value already keys off a single rank input, so a
rank override map is a small change rather than a rewrite. Open questions: which public
sources are acceptable to use, and whether a user ranking should REPLACE consensus or be
blended with it (blending is the more defensible default, with the weight exposed).

## 12. Principals reach the AWARDS page only. Everything else is still roster-keyed. NOT DONE
The manager-succession model (D22) is real and correct where it is wired, and it is wired
in exactly one place: `lib/superlatives/index.ts` and the performance metrics it consumes.
Every other manager-facing surface still keys on roster id, which means the roster that
changed hands between 2024 and 2025 still reads as one continuous manager there:

- **Dossiers** (`lib/dossier`) - one page per roster, so the page for that roster blends
  two people's behaviour.
- **Trade partners** (`ManagerProfile.tradePartners`) - keyed by roster id, so "trading
  with NSLKB" and "trading with kdewitt4" still read as one relationship.
- **The trade web** (`lib/tradegraph`) - nodes are rosters, so the network shows 14 seats,
  not 15 managers.
- **Revealed vs stated strategy** (`lib/strategy`) - scoped to a roster's whole history.

The plumbing for the fix already exists: `deriveManagerProfile(h, rosterId, scope?)` takes
an optional `TenureScope` (owner id, display name, team name, and the set of seasons that
count), and the awards layer already passes one. Threading it through the surfaces above is
mechanical for dossiers and strategy; the trade web and `tradePartners` need partner
identity resolved **per season**, which is the larger piece of work.

Two smaller consequences of the same gap, both deliberate rather than overlooked:
- **"Best Friends Forever" takes current managers only.** A pairing is a relationship
  between two seats, and two principals who shared a seat cannot both be indexed by it.
  Making pairings principal-aware is the per-season partner identity work above.
- **Holding-time spans that cross a handover are dropped**, not attributed to either
  manager. A player acquired in the last season of one tenure and dropped in the first
  season of the next does not resolve, so that hold counts for nobody. Dropping an
  unattributable hold beats crediting it to the wrong person.

Question for Eric: is "who am I actually negotiating with" worth the per-season partner
identity work, or is having the awards page right enough?

## 13. A former manager has no dossier page, so the awards page renders them unlinked. NOT DONE
Dossiers live at `/managers/[rosterId]` and describe the roster's **current** manager, so
a principal who has left the league has nowhere to link to. `AwardEntrant` carries
`isFormer` and a `tenureLabel` (for example "2022-2024") precisely so the UI can render
them as text instead of a broken link, which is what it does today.

The honest options are a principal-scoped dossier route (needs #12 first) or leaving them
unlinked with the tenure label as the explanation. Currently the second.
