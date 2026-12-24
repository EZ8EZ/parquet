# Roadmap: the lock-in companion (ranked 2026-12-15)

The bar for a public page: **does it change whether you lock or hold this week?** If not, it lives in Beta.
Ranked by impact on that decision, then by cost. Status: `now` (being built), `next`, `later`, `blocked` (needs something from the owner).

| # | Item | Why it ranks here | Status |
|---|------|-------------------|--------|
| 1 | **Up next timeline**: Tonight and Calls merge into one feed in deadline order, with a pinned countdown to the next decision. Six tabs become Up next · Week · History. | Tonight sits first and usually says "every decision point tonight has passed". The decision order is the product. | shipped (D233) |
| 2 | **Hero clarity**: label the opponent's slot row, and make the score and win chance easier to scan. | The row of 15.0 / 16.5 / 15.5 under the opponent has no label. | shipped: opponent row (D235); more hero work next |
| 3 | **Win chance only when it matters**: the Win % tab folds into each call. Show the lock/hold pair only when the two differ meaningfully. | When you're up 56, every cell reads 98%. The threshold comes from the math review. | shipped: folded in (D233); threshold judged on shown % (D234) |
| 4 | **Swipe**: swipe a call card to mark "I already locked", swipe between Up next, Week and History, swipe between players in the sheet. | Owner asked for it. Logging a lock becomes one gesture. | shipped: tabs and sheet (D236); swipe-to-lock held back until it has an undo |
| 5 | **Motion**: shipped in D253 (lock stamp, counting numbers with sliding bars, undo). Left: flip digits when a banked score lands, and swipe-to-lock now that undo exists. | Reuses the EZ Bets flip kit (D222). | next |
| 6 | **History absorbs Report card and Week by week**: "the model's rule vs your calls" leads, and a one-line result appears on the board when the week closes. | Three pages tell one story. The model-vs-you number is the app's strongest hook. | next |
| 7 | **Terminal mode** (toggle): a dense, monospace "Bloomberg terminal" for lock-in. Every slot, every live number, deadlines, form and win chance in one grid. | Owner asked to see it. Spec from the NBA analytics review. | next |
| 8 | **Basketball signals the card is missing**: back-to-backs and rest, minutes and role changes, blowout risk, injury-report timing. | From the NBA analytics review. These change calls more than another chart would. | next |
| 9 | **Calibration**: are the win chances and "a later game beats it" honest? Binned against the logged calls. | Trust in the call is what the app is selling. Method from the math review. | later |
| 10 | **Pickups**: free agents ranked by what they would bank from the games left this week, against your weakest bench option. | The part of Lock Lab that passes the bar, pointed at a real weekly decision. | later |
| 11 | **Consensus dynasty rankings**: public rankings plus our own value score, merged into one rank and a "where we disagree" score. | The foundation for a better trade tool. Sources and their terms of use come first. | shipped (D241) |
| 12 | **A trade tool that is actually new**: lock-in format value against consensus, i.e. players the market misprices for this format. | Trade calculators already exist. Format value is something they can't offer. Built on 11. | shipped (D269, D272): what a deal does to both lineups, and a finder that searches on it. Offer log (D274) and firsts by who owes them (D275) shipped. Next: a starter quiz |
| 13 | **Deadline alerts for every manager**: web push, opt-in. | Today only the owner gets ntfy alerts (D-ntfy). A notification at decision time is the companion. | later |
| 14 | **Win chance across the week**: a line in the hero, like a live game's win-probability curve. | Needs win-chance snapshots stored through the week. Check storage first. | later |
| 15 | **Beta cleanup**: fold Max PF into History, and keep the dynasty pages (Team, Plan, Trade, Values, Partners) intact but grouped. | Fewer rows, the same tools. | later |
| 16 | **Lock Lab rebuilt to the bar**, or folded into Pickups. | Back in Beta since D231. | later |
| 17 | **Lock board speed**: first paint and payload on a phone at night. | Speed is part of the product. | later |
