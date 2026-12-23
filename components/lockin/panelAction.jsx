"use server";
import { z } from "zod";
import { getLeagueHistory } from "@/lib/history";
import { loadLockDesk } from "@/lib/lockin/source";
import { panelContent } from "./panelContent";

const Ask = z.object({
  rosterId: z.number().int().min(1).max(99),
  playerId: z.string().regex(/^\w{1,12}$/),
  assume: z.string().max(200).nullish(),
  replay: z.string().max(60).nullish(),
  // our own page only: this becomes a link in the sheet
  methodHref: z.string().max(400).regex(/^\/(?!\/)/),
});

/**
 * D254: one player's sheet, rendered when it is first opened. Reads the same board the page was drawn
 * from (one process keeps it), so this is a small render. Every team's board is already public, and
 * nothing is written. null when the player is not on that board or the request is malformed.
 */
export async function loadPlayerPanel(input) {
  const q = Ask.safeParse(input);
  if (!q.success) return null;
  const { rosterId, playerId, assume, replay, methodHref } = q.data;
  const h = await getLeagueHistory();
  if (!h.rostersById.has(rosterId)) return null;
  const desk = await loadLockDesk({ rosterId, players: h.players, replay: replay ?? null, assumeParam: assume ?? null });
  return panelContent(desk, playerId, methodHref);
}
