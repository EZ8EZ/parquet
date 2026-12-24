import { SkeletonLine, SkeletonTabs } from "@/components/ui/Skeleton";

/**
 * The lock board's shape while it loads (D169): the as-of line, the scoreboard with its seven
 * slot rows, the tab bar, the pinned call and three call rows, at the real heights, so the board lands in place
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
          <SkeletonLine className="mt-5 h-2.5 w-full" />
          <div className="mt-8">
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className="flex h-11 items-center gap-2">
                <div className="skeleton size-8 shrink-0 rounded-full" />
                <SkeletonLine className="h-3 w-16" />
                <span className="flex-1" />
                <SkeletonLine className="h-3 w-16" />
                <div className="skeleton size-8 shrink-0 rounded-full" />
              </div>
            ))}
          </div>
        </div>
        <SkeletonTabs count={3} className="mt-4" />
        <div className="skeleton mt-4 h-11 w-full rounded-full" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="mt-2 rounded-card bg-surface p-3">
            <div className="flex min-h-12 items-center gap-3">
              <div className="skeleton size-10 shrink-0 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <SkeletonLine className="h-4 w-2/5" />
                <SkeletonLine className="h-3 w-1/4" />
              </div>
              <SkeletonLine className="h-7 w-12" />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
