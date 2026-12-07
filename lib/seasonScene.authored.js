/**
 * THE SCENE BESIDE EACH NARRATED CHAPTER (D211). The final draws itself from the record; this names
 * the one move each chapter turns on. A scene shows only with its chapter (lib/seasonStory.js
 * narrated), so it can't outlive the story it illustrates.
 *  - trade: a transaction id; the sides and what each received come from the record.
 *  - first-pick: that season's rookie draft No. 1; the odds come from the lottery table (D210).
 */
export const AUTHORED_SCENES = {
  2022: { move: { kind: "trade", transactionId: "928108772956971008", caption: "February 5 · All in" } },
  2023: {
    move: {
      kind: "trade",
      transactionId: "coalesced-981392784131178496+981392875004981248+981393045398618112+981396413038772224",
      caption: "July 3 · Built by hand",
    },
  },
  2024: { move: { kind: "first-pick", caption: "The lottery · No cell service", note: "Autopick" } },
  2025: { move: { kind: "first-pick", caption: "The lottery · The jump" } },
};
