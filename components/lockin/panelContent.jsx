import { displayTz } from "@/lib/lockin/time";
import { PlayerPanel } from "./PlayerDetail";

/** One player's sheet body from a built board, or null when he is not on it. */
export function panelContent(desk, playerId, methodHref) {
  const card = (desk?.cards || []).find((c) => c.playerId === playerId);
  if (!card) return null;
  const tipAt = (desk.tonight?.players || []).find((p) => p.playerId === playerId)?.tip ?? null;
  return <PlayerPanel card={card} today={desk.today} record={desk.leanRecord} methodHref={methodHref} winProb={desk.winProb ?? null} tz={displayTz(desk)} nowMs={Date.parse(desk.generatedAt)} tipAt={tipAt} />;
}
