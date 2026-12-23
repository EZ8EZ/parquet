"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Hourglass, Lock } from "lucide-react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { track } from "@/lib/usage/track";
import { cn } from "@/lib/ui";
import { Fork } from "./Fork";
import { useScenarios } from "./Scenarios";
import { Countdown, DECIDE_BUFFER_MIN } from "./TonightClock";

const GROUP = "lock-call";

/** Opens a call and keeps the row under the thumb where it was, though the open one above it folds (Safari does not). */
function openHere(details) {
  const top = details.getBoundingClientRect().top;
  details.open = true;
  // browsers without exclusive <details name> (before Safari 17.2)
  for (const d of document.querySelectorAll(`details[name="${GROUP}"][open]`)) if (d !== details) d.open = false;
  window.scrollBy({ top: details.getBoundingClientRect().top - top, behavior: "instant" });
}

/**
 * One call (D257): closed, a two-line answer (who, the score, lock or hold, the win chance each way);
 * open, everything the call turns on. One is open at a time, so the whole night fits in a scroll.
 * Native <details name>: works before hydration, and with a keyboard or a screen reader.
 */
export function CallCard({ id, action, startOpen = false, face, children }) {
  // fixed at mount: a live refresh that changes the lead call must not fold the one being read
  const [initial] = useState(startOpen);
  return (
    <article id={id} className="call-card scroll-mt-34 rounded-card bg-surface" data-call={action ?? "none"}>
      <details name={GROUP} open={initial || undefined} className="group/call">
        <summary
          className="press flex min-h-16 cursor-pointer list-none items-center gap-2.5 rounded-card px-3 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden"
          onClick={(e) => {
            const d = e.currentTarget.parentElement;
            if (d.open) return;
            e.preventDefault();
            openHere(d);
            track("call_open");
          }}
        >
          {face}
          <ChevronDown size={16} aria-hidden="true" className="disclosure-chevron shrink-0 text-muted group-open/call:rotate-180" />
        </summary>
        <div className="disclosure-body px-3.5 pb-3.5">{children}</div>
      </details>
    </article>
  );
}

/** The closed row's win chance, read under the same assumption as the open card. */
export function WinMini({ playerId, win }) {
  const s = useScenarios();
  if (!win) return null;
  const w = (s?.fork === "locked" && s.ifLocked?.calls?.find((c) => c.playerId === playerId)?.win) || win;
  return (
    <span className="figure whitespace-nowrap text-micro text-secondary" data-win-mini>
      <span className="sr-only">Rough win chance: </span>
      <span className="font-semibold text-ink">{w.lockPct}</span> lock · <span className="font-semibold text-ink">{w.holdPct}</span> hold
    </span>
  );
}

/** One switch for every win chance below it: how to read the opponent's scores whose locks the app cannot see (D253). */
export function UnknownSwitch({ className }) {
  const s = useScenarios();
  const n = s?.unknownCount ?? 0;
  if (!n) return null;
  return (
    <div className={cn("flex items-center gap-3", className)} data-unknown-switch>
      <p className="min-w-0 flex-1 text-meta text-secondary">
        Their {n} unknown {n === 1 ? "score is" : "scores are"}
      </p>
      <Fork
        className="w-52 shrink-0"
        label={`Their ${n} unknown ${n === 1 ? "score" : "scores"}`}
        value={s.fork}
        onChange={s.setFork}
        options={[
          { value: "open", label: "Not locked" },
          { value: "locked", label: "All locked" },
        ]}
      />
    </div>
  );
}

/** Where a card lands under the header and the pinned rail, in px. */
const RAIL_BOTTOM = 136;
const RING = { lock: "ring-accent", hold: "ring-info", wait: "ring-warn" };

/**
 * Every call as a face, pinned under the header (D257): the countdown to the next deadline, then the
 * calls in decide-by order. A tap opens that call and brings it up. The glyph and the word say lock,
 * hold or wait; the ring's colour only repeats it.
 */
export function CallRail({ items, next, frozenAt = null }) {
  const [current, setCurrent] = useState(null);
  const rail = useRef(null);
  useEffect(() => {
    const read = () => setCurrent(document.querySelector(`details[name="${GROUP}"][open]`)?.closest("article")?.id ?? null);
    read();
    // toggle does not bubble, so listen on the way down
    document.addEventListener("toggle", read, true);
    return () => document.removeEventListener("toggle", read, true);
  }, []);
  useEffect(() => {
    const el = current && rail.current?.querySelector(`[data-to="${current}"]`);
    if (el) rail.current.scrollTo({ left: el.offsetLeft - rail.current.clientWidth / 2 + el.offsetWidth / 2 });
  }, [current]);
  if (!items.length) return null;
  const jump = (id) => {
    const card = document.getElementById(id);
    const d = card?.querySelector(`details[name="${GROUP}"]`);
    if (!d) return;
    openHere(d);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: window.scrollY + card.getBoundingClientRect().top - RAIL_BOTTOM, behavior: still ? "instant" : "smooth" });
    track("call_rail");
  };
  return (
    <nav
      aria-label="Your calls"
      className="sticky top-[calc(env(safe-area-inset-top)+3.25rem)] z-20 mt-3 flex items-center gap-1 rounded-card bg-elevated/95 py-1.5 pl-3 pr-1 shadow-[var(--shadow-pop)] ring-1 ring-inset ring-border-strong backdrop-blur-md"
      data-call-rail
    >
      {next && (
        <p className="shrink-0 pr-1 text-micro leading-tight text-secondary">
          Next call
          <Countdown at={next} bufferMin={DECIDE_BUFFER_MIN} frozenAt={frozenAt} compact className="block figure text-meta font-bold text-ink" />
        </p>
      )}
      <ul ref={rail} data-rail className="no-scrollbar relative flex min-w-0 flex-1 overflow-x-auto">
        {items.map((r) => {
          const on = current === r.id;
          const Icon = r.lean === "lock" && !r.wait ? Lock : Hourglass;
          const word = r.wait ? "Wait" : r.lean === "lock" ? "Lock" : r.lean === "hold" ? "Hold" : "Decide";
          return (
            <li key={r.id} className="shrink-0">
              <button type="button" data-to={r.id} onClick={() => jump(r.id)} aria-current={on ? "true" : undefined} className={cn("press flex min-h-14 w-13 flex-col items-center justify-center gap-0.5 rounded-control", on && "bg-surface")}>
                <span className={cn("relative rounded-full ring-2", RING[r.wait ? "wait" : r.lean] ?? "ring-border-strong")}>
                  <PlayerAvatar name={r.name} team={r.team} playerId={r.playerId} size="sm" decorative />
                  {r.lean && (
                    <span className={cn("absolute -bottom-1 -right-1.5 flex size-4 items-center justify-center rounded-full bg-bg", r.wait ? "text-warn" : r.lean === "lock" ? "text-accent-text" : "text-info")}>
                      <Icon size={10} strokeWidth={3} aria-hidden="true" />
                    </span>
                  )}
                </span>
                <span className="sr-only">{r.name}: </span>
                <span className={cn("text-micro font-semibold", on ? "text-ink" : "text-secondary")}>{word}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
