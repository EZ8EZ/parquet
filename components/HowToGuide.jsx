"use client";
/**
 * THE HOW-TO GUIDE (D191, D258): three cards. A practice call to make yourself, how to lock (in
 * Sleeper, then tell Parquet), and a key to the board. Opens by itself once after a team is picked
 * (lib/guide.js), then from the menu's "How to" row or the header's "?" (GUIDE_EVENT). The drawings
 * are small mock-ups in the app's own tokens, not screenshots, so they never go stale.
 */
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ExternalLink, Hourglass, Lock, SlidersHorizontal } from "lucide-react";
import { GUIDE_COOKIE, GUIDE_EVENT, guideSeen, guideSteps, PRACTICE, practiceResult, shouldAutoOpen } from "@/lib/guide";
import { Sheet } from "@/components/ui";
import { cn } from "@/lib/ui";
import { track } from "@/lib/usage/track";

function rememberSeen() {
  try {
    document.cookie = `${GUIDE_COOKIE}=1; Max-Age=31536000; Path=/; SameSite=Lax`;
  } catch {
    // a browser that blocks cookies sees the guide again next visit; nothing breaks
  }
}

/** One of the week's games in the practice call: its score, "?" while unplayed, violet when it is the one that counts. */
function Game({ day, score, counts, lost, locked }) {
  return (
    <span className="flex flex-1 flex-col items-center gap-1">
      <span className="text-micro font-semibold text-secondary">{day}</span>
      <span
        className={cn(
          "relative flex h-14 w-full items-center justify-center rounded-control figure text-lede font-bold transition-colors",
          counts ? "bg-accent-wash text-accent-text ring-1 ring-inset ring-accent-edge" : score == null ? "text-secondary outline-1 -outline-offset-1 outline-border-strong" : "bg-surface-2 text-ink",
          lost && "text-secondary line-through",
        )}
      >
        {locked && <Lock size={12} aria-hidden="true" className="absolute right-1.5 top-1.5" />}
        {score == null ? "?" : score.toFixed(1)}
      </span>
      <span className="h-4 text-micro font-semibold text-accent-text">{counts ? "counts" : ""}</span>
    </span>
  );
}

/** The practice call: lock or hold, then what happened. Nothing here touches the real board. */
function Practice({ choice, onChoose }) {
  const result = practiceResult(choice);
  const [mid, end] = PRACTICE.later;
  return (
    <div data-guide-practice={choice ?? "open"}>
      <div className="flex gap-2 rounded-card bg-[radial-gradient(120%_90%_at_50%_0%,var(--color-accent-wash),transparent_70%)] px-3 pb-1 pt-4">
        <Game day="Mon" score={PRACTICE.score} counts={choice === "lock"} locked={choice === "lock"} lost={choice === "hold"} />
        <Game day="Wed" score={result ? mid : null} />
        <Game day="Sat" score={result ? end : null} counts={choice === "hold"} />
      </div>
      {result ? (
        <div className="mt-2 min-h-28">
          <p className="swap-in text-body text-ink" role="status">{result.text}</p>
          <button type="button" onClick={() => onChoose(null)} className="mt-1 min-h-11 text-note font-semibold text-accent-text">
            Try the other
          </button>
        </div>
      ) : (
        <div className="mt-2 flex min-h-28 items-start gap-2">
          <button type="button" onClick={() => onChoose("lock")} className="press flex min-h-14 flex-1 items-center justify-center gap-2 rounded-card bg-accent-wash text-body font-bold text-accent-text ring-1 ring-inset ring-accent-edge">
            <Lock size={18} aria-hidden="true" />
            Lock {PRACTICE.score.toFixed(1)}
          </button>
          <button type="button" onClick={() => onChoose("hold")} className="press flex min-h-14 flex-1 items-center justify-center gap-2 rounded-card bg-info-wash text-body font-bold text-info ring-1 ring-inset ring-info-edge">
            <Hourglass size={18} aria-hidden="true" />
            Hold
          </button>
        </div>
      )}
    </div>
  );
}

/** Two controls in order: Sleeper's lock, then the call card's "I already locked". */
function LockTwice() {
  return (
    <ol className="space-y-2">
      <li className="flex min-h-16 items-center gap-3 rounded-card bg-surface-2 px-3">
        <span className="figure text-lede font-bold text-secondary">1</span>
        <span className="text-note font-semibold text-ink">Sleeper app</span>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-note font-bold text-accent-ink">
          <Lock size={13} aria-hidden="true" />
          Lock
        </span>
      </li>
      <li className="flex min-h-16 items-center gap-3 rounded-card bg-surface-2 px-3">
        <span className="figure text-lede font-bold text-secondary">2</span>
        <span className="text-note font-semibold text-ink">Here</span>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-elevated px-3 py-1.5 text-note font-semibold text-ink shadow-[var(--shadow-pop)]">
          <Lock size={13} aria-hidden="true" className="text-accent-text" />
          I already locked Cal
        </span>
      </li>
    </ol>
  );
}

/** Each control as the board draws it, beside the few words that say what it does. */
function Key() {
  const rows = [
    ["rail", <span key="rail" className="relative flex size-10 items-center justify-center rounded-full bg-surface text-micro font-semibold text-secondary ring-2 ring-accent">CR<span className="absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-full bg-surface"><Lock size={11} className="text-accent-text" /></span></span>, "Tap a face to jump to his call"],
    ["fold", <ChevronDown key="fold" size={22} className="text-secondary" />, "Tap a call for the reasons"],
    ["whatif", <span key="whatif" className="inline-flex items-center gap-1.5 rounded-full bg-accent-wash px-2.5 py-1.5 text-micro font-semibold text-accent-text ring-1 ring-inset ring-accent-edge"><SlidersHorizontal size={13} />What if</span>, "Try a lock before you make it"],
    ["banked", <span key="banked" className="text-micro text-secondary"><span className="figure text-note font-bold text-ink">68.0</span> banked</span>, "Points already safe"],
    ["menu", <span key="menu" className="inline-flex items-center gap-1 rounded-full bg-surface py-1 pl-1 pr-2"><span className="size-6 rounded-full bg-accent" /><ChevronDown size={14} className="text-secondary" /></span>, "Report card, recap, switch team"],
  ];
  return (
    <ul className="divide-y divide-border rounded-card bg-surface-2 px-3">
      {rows.map(([id, mock, words]) => (
        <li key={id} className="flex min-h-12 items-center gap-3 py-1.5">
          <span aria-hidden="true" className="flex w-24 shrink-0 justify-center">{mock}</span>
          <span className="text-note font-semibold text-ink">{words}</span>
        </li>
      ))}
    </ul>
  );
}

/** The guide sheet. */
export function HowToGuide({ hasTeam, pathname, sleeperHref = null }) {
  const steps = guideSteps();
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [choice, setChoice] = useState(null);

  // opens by itself once, after a team is picked; remembered in a cookie
  useEffect(() => {
    if (!shouldAutoOpen({ hasTeam, seen: guideSeen(document.cookie), pathname })) return;
    // after the first paint, so the page shows under the sheet as it slides up; the cookie is
    // written here too, so a cancelled frame (Strict Mode's double effect) does not mark it seen
    const frame = requestAnimationFrame(() => {
      rememberSeen();
      setAt(0);
      setChoice(null);
      setOpen(true);
      track("guide_open", "auto");
    });
    return () => cancelAnimationFrame(frame);
  }, [hasTeam, pathname]);

  // the header's "?" and the menu's row ask for it
  useEffect(() => {
    const onAsk = () => {
      rememberSeen();
      setAt(0);
      setChoice(null);
      setOpen(true);
      track("guide_open", "asked");
    };
    window.addEventListener(GUIDE_EVENT, onAsk);
    return () => window.removeEventListener(GUIDE_EVENT, onAsk);
  }, []);

  const i = Math.min(at, steps.length - 1);
  // the cards swipe like the lock board's tabs: sideways past 48px, and clearly more sideways than down
  const swipe = useRef(null);
  const onSwipeEnd = (e) => {
    const s0 = swipe.current;
    swipe.current = null;
    if (!s0) return;
    const dx = e.clientX - s0.x;
    const dy = e.clientY - s0.y;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0 && i < steps.length - 1) setAt(i + 1);
    if (dx > 0 && i > 0) setAt(i - 1);
  };
  const step = steps[i];
  const last = i === steps.length - 1;

  return (
    <Sheet
      title="How to"
      open={open}
      onOpenChange={setOpen}
      footer={
        <div className="flex w-full items-center gap-2" data-guide-nav>
          <button
            type="button"
            onClick={() => setAt(i - 1)}
            disabled={i === 0}
            className="flex min-h-11 items-center gap-1 rounded-full px-3 text-note font-semibold text-secondary transition-colors hover:text-ink disabled:invisible"
          >
            <ChevronLeft size={16} aria-hidden="true" />
            Back
          </button>
          <span className="sr-only">{`Card ${i + 1} of ${steps.length}`}</span>
          <span className="mx-auto flex gap-1.5" aria-hidden="true">
            {steps.map((s, k) => (
              <span key={s.id} className={cn("h-1.5 rounded-full transition-all", k === i ? "w-5 bg-accent" : "w-1.5 bg-border-strong")} />
            ))}
          </span>
          <button
            type="button"
            onClick={() => {
              if (last) {
                track("guide_done");
                setOpen(false);
              } else setAt(i + 1);
            }}
            className="flex min-h-11 items-center gap-1 rounded-full bg-accent px-4 text-note font-semibold text-accent-ink transition-colors hover:bg-accent-strong"
          >
            {last ? "Done" : "Next"}
            {!last && <ChevronRight size={16} aria-hidden="true" />}
          </button>
        </div>
      }
    >
      <div
        key={step.id}
        data-guide-step={step.id}
        className="swap-in min-h-80 touch-pan-y pb-2"
        onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={onSwipeEnd}
        onPointerCancel={() => (swipe.current = null)}
      >
        <h3 className="text-lede font-bold text-ink" aria-live="polite">{step.title}</h3>
        <p className="mb-4 mt-1 text-body text-secondary">{step.line}</p>
        {step.id === "try" && (
          <Practice
            choice={choice}
            onChoose={(c) => {
              setChoice(c);
              if (c) track("guide_try", c);
            }}
          />
        )}
        {step.id === "lock" && <LockTwice />}
        {step.id === "key" && <Key />}
        {step.id === "lock" && sleeperHref && (
          <a href={sleeperHref} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-surface-2 px-4 text-note font-semibold text-ink transition-colors hover:bg-elevated">
            <ExternalLink size={16} aria-hidden="true" className="text-secondary" />
            Open my team in Sleeper
          </a>
        )}
      </div>
    </Sheet>
  );
}

/** The header's "?": asks the guide to open. */
export function GuideButton({ className }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent(GUIDE_EVENT))}
      aria-label="How to"
      className={cn("flex size-11 items-center justify-center rounded-full text-secondary transition-colors hover:text-ink", className)}
    >
      <span aria-hidden="true" className="flex size-6 items-center justify-center rounded-full border-2 border-current text-meta font-bold leading-none">?</span>
    </button>
  );
}
