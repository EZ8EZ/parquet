"use client";
import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { Segmented } from "@/components/ui";
import Link from "@/components/ui/Link";
import { numbered, weekSays, yOf } from "@/lib/lockin/seasonRun";
import { cn } from "@/lib/ui";

const VIEWS = [
  { value: "results", label: "Results" },
  { value: "locks", label: "Locks" },
];
const SLIDE = "transition-[top,height,opacity,background-color,border-color] duration-300 ease-out motion-reduce:transition-none";
const TONE = { up: "text-positive", down: "text-negative", even: "text-secondary" };

function Side({ label, value, className, hollow }) {
  return (
    <span className="flex items-center justify-end gap-2">
      <span className="text-meta text-secondary">{label}</span>
      <span aria-hidden="true" className={cn("size-2.5 rounded-full border-2", className, hollow && "bg-transparent!")} />
      <span className="figure w-14 text-right text-lede font-bold text-ink">{value}</span>
    </span>
  );
}

/**
 * The season on one line (D271). Every week is my dot and the other side's, joined: violet above means
 * I came out ahead. Drag along it; the strip above says the chosen week and opens it. The switch swaps
 * the opponent for the lock rule and the dots slide to it.
 */
export function SeasonRun({ run, locks }) {
  const asked = useSearchParams();
  const [view, setView_] = useState(run.record && asked.get("wv") !== "locks" ? "results" : "locks");
  const isLocks = view === "locks";
  const { weeks } = run;
  // the lock rule only has played weeks, so its view zooms to them and to their own range
  const n = isLocks ? Math.max(1, run.played) : weeks.length;
  const scale = run.scales[view];
  const [sel, setSel] = useState(() => weeks.find((w) => String(w.week) === asked.get("wk"))?.week ?? run.start);
  const down = useRef(false);
  const setView = (v) => {
    setView_(v);
    if (v === "locks") setSel((x) => Math.min(x, Math.max(1, run.played)));
  };
  const cur = weeks[sel - 1];
  const says = weekSays(cur, view);
  const go = (w) => setSel(Math.max(1, Math.min(n, w)));
  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    go(1 + Math.floor(((e.clientX - box.left) / box.width) * n));
  };
  const onKeyDown = (e) => {
    const to = { ArrowRight: sel + 1, ArrowUp: sel + 1, ArrowLeft: sel - 1, ArrowDown: sel - 1, Home: 1, End: n }[e.key];
    if (to == null) return;
    e.preventDefault();
    go(to);
  };
  // so Back from the Film Room lands on the same week and view
  const keep = () => {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", "history");
    url.searchParams.set("wk", String(sel));
    url.searchParams.set("wv", view);
    window.history.replaceState(window.history.state, "", url);
  };
  const strip = (
    <>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-meta font-semibold", isLocks ? "text-secondary" : TONE[says.tone])}>{says.when}</span>
        <span className="block text-body font-bold leading-snug text-ink [overflow-wrap:anywhere]">{says.title}</span>
        {says.sub && <span className="figure block text-meta text-secondary">{says.sub}</span>}
      </span>
      {says.me != null ? (
        <span className="shrink-0">
          <Side label="You" value={says.me} className="border-accent bg-accent" hollow={says.projected} />
          <Side label={isLocks ? "Rule" : "Them"} value={says.other} className={isLocks ? "border-info bg-info" : "border-them bg-them"} hollow={says.projected} />
        </span>
      ) : (
        says.gap && <span className="figure shrink-0 text-lede font-bold text-ink">{says.gap}</span>
      )}
      <ChevronRight size={16} aria-hidden="true" className={cn("shrink-0", says.href ? "text-faint" : "invisible")} />
    </>
  );
  const STRIP = "flex min-h-[4.75rem] w-full items-center gap-2 rounded-control bg-surface-2 px-3 py-2";
  return (
    <section aria-labelledby="season-run-title" className="rounded-card bg-surface p-3" data-season-run={view}>
      <h2 id="season-run-title" className="sr-only">Your season, week by week</h2>
      <div className="flex min-h-14 items-start justify-between gap-3">
        <p>
          <span className="figure block text-display font-extrabold leading-none text-ink">{isLocks ? (locks?.totalText ?? "–") : run.record}</span>
          <span className="figure mt-1.5 block text-meta text-secondary" data-season-sub>
            {isLocks ? (locks ? `vs the lock rule, ${locks.n === 1 ? "1 week" : `${locks.n} weeks`}` : "no week graded yet") : run.expected ? `${run.expected} wins expected` : `after ${run.played} ${run.played === 1 ? "week" : "weeks"}`}
          </span>
        </p>
        {run.record && <Segmented label="Season view" options={VIEWS} value={view} onChange={setView} className="shrink-0 bg-surface-2" />}
      </div>
      <div className="mt-3" data-season-readout>
        {says.href ? (
          <Link href={says.href} onClick={keep} className={cn("press transition-colors hover:bg-elevated", STRIP)}>
            {strip}
            <span className="sr-only">, {cur.state === "now" ? "open this week" : "open the Film Room"}</span>
          </Link>
        ) : (
          <div className={STRIP}>{strip}</div>
        )}
      </div>
      <div className="mt-3 flex">
        <div className="relative mb-6 w-7 shrink-0" aria-hidden="true">
          {scale.ticks.map((t) => (
            <span key={t} className="figure absolute left-0 -translate-y-1/2 text-micro text-secondary" style={{ top: `${yOf(t, scale)}%` }}>{t}</span>
          ))}
        </div>
        <div
          role="slider"
          tabIndex={0}
          data-scrub
          aria-label="Week of the season"
          aria-valuemin={1}
          aria-valuemax={n}
          aria-valuenow={sel}
          aria-valuetext={[says.when, says.title, says.me != null && `you ${says.me}, ${isLocks ? "the rule" : "them"} ${says.other}`, says.me == null && says.gap, says.sub].filter(Boolean).join(", ")}
          className="relative min-w-0 flex-1 cursor-pointer touch-pan-y select-none rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
          onKeyDown={onKeyDown}
          onPointerDown={(e) => {
            down.current = true;
            e.currentTarget.setPointerCapture?.(e.pointerId);
            pick(e);
          }}
          onPointerMove={(e) => down.current && pick(e)}
          onPointerUp={() => (down.current = false)}
          onPointerCancel={() => (down.current = false)}
        >
          <span aria-hidden="true" className="absolute inset-0 overflow-hidden">
            <span className="absolute inset-y-0 rounded-md bg-elevated transition-[left,width] duration-150 motion-reduce:transition-none" style={{ left: `${((sel - 1) / n) * 100}%`, width: `${100 / n}%` }} />
          </span>
          <div className="relative h-48 [overflow-x:clip]" aria-hidden="true">
            {scale.ticks.map((t) => (
              <span key={t} className="absolute inset-x-0 border-t border-border" style={{ top: `${yOf(t, scale)}%` }} />
            ))}
            {weeks.map((x) => (
              <Week key={x.week} x={x} n={n} scale={scale} isLocks={isLocks} />
            ))}
          </div>
          <div className="relative flex h-6 items-end" aria-hidden="true">
            {weeks.slice(0, n).map((x) => (
              <span key={x.week} className={cn("figure min-w-0 flex-1 text-center text-micro font-bold leading-5", x.week === sel ? "text-ink" : isLocks || !x.result ? "font-medium text-secondary" : x.result === "W" ? "text-positive" : x.result === "L" ? "text-negative" : "text-secondary")}>
                {!isLocks && x.result ? x.result : numbered(x.week, sel, n) ? x.week : ""}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/** One week: two dots and the stem between them, in the colour of whoever came out ahead. */
function Week({ x, n, scale, isLocks }) {
  const other = isLocks ? x.rule : x.them;
  const show = x.me != null && other != null;
  // hidden dots wait where they will appear, so a switch slides instead of jumping
  const me = x.me ?? scale.lo;
  const o = other ?? x.them ?? x.rule ?? me;
  const hollow = x.state !== "done";
  const top = Math.max(me, o);
  const lead = Math.abs(me - o) < 0.05 ? "bg-border-strong" : me > o ? "bg-accent/45" : isLocks ? "bg-info/45" : "bg-them/45";
  const dot = "absolute left-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2";
  return (
    <span className={cn("absolute inset-y-0 transition-[opacity,left,width] duration-300 motion-reduce:transition-none", !show && "opacity-0")} style={{ left: `${((x.week - 1) / n) * 100}%`, width: `${100 / n}%` }} data-week={x.week} data-shown={show || undefined}>
      <span className={cn("absolute left-1/2 w-1 -translate-x-1/2 rounded-full", SLIDE, lead, hollow && "opacity-50")} style={{ top: `${yOf(top, scale)}%`, height: `${Math.abs(yOf(me, scale) - yOf(o, scale))}%` }} />
      <span className={cn(dot, SLIDE, isLocks ? "border-info" : "border-them", hollow ? "bg-surface" : isLocks ? "bg-info" : "bg-them")} style={{ top: `${yOf(o, scale)}%` }} />
      <span className={cn(dot, SLIDE, "border-accent", hollow ? "bg-surface" : "bg-accent")} style={{ top: `${yOf(me, scale)}%` }} />
    </span>
  );
}
