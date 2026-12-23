import { ChevronRight } from "lucide-react";
import { SectionHeader } from "@/components/ui";
import Link from "@/components/ui/Link";
import { reviewView } from "@/lib/lockin/review";

/**
 * Last week in two lines (D147, D261): the result and what the lock rule would have banked instead,
 * then the way to the Film Room, where every slot is shown. Left out when no lineup copy was kept.
 */
export function WeekReview({ review }) {
  const v = reviewView(review);
  if (!v) return null;
  return (
    <section aria-labelledby="week-review-title" data-week-review>
      <SectionHeader id="week-review-title" title={`Week ${v.week}`} className="mt-2" />
      <Link href={`/report-card?week=${v.week}`} className="press flex items-center gap-3 rounded-card bg-surface p-3">
        <span className="min-w-0 flex-1">
          {v.result && <span className="figure block text-meta text-secondary">{v.result}</span>}
          <span className="mt-0.5 block text-body font-semibold text-ink">{v.headline}</span>
          {v.flips && <span className="mt-0.5 block text-note text-info">Enough to win, with their score as it was.</span>}
          <span className="mt-1.5 block text-note font-semibold text-accent-text">See every game in the Film Room</span>
        </span>
        <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-faint" />
      </Link>
    </section>
  );
}
