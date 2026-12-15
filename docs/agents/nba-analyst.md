# NBA analyst's notebook (lock-in signals and the terminal)

Working notes for the veteran NBA analytics reviewer. Read this first, append to it, and tie each item to code and to the decision that acted on it. Tags: [certain] / [likely] / [guessing].

## Review 1, 2026-12-15

### Fixed
- **D234: the form trend fired on noise** [certain]. The old cut, max(2.5, 10%), was about 1 SD and flagged roughly a third of players. A trend now needs z ≥ 2, where z = diff / (sd·√(1/5 − 1/n)) (`lib/lockin/view.js` `formSummary`).

### Missing signals (ranked)
1. **Role or minutes change.**
   - Minutes over the last 3 games vs the prior 10, plus starts.
   - Points per minute, kept separate from minutes.
   - Split the form read the same way: "minutes up" and "more efficient" mean different things for holding.
2. **A teammate out or returning tonight.** Combine `usualStarters` with `lib/injury/officialReport.js`. A usage bump for the remaining starters is the biggest single-night swing.
3. **Injury-report timing vs decide-by.** Questionable players often resolve after the decide-by time (now 5 minutes before tip, D237). Show when the report is due beside the call.
4. **Blowout risk and implied team total**, from ESPN scoreboard odds (spread, total). A large spread caps a starter's minutes.
5. **Back-to-back and 3-in-4 tags**, plus his own record of sitting the second night of a back-to-back.

### Misleading on the card today
- The form strip drops DNPs, and its minutes include blowouts. Say so, or show DNPs as gaps.
- "If he plays" chances should sit next to the unconditional chance.
- A "Steadiness" label from 15 games is noisy. Show the range, not a verdict.
- Opponent history: collapse it and show n.

### Terminal mode spec (roadmap #7)
- **P1 status line:** `WK8 D4/7 WP58% MRG+12.4 RPT17:30 19:42ET`
- **P2 slot blotter, phone width (about 52 characters):** SL, PLAYER, S, X, EH, Δ, PB, K, PP, BY, ACT.
- **Desktop adds:** WPL/WPH/ΔWP, MIN3/10, ROLE, B2B, TM, SPRD, ITT, INJ, OPP, RIV.
- **Panels:** P3 tonight tape, P4 opponent blotter, P5 alert log, P6 sparklines.
- **Keys:** j/k to move, Enter to open, m to mark. Monospace 11px.

### Trade angle: Playoff Draw Value (PDV)
PDV = Σ over fantasy-playoff weeks of [slotWeight(dist, p_play, k_w) − slotWeight(dist, p_play, k̄)].

- Lock-in rewards players with more games in playoff weeks and a fat right tail. A player's dynasty consensus rank prices neither.
- Pair it with a roster-aware ΔP(win) over the playoff weeks.
- Backtest on 2025 before showing it.
