/**
 * A cold read fetches three public ranking pages (an 8-second budget each, read in
 * parallel); after that they are kept for a day.
 */
import { LoadingPage } from "@/components/PageSkeleton";
export default function Loading() {
  return <LoadingPage layout="cards" cards={3} kicker="w-24" title="w-1/2" />;
}
