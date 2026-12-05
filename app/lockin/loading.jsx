import { BoardSkeleton } from "@/components/lockin/BoardSkeleton";

/** D169: the board's shape while the desk loads (a cold start can take seconds), not a blank screen. */
export default function Loading() {
  return <BoardSkeleton />;
}
