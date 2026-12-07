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
 * traded-picks snapshot: D19 measured that guess and it blamed unrelated hops.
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
    ],
    recordedAt: "2026-12-07",
    // Not recorded, owner unsure (7 Dec 2026): the Terror Twins may have sent NSLKB a 1st they
    // later got back. Sleeper's pick record has seven more unexplained moves among these three
    // rosters (D202); none goes in without an owner's confirmation.
    source:
      "Confirmed by the owner of roster 6 on 7 Dec 2026. Players from the four commissioner moves of 3 Jul 2023 (UTC). The 2023 first-round swap matches Sleeper's traded-picks record, which no recorded trade explains. The Terror Twins moved up: roster 6's pick was No. 3 in the 2023 draft (they took Amen Thompson), roster 7's was No. 5 (EZ8 took Ausar Thompson).",
  },
];
