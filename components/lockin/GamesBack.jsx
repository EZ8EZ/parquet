"use client";
import { useRef, useState } from "react";
import { fmt } from "@/lib/lockin/view";
import { cn } from "@/lib/ui";

const FADE = "transition-opacity duration-150 motion-reduce:transition-none";

/** One game against the line: a stem from the line to his score, filled above it and hollow below. */
function Hang({ d, line, dim }) {
  const low = Math.min(d.pct, line.pct);
  return (
    <span className={cn("relative h-full flex-1", FADE, dim && "opacity-20")}>
      <span className={cn("absolute left-1/2 w-0.5 -translate-x-1/2", d.beat ? "bg-ink/70" : "bg-secondary/50")} style={{ bottom: `${low}%`, height: `${Math.abs(d.pct - line.pct)}%` }} />
      <span className={cn("absolute left-1/2 size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2", d.now ? "border-accent bg-accent" : d.beat ? "border-ink bg-ink" : "border-secondary bg-surface")} style={{ bottom: `${d.pct}%` }} />
    </span>
  );
}

/**
 * The last 15 games (D279). Each hangs above or below the same violet line as the call: the score on the
 * table, or his own average when there is none. His stats sit under it, a row each, in the same columns.
 * Drag across to read a game; tap a reason to light only the games it fits and read what he scored in
 * them. `g` is stripChart().
 */
export function GamesBack({ g, name }) {
  const n = g.dots.length;
  const first = (g.dots.find((d) => d.now) ?? g.dots[n - 1]).i;
  // the game being read; null while a reason is
  const [sel, setSel] = useState(first);
  const [why, setWhy] = useState(null);
  const d = sel == null ? null : g.dots[sel];
  const reason = g.reasons.find((r) => r.key === why) ?? null;
  const drag = useRef(null);
  const cells = useRef(null);
  const dim = (i) => reason != null && !reason.at.includes(i);
  const pick = (e) => {
    // sideways only: a thumb scrolling the page past the chart changes nothing
    if (!drag.current || Math.abs(e.clientX - drag.current.x) < 6) return;
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - box.left) / box.width) * n);
    if (i >= 0 && i < n && i !== sel) setSel(i);
  };
  const choose = (r) => {
    // with a game being read, a tap on the lit reason brings its sentence back before it turns off
    const off = why === r.key && sel == null;
    setWhy(off ? null : r.key);
    setSel(off ? first : null);
  };
  const onKey = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    cells.current?.children[Math.min(n - 1, Math.max(0, (sel ?? first) + step))]?.focus();
  };
  return (
    <figure className="m-0" data-games-back>
      <p className="sr-only">{g.alt}</p>
      {g.reasons.length > 0 && (
        <div role="group" aria-label="Show only" className="no-scrollbar -mx-4 mb-1 flex gap-x-1.5 overflow-x-auto px-4" data-reasons>
          {g.reasons.map((r) => (
            <button key={r.key} type="button" aria-pressed={r.key === why} onClick={() => choose(r)} className="press flex min-h-11 shrink-0 items-center">
              <span className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5 text-meta font-semibold transition-colors", r.key === why ? "bg-ink text-bg" : "bg-elevated text-ink")}>
                {r.label} <span className={cn("figure", r.key === why ? "text-bg/70" : "text-secondary")}>{r.at.length}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {/* above the picture, so a thumb on it hides nothing */}
      <div className="min-h-[4.75rem]" data-strip-readout>
        {d ? (
          <>
            <p className="flex items-baseline justify-between gap-3">
              <span className="text-body font-semibold text-ink">{d.when}</span>
              <span className="figure text-lede font-bold text-ink">{fmt(d.fp)}</span>
            </p>
            {d.box && <p className="figure mt-0.5 text-meta text-muted">{d.box}</p>}
            <p className="mt-0.5 line-clamp-3 text-meta text-secondary first-letter:uppercase">{d.facts.join(" · ")}</p>
          </>
        ) : (
          <>
            <p className="text-body font-semibold text-ink">{reason?.label}</p>
            <p role="status" className="figure mt-0.5 text-note text-ink" data-reason-says>{reason?.text}</p>
          </>
        )}
      </div>
      <div className="mt-2 grid grid-cols-[4.5rem_minmax(0,1fr)_2.75rem] gap-x-2" data-game-rows>
        <div aria-hidden="true">
          <div className="relative h-32">
            <span className="absolute left-0 translate-y-1/2 leading-tight" style={{ bottom: `${g.line.pct}%` }}>
              <span className={cn("figure block text-note font-bold", g.line.onTable ? "text-accent-text" : "text-ink")}>{fmt(g.line.value)}</span>
              {!g.line.onTable && <span className="block text-micro text-secondary">avg</span>}
            </span>
          </div>
          {g.rows.map((r) => (
            <p key={r.key} className="flex h-10 flex-col justify-end pb-0.5">
              <span className="text-meta font-semibold leading-tight text-ink">{r.label}</span>
              <span className="figure text-micro leading-tight text-secondary">{r.avgText} avg</span>
            </p>
          ))}
        </div>
        <div className="relative touch-pan-y select-none" data-scrub
          onPointerDown={(e) => (drag.current = { x: e.clientX, sel })}
          onPointerMove={pick}
          onPointerUp={() => (drag.current = null)}
          onPointerLeave={() => (drag.current = null)}
          onPointerCancel={() => {
            if (drag.current) setSel(drag.current.sel);
            drag.current = null;
          }}
        >
          {d && <span className="absolute -inset-y-1 rounded-[4px] bg-elevated transition-[left] duration-150 motion-reduce:transition-none" style={{ left: `${(sel / n) * 100}%`, width: `${100 / n}%` }} aria-hidden="true" />}
          <div className="relative flex h-32" aria-hidden="true">
            <span className={cn("absolute inset-x-0 h-0.5 translate-y-1/2 rounded-full", g.line.onTable ? "bg-accent" : "bg-secondary")} style={{ bottom: `${g.line.pct}%` }} />
            {g.dots.map((k) => (
              <Hang key={k.i} d={k} line={g.line} dim={dim(k.i)} />
            ))}
          </div>
          {g.rows.map((r) => (
            <div key={r.key} className="relative flex h-10 items-end border-b border-border pt-2" aria-hidden="true">
              <div className="relative flex h-full w-full items-end">
                {r.cells.map((c, i) => (
                  <span key={i} className={cn("flex h-full flex-1 items-end px-[1.5px]", FADE, dim(i) && "opacity-20")}>
                    <span className={cn("block w-full rounded-t-[2px]", c.above ? "bg-ink/85" : "bg-secondary/45")} style={{ height: `${c.pct}%`, minHeight: c.pct ? 2 : 0 }} />
                  </span>
                ))}
                <span className="absolute inset-x-0 border-t border-dashed border-ink/50" style={{ bottom: `${r.avgPct}%` }} />
              </div>
            </div>
          ))}
          <div ref={cells} role="group" aria-label="Games, oldest first" onKeyDown={onKey} className="absolute inset-0 flex">
            {g.dots.map((k) => (
              <button
                key={k.i}
                type="button"
                tabIndex={k.i === (sel ?? first) ? 0 : -1}
                aria-pressed={k.i === sel}
                aria-label={[`${k.when}: ${fmt(k.fp)}`, ...k.facts, ...g.rows.map((r) => `${r.label} ${r.cells[k.i].text}`)].join(", ")}
                onClick={() => setSel(k.i)}
                onFocus={() => setSel(k.i)}
                className="h-full flex-1 rounded-sm focus-visible:outline-2 focus-visible:outline-accent"
              />
            ))}
          </div>
        </div>
        <div aria-hidden="true">
          <div className="h-32" />
          {g.rows.map((r) => (
            <p key={r.key} className={cn("figure flex h-10 items-end justify-end pb-0.5 text-lede font-semibold leading-none", r.cells[sel]?.above ? "text-ink" : "text-muted")}>
              {r.cells[sel]?.text}
            </p>
          ))}
        </div>
        <span />
        <p className="mt-1 flex justify-between text-micro text-secondary" aria-hidden="true">
          <span>{g.from}</span>
          <span>{g.to}</span>
        </p>
      </div>
      {g.note && <p className="mt-3 text-note text-ink">{g.note}</p>}
      <figcaption className="sr-only">Last {n} played games for {name}</figcaption>
    </figure>
  );
}
