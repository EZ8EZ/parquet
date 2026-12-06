/**
 * A cold week reads every starter's game logs (about 300 requests, a few seconds); after that it
 * is kept for ten minutes. Quiet skeleton, no spinner.
 */
import { LoadingPage } from "@/components/PageSkeleton";
export default function Loading() {
  return <LoadingPage layout="cards" cards={3} kicker="w-20" title="w-1/2" />;
}
