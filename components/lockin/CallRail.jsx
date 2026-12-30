"use client";
import { useEffect, useRef } from "react";
import { ArrowLeftRight, Hourglass, Lock } from "lucide-react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { track } from "@/lib/usage/track";
import { cn } from "@/lib/ui";

const RING = { lock: "ring-accent", hold: "ring-info", sub: "ring-info", wait: "ring-warn" };

/**
 * Every call as a face under the sheet's title (D257, moved here by D262), in decide-by order: tap to
 * switch. The glyph and the word say lock, hold, sub or wait; the ring's colour only repeats it.
 */
export function CallRail({ items, current, onPick }) {
  const rail = useRef(null);
  useEffect(() => {
    const el = rail.current?.querySelector('[aria-current="true"]');
    if (el) rail.current.scrollTo({ left: el.offsetLeft - rail.current.clientWidth / 2 + el.offsetWidth / 2 });
  }, [current]);
  return (
    <nav aria-label="Your calls" data-call-rail>
      <ul ref={rail} data-rail className="no-scrollbar relative flex overflow-x-auto px-3 pb-2 pt-1">
        {items.map((r) => {
          const on = current === r.id;
          const Icon = r.lean === "sub" ? ArrowLeftRight : r.lean === "lock" && !r.wait ? Lock : Hourglass;
          return (
            <li key={r.id} className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  onPick(r.id);
                  track("call_rail");
                }}
                aria-current={on ? "true" : undefined}
                className={cn("press flex min-h-14 w-14 flex-col items-center justify-center gap-1 rounded-control", on && "bg-elevated")}
              >
                <span className={cn("relative rounded-full ring-2", RING[r.wait ? "wait" : r.lean] ?? "ring-border-strong")}>
                  <PlayerAvatar name={r.name} team={r.team} playerId={r.id} size="sm" decorative />
                  {r.lean && (
                    <span className={cn("absolute -bottom-1 -right-1.5 flex size-4 items-center justify-center rounded-full bg-bg", r.wait ? "text-warn" : r.lean === "lock" ? "text-accent-text" : "text-info")}>
                      <Icon size={10} strokeWidth={3} aria-hidden="true" />
                    </span>
                  )}
                </span>
                <span className="sr-only">{r.name}: </span>
                <span className={cn("text-micro font-semibold", on ? "text-ink" : "text-secondary")}>{r.wait ? "Wait" : r.lean === "sub" ? "Sub" : r.lean === "lock" ? "Lock" : r.lean === "hold" ? "Hold" : "Decide"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
