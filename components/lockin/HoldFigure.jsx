"use client";
import { useState } from "react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { CHART_ACCENT, CHART_FAINT, CHART_FIELD, CHART_GRID, CHART_INK, CHART_MARK, CHART_NEUTRAL } from "@/lib/chart-colors";
import { fmt } from "@/lib/lockin/view";
import { cn } from "@/lib/ui";

/**
 * The hold, drawn (D262). `g` is holdFigure(): left, the games left with the score worth locking each
 * at; right, 20 equally likely endings. The violet line is the score on the table: filled dots beat it,
 * hollow ones do not. Tap a game for his chance to play; the next one is read out already.
 */
export function HoldFigure({ g }) {
  const [sel, setSel] = useState(0);
  const px = (v) => `${(v / g.W) * 100}%`;
  const py = (v) => `${(v / g.H) * 100}%`;
  const c = g.cols[sel];
  return (
    <figure className="m-0" data-hold-figure>
      <p className="sr-only">{g.alt}</p>
      <div className="relative h-5 text-micro font-semibold text-secondary" aria-hidden="true">
        {g.cols.length > 0 && <span className="absolute left-0">{g.hasLines ? "Lock at" : "Games left"}</span>}
        <span className="absolute" style={{ left: px(g.ends.x0) }}>
          {g.ends.of} ways it could end
        </span>
      </div>
      <div className="relative" style={{ aspectRatio: `${g.W} / ${g.H}` }}>
        <svg viewBox={`0 0 ${g.W} ${g.H}`} className="absolute inset-0 block h-full w-full" aria-hidden="true">
          {g.ticks.map((t) => (
            <line key={t.value} x1={g.plot.x0} x2={g.plot.x1} y1={t.y} y2={t.y} stroke={CHART_GRID} strokeWidth="0.7" />
          ))}
          {c && <rect x={c.x0 + 1} width={c.x1 - c.x0 - 2} y="0" height={g.H} rx="8" fill={CHART_NEUTRAL} opacity="0.35" />}
          <line x1={g.plot.x0} x2={g.plot.x1} y1={g.x.y} y2={g.x.y} stroke={CHART_ACCENT} strokeWidth="2" />
          {g.cols.map((k) => k.lineY != null && <line key={k.key} x1={k.x0 + 5} x2={k.x1 - 5} y1={k.lineY} y2={k.lineY} stroke={CHART_INK} strokeWidth="2.4" strokeLinecap="round" />)}
          {g.ends.dots.map((d, i) => (
            <circle key={i} cx={d.cx} cy={d.cy} r={d.up ? g.r : g.r - 0.7} fill={d.up ? CHART_FIELD : "none"} stroke={d.up ? "none" : CHART_MARK} strokeWidth="1.4" />
          ))}
        </svg>
        {g.ticks.map((t) => (
          <span key={t.value} className="figure pointer-events-none absolute left-0 -translate-y-1/2 text-micro leading-none" style={{ top: py(t.y), color: CHART_FAINT }} aria-hidden="true">
            {t.value}
          </span>
        ))}
        <span className="figure pointer-events-none absolute left-0 -translate-y-1/2 text-micro font-bold leading-none text-accent-text" style={{ top: py(g.x.y) }} aria-hidden="true">
          {g.x.text}
        </span>
        {g.cols.map((k, i) => (
          <button
            key={k.key}
            type="button"
            aria-pressed={i === sel}
            aria-label={`${k.text}: ${k.say}`}
            onClick={() => setSel(i)}
            className="absolute inset-y-0 rounded-control focus-visible:outline-2 focus-visible:outline-accent"
            style={{ left: px(k.x0), width: px(k.x1 - k.x0) }}
          />
        ))}
        {g.cols.map((k) => (
          <span key={k.key} className="pointer-events-none absolute inset-y-0" style={{ left: px(k.x0), width: px(k.x1 - k.x0) }} aria-hidden="true">
            {k.line != null && (
              <span className={cn("figure absolute inset-x-0 text-center text-micro font-bold text-ink", k.labelBelow ? "mt-1" : "-mt-1 -translate-y-full")} style={{ top: py(k.lineY) }}>
                {fmt(k.line)}+
              </span>
            )}
            {k.mark && <span className={cn("absolute inset-x-0 bottom-2 text-center text-micro font-semibold", k.mark === "Out" ? "text-warn" : "text-secondary")}>{k.mark}</span>}
            {k.handover && (
              <span className="absolute inset-x-0 flex -translate-y-1/2 justify-center" style={{ top: py(k.faceY) }}>
                <PlayerAvatar name={k.handover.name} playerId={k.handover.playerId} size="sm" decorative />
              </span>
            )}
          </span>
        ))}
      </div>
      <div className="relative h-9 text-micro leading-tight" aria-hidden="true">
        {g.cols.map((k, i) => (
          <span key={k.key} className="absolute top-1 overflow-hidden text-center" style={{ left: px(k.x0), width: px(k.x1 - k.x0) }}>
            <span className={cn("block font-semibold", i === sel ? "text-ink" : "text-muted")}>{k.day}</span>
            <span className="line-clamp-1 text-secondary">{k.where}</span>
          </span>
        ))}
        <span className="absolute right-0 top-1" style={{ left: px(g.ends.x0) }}>
          <span className="font-semibold text-info">{g.ends.above} above</span>
          <span className="text-secondary">{g.ends.even > 0 && ` · ${g.ends.even} even`} · {g.ends.below} below</span>
          {g.ends.none > 0 && <span className="block text-secondary">{g.ends.none} no score</span>}
        </span>
      </div>
      {c && (
        <p aria-live="polite" className="mt-1 text-meta text-muted" data-hold-readout>
          <span key={c.key} className="swap-in block">
            <span className="font-semibold text-ink">{c.text}</span> · {c.read}
          </span>
        </p>
      )}
    </figure>
  );
}
