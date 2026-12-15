"use client";
/**
 * THE HOW-TO GUIDE (D191): how Lock or Hold works and how to lock (in Sleeper, then tell Parquet),
 * then one card for the other pages; each card a drawing of the control it names, a title and one line. Opens by itself once after a team is picked (lib/guide.js), then from the menu's
 * "How to" row or the header's "?" (GUIDE_EVENT). The drawings are small mock-ups in the app's own
 * tokens, not screenshots, so they never go stale; they are decorative (aria-hidden).
 */
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Lock, SlidersHorizontal } from "lucide-react";
import { GUIDE_COOKIE, GUIDE_EVENT, guideSeen, guideSteps, shouldAutoOpen } from "@/lib/guide";
import { Sheet } from "@/components/ui";
import { cn } from "@/lib/ui";
import { iconForSurface } from "./nav-icons";
import { PUBLIC_PAGES } from "@/lib/publicPages";
import { track } from "@/lib/usage/track";

function rememberSeen() {
  try {
    document.cookie = `${GUIDE_COOKIE}=1; Max-Age=31536000; Path=/; SameSite=Lax`;
  } catch {
    // a browser that blocks cookies sees the guide again next visit; nothing breaks
  }
}

/** A player row as the lock board draws it, with its call. */
function MockPlayer({ initials, score, call, tone }) {
  return (
    <div className="flex items-center gap-2.5 rounded-control bg-surface px-2.5 py-2">
      <span className="flex size-7 items-center justify-center rounded-full bg-surface-2 text-micro font-semibold text-secondary">{initials}</span>
      <span className="h-2 w-16 rounded-full bg-border-strong" />
      <span className="ml-auto figure text-note font-semibold text-ink">{score}</span>
      <span className={cn("rounded-full px-2 py-0.5 text-micro font-bold uppercase tracking-wide", tone)}>{call}</span>
    </div>
  );
}

/** A slot tile as the lock board draws it: label, then the score or tip time. */
function MockSlot({ label, value, state }) {
  return (
    <span className="flex flex-1 flex-col items-center gap-1">
      <span className="text-micro font-semibold text-secondary">{label}</span>
      <span
        className={cn(
          "relative flex h-12 w-full flex-col items-center justify-center rounded-control figure text-note font-semibold",
          state === "locked" ? "bg-accent-wash text-accent-text ring-1 ring-inset ring-accent-edge" : state === "later" ? "text-secondary outline-1 -outline-offset-1 outline-border-strong" : "bg-surface text-ink",
        )}
      >
        {state === "locked" && <Lock size={11} className="absolute right-1 top-1" />}
        {value}
      </span>
    </span>
  );
}

/** The scoreboard as the lock board draws it (D238): projected finish big, banked small, then the win bar. */
function WinBar() {
  return (
    <div className="w-full max-w-64">
      <div className="flex items-end justify-between px-1">
        <span className="flex flex-col">
          <span className="figure text-lede font-bold leading-none text-ink">118</span>
          <span className="mt-1 text-micro text-secondary">
            <span className="figure font-semibold text-ink">68.0</span> banked
          </span>
        </span>
        <span className="figure text-lede font-bold text-accent-text">64%</span>
        <span className="flex flex-col items-end">
          <span className="figure text-lede font-bold leading-none text-ink">109</span>
          <span className="mt-1 text-micro text-secondary">
            <span className="figure font-semibold text-ink">74.5</span> banked
          </span>
        </span>
      </div>
      <div className="mx-1 mt-2.5 h-2 overflow-hidden rounded-full bg-them-wash">
        <div className="h-full w-[64%] rounded-full bg-accent" />
      </div>
    </div>
  );
}

/** The lock board's three tabs, with a finger sliding across to show they swipe. */
function MockTabs() {
  return (
    <div className="w-full max-w-64">
      <div className="flex rounded-full bg-surface p-1 text-micro font-semibold">
        <span className="flex-1 rounded-full bg-accent py-1.5 text-center text-accent-ink">Up next</span>
        <span className="flex-1 py-1.5 text-center text-secondary">Week</span>
        <span className="flex-1 py-1.5 text-center text-secondary">History</span>
      </div>
      <div className="relative mx-auto mt-4 flex h-8 w-40 items-center justify-between text-secondary">
        <ChevronLeft size={16} />
        <span className="guide-swipe absolute left-1/2 top-1/2 size-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/30 ring-2 ring-accent" />
        <ChevronRight size={16} />
      </div>
    </div>
  );
}

/** What if: the button, two presets, and the win chance it moves. */
function MockWhatIf() {
  return (
    <div className="flex w-full max-w-64 flex-col items-center gap-2">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-micro font-semibold text-accent-text">
        <SlidersHorizontal size={13} />
        What if
      </span>
      <span className="rounded-full bg-accent-wash px-3 py-1.5 text-micro font-semibold text-accent-text ring-1 ring-inset ring-accent-edge">Lock my 3 scores as they stand</span>
      <span className="rounded-full bg-surface px-3 py-1.5 text-micro font-semibold text-secondary">Their 2 unknown: all locked</span>
      <span className="figure text-note font-semibold text-ink">
        52% <span className="text-secondary">→</span> <span className="text-accent-text">64%</span>
      </span>
    </div>
  );
}

function Drawing({ id }) {
  if (id === "lockin") {
    return (
      <div className="flex w-full max-w-64 gap-1.5">
        <MockSlot label="PG" value="48.5" state="locked" />
        <MockSlot label="SG" value="31.0" />
        <MockSlot label="SF" value="21.0" />
        <MockSlot label="PF" value="7p" state="later" />
      </div>
    );
  }
  if (id === "call") {
    return (
      <div className="w-full max-w-64 space-y-1.5">
        <MockPlayer initials="JB" score="48.5" call="Lock" tone="bg-accent-wash text-accent-text ring-1 ring-inset ring-accent-edge" />
        <MockPlayer initials="TM" score="21.0" call="Hold" tone="bg-info-wash text-info ring-1 ring-inset ring-info-edge" />
      </div>
    );
  }
  if (id === "sleeper") {
    return (
      <div className="w-full max-w-60 rounded-card bg-surface p-3">
        <p className="text-micro font-semibold uppercase tracking-wide text-secondary">In the Sleeper app</p>
        <div className="mt-2 flex items-center gap-2.5">
          <span className="flex size-7 items-center justify-center rounded-full bg-surface-2 text-micro font-semibold text-secondary">JB</span>
          <span className="figure text-note font-semibold text-ink">48.5</span>
          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1 text-micro font-bold text-accent-ink">
            <Lock size={11} />
            Lock
          </span>
        </div>
      </div>
    );
  }
  if (id === "mark") {
    return (
      <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-elevated px-3.5 text-note font-semibold text-ink shadow-[var(--shadow-pop)]">
        <Lock size={15} className="text-accent-text" />
        I already locked JB at 48.5
      </span>
    );
  }
  if (id === "board") return <MockTabs />;
  if (id === "whatif") return <MockWhatIf />;
  if (id === "win") return <WinBar />;
  if (id === "more") {
    return (
      <div className="flex flex-wrap items-center justify-center gap-2">
        {PUBLIC_PAGES.filter((p) => p.href !== "/").map(({ href, label }) => (
          <span key={href} className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-2 text-note font-semibold text-ink">
            <StepIcon Icon={iconForSurface(href)} size={16} className="text-accent-text" />
            {label}
          </span>
        ))}
        <span className="inline-flex items-center gap-2 rounded-full bg-surface py-1 pl-1 pr-3 shadow-[var(--shadow-pop)]">
          <span className="size-7 rounded-full bg-accent" />
          <span className="text-note font-semibold text-ink">Your team</span>
          <ChevronRight size={14} className="rotate-90 text-secondary" />
        </span>
      </div>
    );
  }
  return <StepIcon Icon={iconForSurface("/beta")} size={44} className="text-warn" />;
}

/** Draws a nav icon handed in as a prop (a component chosen during render may not be created there). */
function StepIcon({ Icon, ...rest }) {
  return <Icon {...rest} />;
}

/** The guide sheet. `full`: the visitor has the password (adds the Beta card). */
export function HowToGuide({ hasTeam, full, pathname, sleeperHref = null }) {
  const steps = guideSteps({ full });
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);

  // opens by itself once, after a team is picked; remembered in a cookie
  useEffect(() => {
    if (!shouldAutoOpen({ hasTeam, seen: guideSeen(document.cookie), pathname })) return;
    // after the first paint, so the page shows under the sheet as it slides up; the cookie is
    // written here too, so a cancelled frame (Strict Mode's double effect) does not mark it seen
    const frame = requestAnimationFrame(() => {
      rememberSeen();
      setAt(0);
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
  const icon = step.id === "more" ? null : iconForSurface(step.href);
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
        className="swap-in touch-pan-y pb-2"
        onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={onSwipeEnd}
        onPointerCancel={() => (swipe.current = null)}
      >
        <div aria-hidden="true" className="flex h-40 items-center justify-center rounded-card bg-[radial-gradient(120%_90%_at_50%_0%,var(--color-accent-wash),transparent_70%)] px-4">
          <Drawing id={step.id} />
        </div>
        <p className="mt-4 text-meta font-semibold text-secondary">
          <span className="sr-only">Card </span>
          {i + 1} of {steps.length}
        </p>
        <h3 className="mt-1 flex items-center gap-2 text-lede font-bold text-ink" aria-live="polite">
          {icon && <StepIcon Icon={icon} size={20} aria-hidden="true" className="shrink-0 text-accent-text" />}
          {step.title}
        </h3>
        <p className="mt-1.5 text-body text-secondary">{step.line}</p>
        {step.id === "sleeper" && sleeperHref && (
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
