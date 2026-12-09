"use client";
import { useState } from "react";
import { CHART_ACCENT, CHART_FAINT, CHART_GRID, CHART_INK, CHART_MARK, CHART_NEUTRAL } from "@/lib/chart-colors";
import { fmt } from "@/lib/lockin/view";
import { AnnotationKey, AnnotationMark } from "./StateIcon";

const pctX = (v, W) => `${(v / W) * 100}%`;
const pctY = (v, H) => `${(v / H) * 100}%`;

/** Minutes per played game as stems from his last-10 average. `g` is minutesChart() output; tap a game for its line (D221). */
export function MinutesChart({ g }) {
  const [sel, setSel] = useState(g.points.length - 1);
  const d = g.points[sel] ?? g.points[g.points.length - 1];
  const jumps = g.points.some((p) => p.jump);
  return (
    <figure className="m-0" data-minutes-chart>
      <p className="sr-only">{g.alt}</p>
      <div className="relative" style={{ aspectRatio: `${g.W} / ${g.H}` }}>
        <svg viewBox={`0 0 ${g.W} ${g.H}`} className="absolute inset-0 block h-full w-full" aria-hidden="true">
          {g.ticks.map((t) => (
            <line key={t.value} x1={g.plot.x0} x2={g.plot.x1} y1={t.y} y2={t.y} stroke={CHART_GRID} strokeWidth="0.6" />
          ))}
          {d && <rect x={d.hitX} y={0} width={d.hitW} height={g.H} fill={CHART_NEUTRAL} opacity="0.18" />}
          <line x1={g.plot.x0} x2={g.plot.x1} y1={g.avg.y} y2={g.avg.y} stroke={CHART_INK} strokeWidth="1.2" strokeDasharray="4 3" />
          {g.points.map((p) => (
            <line key={`s${p.i}`} x1={p.cx} x2={p.cx} y1={g.avg.y} y2={p.cy} stroke={p.i === sel ? CHART_INK : CHART_MARK} strokeWidth={p.i === sel ? 1.8 : 1.2} />
          ))}
          {d && <circle key={`halo-${sel}`} className="pop" cx={d.cx} cy={d.cy} r="8" fill={CHART_ACCENT} opacity="0.25" />}
          <g color={CHART_INK}>
            {g.points.map((p) =>
              p.jump ? (
                <AnnotationMark key={p.i} code="minutes_jump" cx={p.cx} cy={p.cy} size={p.i === sel ? 4.4 : 3.6} />
              ) : (
                <circle key={p.i} cx={p.cx} cy={p.cy} r={p.i === sel ? 4.2 : 3} fill={CHART_MARK} stroke={p.i === sel ? CHART_INK : "none"} strokeWidth="1.2" />
              ),
            )}
          </g>
        </svg>
        {g.ticks.map((t) => (
          <span key={t.value} className="figure pointer-events-none absolute left-0 -translate-y-1/2 text-micro leading-none" style={{ top: pctY(t.y, g.H), color: CHART_FAINT }} aria-hidden="true">
            {t.value}
          </span>
        ))}
        <span className="figure pointer-events-none absolute -translate-y-1/2 whitespace-nowrap text-micro leading-none text-ink" style={{ top: pctY(g.avg.y, g.H), left: pctX(g.plot.x1 + 5, g.W) }} aria-hidden="true">
          {fmt(g.avg.value)} avg
        </span>
        {g.points.map((p) => (
          <button
            key={p.i}
            type="button"
            aria-pressed={p.i === sel}
            aria-label={p.text}
            onClick={() => setSel(p.i)}
            onFocus={() => setSel(p.i)}
            className="absolute top-0 h-full rounded-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
            style={{ left: pctX(p.hitX, g.W), width: pctX(p.hitW, g.W) }}
          />
        ))}
      </div>
      <p aria-live="polite" className="mt-1.5 min-h-5 text-meta leading-snug text-ink" data-minutes-readout>
        <span key={sel} className="swap-in inline-block figure">
          {d?.text}
        </span>
      </p>
      <figcaption className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-micro text-muted">
        <span className="flex items-center gap-1">
          <svg width="14" height="6" viewBox="0 0 14 6" aria-hidden="true">
            <line x1="0" x2="14" y1="3" y2="3" stroke={CHART_INK} strokeWidth="1.2" strokeDasharray="4 3" />
          </svg>
          average of his last {g.avg.n}
        </span>
        {jumps && (
          <span className="flex items-center gap-1 text-ink">
            <AnnotationKey code="minutes_jump" /> 5+ over his previous-10 average
          </span>
        )}
      </figcaption>
    </figure>
  );
}
