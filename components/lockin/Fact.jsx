import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/ui";

/** A closed row that already says its answer (D262): the question left, the answer right, the evidence on a tap. */
export function Fact({ label, answer, open = false, children, className, ...rest }) {
  return (
    <details className={cn("group/fact border-t border-border", className)} open={open || undefined} {...rest}>
      <summary className="press flex min-h-13 cursor-pointer list-none items-center gap-3 py-2 focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
        <span className="shrink-0 text-note font-semibold text-ink">{label}</span>
        <span className="min-w-0 flex-1 text-right text-note text-secondary">{answer}</span>
        <ChevronDown size={16} aria-hidden="true" className="disclosure-chevron shrink-0 text-faint group-open/fact:rotate-180" />
      </summary>
      <div className="disclosure-body pb-4 pt-1">{children}</div>
    </details>
  );
}
