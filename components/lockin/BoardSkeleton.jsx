import { SkeletonLine, SkeletonTabs } from "@/components/ui/Skeleton";

/**
 * The lock board's shape while it loads (D169): the as-of line, the scoreboard with its seven
 * slot tiles, the tab bar and two call cards, at the real heights, so the board lands in place
 * instead of a blank screen. One polite status line reaches assistive tech; the rest is hidden.
 */
export function BoardSkeleton() {
  return (
    <>
      <p role="status" className="sr-only">
        Loading your lock board
      </p>
      <div aria-hidden="true">
        <SkeletonLine className="mb-2 h-3 w-40" />
        <div className="rounded-card bg-surface p-3.5">
          <div className="flex items-end justify-between">
            <div className="space-y-2">
              <SkeletonLine className="h-3 w-16" />
              <SkeletonLine className="h-8 w-20" />
            </div>
            <SkeletonLine className="h-10 w-16" />
            <div className="flex flex-col items-end space-y-2">
              <SkeletonLine className="h-3 w-16" />
              <SkeletonLine className="h-8 w-20" />
            </div>
          </div>
          <div className="mt-4 grid grid-cols-7 gap-1.5">
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className="flex flex-col items-center gap-1">
                <SkeletonLine className="h-3 w-6" />
                <div className="skeleton h-[58px] w-full rounded-control" />
              </div>
            ))}
          </div>
        </div>
        <SkeletonTabs count={5} className="mt-4" />
        {[0, 1].map((i) => (
          <div key={i} className="mt-3 space-y-3 rounded-card bg-surface p-3.5">
            <div className="flex items-center gap-3">
              <div className="skeleton size-10 shrink-0 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <SkeletonLine className="h-4 w-2/5" />
                <SkeletonLine className="h-3 w-1/4" />
              </div>
              <SkeletonLine className="h-7 w-12" />
            </div>
            <div className="skeleton h-24 w-full rounded-control" />
          </div>
        ))}
      </div>
    </>
  );
}
