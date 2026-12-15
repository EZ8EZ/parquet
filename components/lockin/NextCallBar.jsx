import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/ui";
import { Countdown, DECIDE_BUFFER_MIN, Deadline } from "./TonightClock";

/**
 * Up next's pinned bar (D233): the next call still to make, its decide-by time and a
 * ticking countdown, like a live activity. Sticks under the header while the feed scrolls;
 * a tap jumps to that call's card. `n` is nextCall() output.
 */
export function NextCallBar({ n, tz, frozenAt = null, nowMs = null }) {
  if (!n) return null;
  return (
    <a
      href={`#lk-${n.playerId}`}
      className={cn(
        "sticky top-[calc(env(safe-area-inset-top)+3.5rem)] z-20 mt-3 flex min-h-14 items-center gap-3 rounded-card bg-elevated/90 px-3.5 py-2.5 shadow-[var(--shadow-pop)] ring-1 ring-inset backdrop-blur-md",
        n.urgent ? "ring-warn" : "ring-accent-edge",
      )}
      data-next-call
    >
      <span className="relative flex size-2.5 shrink-0" aria-hidden="true">
        <span className={cn("absolute inline-flex size-full rounded-full opacity-60 motion-safe:animate-ping", n.urgent ? "bg-warn" : "bg-accent")} />
        <span className={cn("relative inline-flex size-2.5 rounded-full", n.urgent ? "bg-warn" : "bg-accent")} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-micro text-secondary">Next call · {n.label}</span>
        <Deadline at={n.deadline} tz={tz} capitalize nowMs={nowMs} className="block text-note font-semibold text-ink" />
      </span>
      <Countdown at={n.deadline} bufferMin={DECIDE_BUFFER_MIN} frozenAt={frozenAt} pill compact />
      <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted" />
    </a>
  );
}
