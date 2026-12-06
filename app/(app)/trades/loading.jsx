/**
 * A cold read takes each finished week's starters and the game logs of the teams that traded
 * (about 120 requests, a second or two); after that finished weeks are kept for a day.
 */
import { LoadingPage } from "@/components/PageSkeleton";
export default function Loading() {
  return <LoadingPage layout="cards" cards={3} kicker="w-24" title="w-1/2" />;
}
