"use client";
import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { CHART_ACCENT, CHART_FIELD, CHART_GRID, CHART_INK, CHART_MARK } from "@/lib/chart-colors";
import { fmt } from "@/lib/lockin/view";
import { cn } from "@/lib/ui";

const over = (marks, x) => marks.filter((m) => m.v > x).length;

/** One lane's marks and the line through them. `kind` "ends" could happen (blue), "past" did (ink). */
function Lane({ g, lane, line, compare, gate = null, h = lane.h, kind }) {
  const fill = kind === "ends" ? CHART_FIELD : CHART_INK;
  const cut = compare ?? line;
  return (
    <svg viewBox={`0 0 ${g.W} ${h}`} className="block w-full overflow-visible" aria-hidden="true" data-plot data-scrub>
      {g.ticks.map((t) => (
        <line key={t.v} x1={t.cx} x2={t.cx} y1="0" y2={h} stroke={CHART_GRID} strokeWidth="0.8" />
      ))}
      {gate != null && <rect x={gate} width={g.W - gate} y="0" height={h} rx="3" fill={CHART_INK} opacity="0.09" />}
      {gate != null && <line x1={gate} x2={gate} y1="0" y2={h} stroke={CHART_MARK} strokeWidth="1.5" strokeDasharray="2 2.5" />}
      <line x1={line.cx} x2={line.cx} y1="-3" y2={h + 3} stroke={CHART_ACCENT} strokeWidth="2.5" strokeLinecap="round" opacity={compare ? 0.55 : 1} />
      {compare && <line x1={compare.cx} x2={compare.cx} y1="-3" y2={h + 3} stroke={CHART_INK} strokeWidth="2" strokeLinecap="round" />}
      {lane.marks.map((m, i) => {
        const up = m.v > cut.v;
        return <circle key={i} cx={m.cx} cy={m.cy + h - lane.h} r={up ? lane.r : lane.r - 0.7} fill={up ? fill : "var(--color-surface)"} stroke={up ? "none" : CHART_MARK} strokeWidth="1.4" className="transition-[fill] duration-150 motion-reduce:transition-none" />;
      })}
    </svg>
  );
}

/**
 * The Line (D278). `g` is lineView(): one score axis, the score on the table as one line down every
 * lane, and a mark past it beats it. Drag anywhere, tap, or use the arrow keys to try another score:
 * every count follows. The real score's line never moves.
 */
export function ScoreLine({ g }) {
  const [other, setOther] = useState(null);
  const down = useRef(false);
  const before = useRef(null);
  const slider = useRef(null);
  const cxOf = (v) => g.pad + ((v - g.lo) / (g.hi - g.lo)) * (g.W - 2 * g.pad);
  const line = { v: g.x, cx: cxOf(g.x) };
  const compare = other == null ? null : { v: other, cx: cxOf(other) };
  const x = other ?? g.x;
  const go = (v) => {
    const to = Math.min(g.hi, Math.max(g.lo, Math.round(v * 2) / 2));
    setOther(to === g.x ? null : to);
  };
  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    go(g.lo + ((((e.clientX - box.left) / box.width) * g.W - g.pad) / (g.W - 2 * g.pad)) * (g.hi - g.lo));
  };
  const onKeyDown = (e) => {
    const to = { ArrowRight: x + 0.5, ArrowUp: x + 0.5, ArrowLeft: x - 0.5, ArrowDown: x - 0.5, PageUp: x + 5, PageDown: x - 5, Home: g.lo, End: g.hi }[e.key];
    if (to == null) return;
    e.preventDefault();
    go(to);
  };
  const n = over(g.ends.marks, x);
  const pct = (cx) => `${(cx / g.W) * 100}%`;
  return (
    <figure className="m-0" data-score-line>
      <p className="sr-only">{g.alt}</p>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p className="text-note text-muted" data-line-odds>
          <span className="figure text-score font-bold text-ink">
            {n > 0 && n < g.ends.of ? "About " : ""}{n} of {g.ends.of}
          </span>{" "}
          endings beat {fmt(x)}
        </p>
        {compare && (
          <button type="button" onClick={() => {
              setOther(null);
              // this button is about to go; keep the keyboard where it was
              slider.current?.focus({ preventScroll: true });
            }} className="press -my-1 min-h-11 shrink-0 rounded-full bg-elevated px-3.5 text-meta font-semibold text-ink">
            Back to {fmt(g.x)}
          </button>
        )}
      </div>
      <div
        className="touch-pan-y select-none pb-1"
        onPointerDown={(e) => {
          // a tap on the words under a lane is not a try at a score
          if (!e.target.closest?.("[data-plot]")) return;
          down.current = true;
          before.current = other;
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => down.current && pick(e)}
        onPointerUp={(e) => {
          if (down.current) pick(e);
          down.current = false;
        }}
        // the page took the touch to scroll: put the line back where it was
        onPointerCancel={() => {
          if (down.current) setOther(before.current);
          down.current = false;
        }}
      >
        {/* only the endings are the slider: a slider's contents are not read out, and the games below must be */}
        <div
          ref={slider}
          role="slider"
          tabIndex={0}
          aria-label="Compare with another score"
          aria-valuemin={g.lo}
          aria-valuemax={g.hi}
          aria-valuenow={x}
          aria-valuetext={`${fmt(x)}: ${n} of ${g.ends.of} endings beat it`}
          onKeyDown={onKeyDown}
          className="cursor-ew-resize rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-text"
        >
          <div className="relative h-8" aria-hidden="true" data-plot data-scrub>
            <span className={cn("figure absolute top-0 -translate-x-1/2 flex items-center gap-0.5 whitespace-nowrap rounded-full px-1.5 py-0.5 text-meta font-bold", compare ? "bg-ink text-bg" : "bg-accent text-accent-ink")} style={{ left: `clamp(2rem, ${pct(cxOf(x))}, calc(100% - 2rem))` }}>
              <ChevronLeft size={11} strokeWidth={3} className="opacity-70" />
              {fmt(x)}
              <ChevronRight size={11} strokeWidth={3} className="opacity-70" />
            </span>
          </div>
          <Lane g={g} lane={g.ends} line={line} compare={compare} kind="ends" />
        </div>
        <div className="relative h-5" aria-hidden="true">
          {/* where holding and locking are worth the same */}
          {g.held != null && (
            <span className="figure absolute top-1 -translate-x-1/2 text-micro font-semibold leading-none text-info" style={{ left: `clamp(1.6rem, ${pct(g.held)}, calc(100% - 1.6rem))` }}>
              avg {g.heldText}
            </span>
          )}
          {g.ticks.filter((t) => g.held == null || Math.abs(t.cx - g.held) > 34).map((t) => (
            <span key={t.v} className="figure absolute top-1 -translate-x-1/2 text-micro leading-none text-secondary" style={{ left: pct(t.cx) }}>
              {t.v}
            </span>
          ))}
        </div>
        {g.ends.none > 0 && (
          <p className="text-micro text-secondary">
            {g.ends.none} of {g.ends.of} {g.ends.none === 1 ? "scores" : "score"} nothing
          </p>
        )}
        {g.nights.length > 0 && (
          <ul className="mt-2 space-y-3" aria-label="Games left" data-games-ahead>
            {g.nights.map((d) => (
              <li key={d.key}>
                <p className="flex items-baseline justify-between gap-2 text-note">
                  <span className="min-w-0">
                    <span className="font-semibold text-ink">{d.title}</span>{" "}
                    <span className={cn("text-meta font-semibold", d.isOut ? "text-warn" : "text-muted")}>{d.gate != null ? `lock if he scores ${d.gateText}+` : d.say}</span>
                  </span>
                  <span className="shrink-0 text-meta text-secondary">
                    {d.past ? (
                      <>
                        Past:{" "}
                        <span className="figure text-note font-semibold text-ink">
                          {over(d.past.marks, x)} of {d.past.marks.length}
                        </span>{" "}
                        beat it
                      </>
                    ) : (
                      "never faced"
                    )}
                  </span>
                </p>
                {(d.past || d.gate != null) && (
                  <div className="mt-1.5">
                    <Lane g={g} lane={d.past ?? { h: 14, r: 4, marks: [] }} h={Math.max(16, d.past?.h ?? 0)} line={line} compare={compare} gate={d.gate} kind="past" />
                  </div>
                )}
                <p className="mt-1.5 text-meta text-secondary first-letter:uppercase">{[...d.facts, d.noReport ? "no injury report yet" : null].filter(Boolean).join(" · ")}</p>
                {d.out.length > 0 && <p className="text-meta font-semibold text-ink">{d.out.join(", ")}</p>}
              </li>
            ))}
          </ul>
        )}
        {g.then && (
          <p className="mt-3 flex items-center gap-2 text-note text-secondary">
            <PlayerAvatar name={g.then.name} playerId={g.then.playerId} size="sm" decorative />
            <span>
              <span className="font-semibold text-ink">{g.then.text}</span> {g.then.say}
            </span>
          </p>
        )}
      </div>
    </figure>
  );
}
