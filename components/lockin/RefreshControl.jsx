"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, RefreshCw } from "lucide-react";
import { cn } from "@/lib/ui";
import { refreshLockDesk } from "@/lib/lockin/refresh";
import { CHECK_MS, QUIET_CHECK_MS, pulseKey, refreshDue } from "@/lib/lockin/pulse";

/** After the last game goes final (or the last score catches up), keep checking closely this long. */
export const GRACE_MS = 10 * 60_000;
/** With no touch, key or scroll for this long, automatic checks wait for the reader (D254). */
export const IDLE_MS = 20 * 60_000;
/** A score stuck "updating" longer than this stops driving refreshes (Sleeper never caught up). */
export const UPDATING_CAP_MS = 20 * 60_000;
/** A passed deadline changes the calls with no change in the league: the board is read again once, this long after it. */
export const AFTER_DEADLINE_MS = 75_000;
/** The first look at the pulse after a board lands: what every later look is compared with. */
const FIRST_CHECK_MS = 2_000;

/** How long until the next look at the pulse (D256). */
export function checkDelay({ live, updating, hotUntil = 0, now = Date.now(), first = false }) {
  if (first) return FIRST_CHECK_MS;
  return live || updating || now < hotUntil ? CHECK_MS : QUIET_CHECK_MS;
}

async function readPulse() {
  try {
    const r = await fetch("/api/lockin/pulse");
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

/**
 * Refresh: one round button in the board's top bar, carrying the "as of" time and the
 * board's zone ("4:55 PM ET", the one place the zone is named; lib/lockin/time.js).
 * One tap expires tonight's data (server action, rate-limited to once per roster per
 * 20 s) and re-renders; when the new board lands, a short note says what changed
 * ("Updated 5:12 PM ET · win chance 27% → 31%"), announced politely. On its own it
 * only asks the league's small shared pulse whether anything moved (D256), tab visible and reader
 * present, and rebuilds the board when this matchup did (`watch`, lib/lockin/pulse.js).
 */
export const REFRESH_EVENT = "parquet:refresh";
export const REFRESH_STATE_EVENT = "parquet:refresh-state";

/** The page's refresh state for the menu (D156), kept on window so a menu opened later can read it. */
function announce(state) {
  if (typeof window === "undefined") return;
  window.__parquetRefresh = state;
  window.dispatchEvent(new CustomEvent(REFRESH_STATE_EVENT, { detail: state }));
}

export function RefreshControl({ asOf, asOfText = "", winPct = null, live = false, updating = false, watch = null, until = null, disabled = false, inMenu = false }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState(null);
  const [done, setDone] = useState(null);
  const busy = useRef(false);
  const hotUntil = useRef(0);
  const seen = useRef(null);
  const builtAt = useRef(0);
  const updatingSince = useRef(null);
  const manual = useRef(null);
  const lastTouch = useRef(0);
  useEffect(() => {
    lastTouch.current = Date.now();
  }, []);

  // When a manual refresh's new board arrives (asOf changes), say what moved, briefly.
  useEffect(() => {
    const m = manual.current;
    if (!m || m.asOf === asOf) return;
    manual.current = null;
    const moved = m.winPct && winPct && m.winPct !== winPct ? ` · win chance ${m.winPct} → ${winPct}` : winPct ? " · win chance unchanged" : "";
    setDone(`Updated ${asOfText}${moved}`);
    const t = setTimeout(() => setDone(null), 6000);
    return () => clearTimeout(t);
  }, [asOf, asOfText, winPct]);

  const run = (auto = false) => {
    if (busy.current || disabled) return;
    busy.current = true;
    start(async () => {
      const r = await refreshLockDesk().catch(() => ({ ok: false, reason: "error" }));
      busy.current = false;
      if (r.ok) {
        setNote(null);
        if (!auto) {
          manual.current = { asOf, winPct };
          seen.current = null; // the next look is the new board's starting point
        }
        // D177: a refresh keeps every lock mark; only the viewer clears one
        router.refresh();
      } else if (!auto) {
        setNote(r.reason === "rate_limited" ? `Just refreshed; again in ${Math.ceil(r.retryInMs / 1000)} s` : "Refresh failed; showing the last load");
      }
    });
  };

  // D230, D256: one schedule for every automatic check, re-armed whenever a new board lands (asOf).
  // Each check asks the shared pulse; only a change in this matchup rebuilds the board.
  // D254: a phone left open on a table stops asking; the first touch asks at once.
  const watchKey = watch ? JSON.stringify(watch) : null;
  useEffect(() => {
    if (disabled || !watchKey) return;
    const mine = JSON.parse(watchKey);
    const now = Date.now();
    builtAt.current = now;
    if (!updating) updatingSince.current = null;
    else updatingSince.current ??= now;
    const catching = () => updating && Date.now() - updatingSince.current <= UPDATING_CAP_MS;
    if (live || catching()) hotUntil.current = now + GRACE_MS;
    let t = null;
    let gone = false;
    let waiting = false;
    let checkedAt = now;
    const delay = () => checkDelay({ live, updating: catching(), hotUntil: hotUntil.current, first: !seen.current });
    const arm = (ms = delay()) => {
      clearTimeout(t);
      t = !gone && document.visibilityState === "visible" ? setTimeout(tick, ms) : null;
    };
    const check = async () => {
      checkedAt = Date.now();
      const next = pulseKey(await readPulse(), mine);
      if (gone) return;
      if (refreshDue({ seen: seen.current, next, age: Date.now() - builtAt.current, live, updating: catching() })) {
        builtAt.current = Date.now();
        seen.current = next ?? seen.current;
        run(true);
      } else seen.current ??= next;
      // with no answer to compare with, wait a full turn rather than asking again at once
      arm(seen.current ? delay() : CHECK_MS);
    };
    const tick = () => {
      if (Date.now() - lastTouch.current < IDLE_MS) return check();
      waiting = true;
    };
    const touch = () => {
      lastTouch.current = Date.now();
      if (!waiting) return;
      waiting = false;
      check();
    };
    // back to the app: look at once if a check was due while it was away
    const onVisible = () => {
      if (document.visibilityState === "visible") lastTouch.current = Date.now();
      arm(Date.now() - checkedAt >= delay() ? 0 : delay());
    };
    const TOUCHES = ["pointerdown", "keydown", "scroll"];
    for (const e of TOUCHES) window.addEventListener(e, touch, { passive: true });
    arm();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      gone = true;
      clearTimeout(t);
      for (const e of TOUCHES) window.removeEventListener(e, touch);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asOf, live, updating, disabled, watchKey]);

  // One read after the board's own next deadline, never repeated: a new board brings the next one.
  // Hidden or idle at that moment, it waits for the reader, like every other automatic check.
  useEffect(() => {
    const at = Date.parse(until ?? "") + AFTER_DEADLINE_MS;
    if (disabled || !Number.isFinite(at)) return;
    let t = null;
    const events = ["pointerdown", "keydown", "scroll"];
    const stop = () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", arm);
      for (const e of events) window.removeEventListener(e, once);
    };
    const once = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() < at) return arm();
      stop();
      builtAt.current = Date.now();
      router.refresh();
    };
    function arm() {
      clearTimeout(t);
      if (document.visibilityState !== "visible") return;
      t = setTimeout(() => {
        if (Date.now() - lastTouch.current < IDLE_MS) once();
        else for (const e of events) window.addEventListener(e, once, { passive: true });
      }, Math.max(0, at - Date.now()));
    }
    arm();
    document.addEventListener("visibilitychange", arm);
    return stop;
  }, [until, disabled, router]);

  // D156: with inMenu, the button lives in the menu (components/Desk.jsx): say what to show there,
  // and run when it is tapped; the polling and the note stay on the page
  const runRef = useRef(null);
  useEffect(() => {
    runRef.current = run;
  });
  useEffect(() => {
    if (!inMenu) return;
    const onRefresh = () => runRef.current?.(false);
    window.addEventListener(REFRESH_EVENT, onRefresh);
    return () => window.removeEventListener(REFRESH_EVENT, onRefresh);
  }, [inMenu]);
  useEffect(() => {
    if (!inMenu) return;
    announce({ asOfText, live, pending, disabled });
  }, [inMenu, asOfText, live, pending, disabled]);
  useEffect(() => (inMenu ? () => announce(null) : undefined), [inMenu]);

  const status = note ?? done ?? (pending ? "Updating from Sleeper" : null);
  if (inMenu) {
    return (
      <p aria-live="polite" className={cn("fixed right-4 top-[calc(var(--header-h)+env(safe-area-inset-top)+0.25rem)] z-30 w-max max-w-[min(20rem,calc(100vw-2rem))] rounded-control bg-elevated px-3 py-2 text-note text-ink shadow-[var(--shadow-pop)]", !status && "sr-only")}>
        {status && (
          <span className="flex items-center gap-1.5">
            {done && !note && <Check size={15} aria-hidden="true" className="shrink-0 text-positive" />}
            {status}
          </span>
        )}
      </p>
    );
  }
  return (
    <div className="relative flex shrink-0 items-center">
      <button
        type="button"
        onClick={() => run(false)}
        disabled={pending || disabled}
        aria-busy={pending}
        aria-label={`Refresh. ${live ? "Live, " : ""}as of ${asOfText}`}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-3.5 figure text-meta font-semibold text-muted transition-colors hover:bg-surface-2 hover:text-ink disabled:cursor-default"
      >
        <RefreshCw size={15} aria-hidden="true" className={cn("shrink-0 text-ink", pending && "animate-spin motion-reduce:animate-none")} />
        {live && <span aria-hidden="true" className="size-1.5 rounded-full bg-negative" />}
        <span aria-hidden="true">{pending ? "Updating" : asOfText}</span>
      </button>
      <p aria-live="polite" className={cn("absolute right-0 top-full z-20 mt-1.5 w-max max-w-[min(20rem,calc(100vw-2rem))] rounded-control bg-elevated px-3 py-2 text-note text-ink shadow-[var(--shadow-pop)]", !status && "sr-only")}>
        {status && (
          <span className="flex items-center gap-1.5">
            {done && !note && <Check size={15} aria-hidden="true" className="shrink-0 text-positive" />}
            {status}
          </span>
        )}
      </p>
    </div>
  );
}
