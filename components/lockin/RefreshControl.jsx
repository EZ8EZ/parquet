"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, RefreshCw } from "lucide-react";
import { cn } from "@/lib/ui";
import { refreshLockDesk } from "@/lib/lockin/refresh";

/** While one of the roster's games is in progress: refresh every two minutes, tab visible only (D230, D254). */
export const LIVE_REFRESH_MS = 120_000;
/** When a slot's score is still catching up: first refresh shortly after load, then every minute. */
const CATCH_UP_MS = 8_000;
export const UPDATING_REFRESH_MS = 60_000;
/** After the last game goes final (or the last score catches up), keep checking this long. */
export const GRACE_MS = 10 * 60_000;
/** With no touch, key or scroll for this long, automatic refreshes wait for the reader (D254). */
export const IDLE_MS = 20 * 60_000;
/** A score stuck "updating" longer than this stops driving the one-minute checks (Sleeper never caught up). */
export const UPDATING_CAP_MS = 20 * 60_000;

/**
 * When the next automatic refresh is due, or null for none (D230). A finished game's call
 * card waits on Sleeper's box score, which can land minutes after the final buzzer; polling
 * that stopped the moment no game was live left the card at "score updating" until a tap.
 * `hotUntil` is when the grace after the last live or updating board runs out.
 */
export function pollDelay({ live, updating, hotUntil = 0, now = Date.now(), first = false, updatingSince = null }) {
  const stuck = updating && updatingSince != null && now - updatingSince > UPDATING_CAP_MS;
  if (updating && !stuck) return first ? CATCH_UP_MS : UPDATING_REFRESH_MS;
  if (live) return LIVE_REFRESH_MS;
  if (now < hotUntil) return LIVE_REFRESH_MS;
  return null;
}

/**
 * Refresh: one round button in the board's top bar, carrying the "as of" time and the
 * board's zone ("4:55 PM ET", the one place the zone is named; lib/lockin/time.js).
 * One tap expires tonight's data (server action, rate-limited to once per roster per
 * 20 s) and re-renders; when the new board lands, a short note says what changed
 * ("Updated 5:12 PM ET · win chance 27% → 31%"), announced politely. Polls only while
 * a game is live, a score is catching up, or for ten minutes after either (D230), tab visible only.
 */
export const REFRESH_EVENT = "parquet:refresh";
export const REFRESH_STATE_EVENT = "parquet:refresh-state";

/** The page's refresh state for the menu (D156), kept on window so a menu opened later can read it. */
function announce(state) {
  if (typeof window === "undefined") return;
  window.__parquetRefresh = state;
  window.dispatchEvent(new CustomEvent(REFRESH_STATE_EVENT, { detail: state }));
}

export function RefreshControl({ asOf, asOfText = "", winPct = null, live = false, updating = false, disabled = false, inMenu = false }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [note, setNote] = useState(null);
  const [done, setDone] = useState(null);
  const busy = useRef(false);
  const hotUntil = useRef(0);
  const armed = useRef(false);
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
        if (!auto) manual.current = { asOf, winPct };
        // D177: a refresh keeps every lock mark; only the viewer clears one
        router.refresh();
      } else if (!auto) {
        setNote(r.reason === "rate_limited" ? `Just refreshed; again in ${Math.ceil(r.retryInMs / 1000)} s` : "Refresh failed; showing the last load");
      }
    });
  };

  // D230: one schedule for every automatic refresh. Re-armed whenever a new board lands
  // (asOf), so each board decides the next check: live games every two minutes, a score still
  // catching up every minute, and for ten minutes after the last of either, every two minutes.
  // D254: a phone left open on a table stops asking; the first touch asks at once.
  useEffect(() => {
    if (disabled) return;
    const now = Date.now();
    if (!updating) updatingSince.current = null;
    else updatingSince.current ??= now;
    const stuck = updating && now - updatingSince.current > UPDATING_CAP_MS;
    if (live || (updating && !stuck)) hotUntil.current = now + GRACE_MS;
    const delay = pollDelay({ live, updating, hotUntil: hotUntil.current, now, first: updating && !armed.current, updatingSince: updatingSince.current });
    armed.current = true;
    if (delay == null) return;
    let t = null;
    const arm = () => {
      clearTimeout(t);
      t = document.visibilityState === "visible" ? setTimeout(tick, delay) : null;
    };
    let waiting = false;
    const tick = () => {
      if (Date.now() - lastTouch.current < IDLE_MS) return run(true);
      waiting = true;
    };
    const touch = () => {
      lastTouch.current = Date.now();
      if (!waiting) return;
      waiting = false;
      run(true);
    };
    const TOUCHES = ["pointerdown", "keydown", "scroll"];
    for (const e of TOUCHES) window.addEventListener(e, touch, { passive: true });
    arm();
    document.addEventListener("visibilitychange", arm);
    return () => {
      clearTimeout(t);
      for (const e of TOUCHES) window.removeEventListener(e, touch);
      document.removeEventListener("visibilitychange", arm);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asOf, live, updating, disabled]);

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
