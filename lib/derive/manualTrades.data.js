/**
 * Trades the league made by hand, written down as the formal record (D202).
 *
 * Sleeper could not run a three-team trade when this league made one, so the
 * commissioner moved each player by hand. Those commissioner rows carry players
 * but never picks, and nothing in Sleeper links the four rows into one deal.
 * This file is the record of what was actually agreed. `applyManualTrades`
 * (manualTrades.js) puts it in place of the commissioner rows, so every trade
 * consumer (awards, the deal ledger, the trade tracker, manager profiles, pick
 * provenance) counts it as one trade, picks included.
 *
 * Each pick leg uses the app's normalized pick shape: `rosterId` is the roster the
 * pick originally belonged to, `previousOwnerId` gave it, `ownerId` got it.
 *
 * Add an entry only with the owners' confirmation. Never infer one from the
 * traded-picks snapshot alone: D19 measured that guess and it blamed unrelated hops.
 * A snapshot reconstruction may be proposed to the owners, as D206's pick legs were.
 */
export const MANUAL_TRADES = [
  {
    // Kept equal to the id coalesce.js already mints, so /deals and /trades links
    // made before this record existed still resolve to the same deal.
    transactionId:
      "coalesced-981392784131178496+981392875004981248+981393045398618112+981396413038772224",
    leagueId: "939559419015180288",
    season: "2023",
    week: 1,
    executedAt: "2023-07-03T00:39:42.434Z",
    // The commissioner rows this trade replaces.
    sourceTransactionIds: [
      "981392784131178496",
      "981392875004981248",
      "981393045398618112",
      "981396413038772224",
    ],
    rosters: {
      // Who held each roster at the time. Team names change; the ids do not.
      6: "EZ8 (5-Year Plan now)",
      7: "aidsnuge (Big ole Giddies then, The Terror Twins now)",
      11: "NSLKB (kdewitt4 holds roster 11 now)",
    },
    players: [
      { playerId: "1648", name: "Devin Booker", from: 11, to: 6 },
      { playerId: "2012", name: "Jordan Poole", from: 6, to: 11 },
      { playerId: "1974", name: "Deandre Ayton", from: 7, to: 11 },
      { playerId: "1081", name: "Klay Thompson", from: 11, to: 7 },
    ],
    picks: [
      { season: "2023", round: 1, rosterId: 6, previousOwnerId: 6, ownerId: 7 },
      { season: "2023", round: 1, rosterId: 7, previousOwnerId: 7, ownerId: 6 },
      // Reconstructed from Sleeper's traded-picks record and confirmed by the owner of roster 6
      // (7 Dec 2026). Each is a hop between these three rosters that the 2022 league's snapshot
      // (frozen before May 2023) lacks, the 2023 league's (frozen after March 2024) holds, and no
      // trade carries. The 3-team deal was the only off-Sleeper deal that season.
      { season: "2024", round: 1, rosterId: 11, previousOwnerId: 7, ownerId: 11 }, // back to TT 6 Sep 2024 (logged); 1.04 Ron Holland
      { season: "2024", round: 1, rosterId: 5, previousOwnerId: 6, ownerId: 11 }, // to TT 6 Sep 2024 (logged); 1.13 Kel'el Ware
      { season: "2024", round: 1, rosterId: 8, previousOwnerId: 7, ownerId: 11 }, // NSLKB used it: 1.11 Nikola Topic
      { season: "2025", round: 1, rosterId: 7, previousOwnerId: 7, ownerId: 11 }, // on to 10, then 3: 1.03 VJ Edgecombe
      { season: "2023", round: 2, rosterId: 11, previousOwnerId: 11, ownerId: 7 }, // TT used it: 2.12 Noah Clowney
      { season: "2025", round: 2, rosterId: 11, previousOwnerId: 11, ownerId: 7 }, // back to NSLKB 15 Dec 2023 (logged)
    ],
    recordedAt: "2026-12-07",
    source:
      "Confirmed by the owner of roster 6 on 7 Dec 2026. Players from the four commissioner moves of 3 Jul 2023 (UTC). The 2023 first-round swap matches Sleeper's traded-picks record, which no recorded trade explains. The Terror Twins moved up: roster 6's pick was No. 3 in the 2023 draft (they took Amen Thompson), roster 7's was No. 5 (EZ8 took Ausar Thompson). The other six pick legs were reconstructed from Sleeper's traded-picks record and confirmed by the same owner on 7 Dec 2026 (D206).",
  },
];
