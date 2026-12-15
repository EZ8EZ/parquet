"use client";
import { useState } from "react";
import { CHART_ACCENT, CHART_FAINT, CHART_GRID, CHART_INK, CHART_NEUTRAL } from "@/lib/chart-colors";
import { fmt } from "@/lib/lockin/view";
import { AnnotationKey, AnnotationMark } from "./StateIcon";

const pctX = (v, W) => `${(v / W) * 100}%`;
const pctY = (v, H) => `${(v / H) * 100}%`;

function defaultIndex(g) {
  return g.now ? g.now.i : g.dots.length - 1;
}

/**
 * Last-15 bars (D230). `g` is stripChart() output. A bar in the accent beat the reference
 * line (the score on the table, else his last-15 average); the last five sit on a shaded
 * strip. Tap or focus a bar for that game's line, with anything notable about it.
 */
export function LastFifteenStrip({ g, name }) {
  const [sel, setSel] = useState(() => defaultIndex(g));
  const d = g.dots[sel] ?? g.dots[g.dots.length - 1];
  const refName = g.ref.kind === "table" ? `beat the ${fmt(g.ref.value)} on the table` : "above his average";
  return (
    <figure className="m-0">
      <p className="sr-only">{g.alt}</p>
      <div className="relative" style={{ aspectRatio: `${g.W} / ${g.H}` }}>
        <svg viewBox={`0 0 ${g.W} ${g.H}`} className="absolute inset-0 block h-full w-full" aria-hidden="true">
          <rect x={g.recent.x} y={g.plot.y0 - 2} width={g.recent.w} height={Math.max(0, g.plot.y1 - g.plot.y0 + 2)} fill={CHART_NEUTRAL} opacity="0.2" rx="3" />
          {g.ticks.map((t) => (
            <line key={t.value} x1={g.plot.x0} x2={g.plot.x1} y1={t.y} y2={t.y} stroke={CHART_GRID} strokeWidth="0.6" />
          ))}
          {g.dots.map((p) => (
            <rect
              key={p.i}
              className="bar-grow-y"
              x={p.barX}
              y={p.barY}
              width={p.barW}
              height={p.barH}
              rx="2"
              fill={p.beat || p.now ? CHART_ACCENT : CHART_NEUTRAL}
              opacity={p.now ? 0.55 : p.i === sel ? 1 : 0.85}
              stroke={p.i === sel || p.now ? CHART_INK : "none"}
              strokeWidth={p.i === sel ? 1.4 : 1}
              strokeDasharray={p.now && p.i !== sel ? "3 2" : undefined}
            />
          ))}
          <line x1={g.plot.x0} x2={g.plot.x1} y1={g.ref.y} y2={g.ref.y} stroke={CHART_ACCENT} strokeWidth="1.4" />
          {g.rule && <line x1={g.plot.x0} x2={g.plot.x1} y1={g.rule.y} y2={g.rule.y} stroke={CHART_INK} strokeWidth="1.2" strokeDasharray="4 3" />}
          <g color={CHART_INK}>
            {g.markers.map((m) => (
              <AnnotationMark key={`${m.i}-${m.code}`} code={m.code} cx={m.cx} cy={m.cy} />
            ))}
          </g>
        </svg>
        {g.ticks.map((t) => (
          <span key={t.value} className="figure pointer-events-none absolute left-0 -translate-y-1/2 text-micro leading-none" style={{ top: pctY(t.y, g.H), color: CHART_FAINT }} aria-hidden="true">
            {t.value}
          </span>
        ))}
        {g.labels.map((l) => (
          <span
            key={l.key}
            className="figure pointer-events-none absolute -translate-y-1/2 whitespace-nowrap text-micro font-semibold leading-none"
            style={{ top: pctY(l.y, g.H), left: pctX(g.plot.x1 + 6, g.W), color: l.key === "ref" ? CHART_ACCENT : CHART_INK }}
            aria-hidden="true"
          >
            {l.text}
          </span>
        ))}
        {g.dots.map((p) => (
          <button
            key={p.i}
            type="button"
            aria-pressed={p.i === sel}
            aria-label={p.text + (p.annotations.length ? `. ${p.annotations.map((a) => a.text).join(". ")}` : "")}
            onClick={() => setSel(p.i)}
            onFocus={() => setSel(p.i)}
            className="absolute top-0 h-full rounded-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
            style={{ left: pctX(p.hitX, g.W), width: pctX(p.hitW, g.W) }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-micro text-muted" aria-hidden="true">
        <span>{g.dots[0].text.split(":")[0]}</span>
        <span>{g.dots[g.dots.length - 1].text.split(":")[0]}</span>
      </div>
      <p aria-live="polite" className="mt-2 min-h-12 rounded-control bg-surface-2 px-3 py-2 text-meta leading-snug text-ink" data-strip-readout>
        <span key={sel} className="swap-in block">
          <span className="figure font-semibold">{d?.text}</span>
          {d?.now && <span className="text-secondary"> · the score on the table</span>}
          {d?.annotations.map((a) => (
            <span key={a.code + a.text} className="block text-muted">
              {a.text}
            </span>
          ))}
        </span>
      </p>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-micro text-muted" aria-label="Key">
        <li className="flex items-center gap-1">
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <rect width="10" height="10" rx="2" fill={CHART_ACCENT} />
          </svg>
          {refName}
        </li>
        <li className="flex items-center gap-1">
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <rect width="10" height="10" rx="2" fill={CHART_NEUTRAL} />
          </svg>
          below it
        </li>
        <li className="flex items-center gap-1">
          <svg width="12" height="10" viewBox="0 0 12 10" aria-hidden="true">
            <rect width="12" height="10" rx="2" fill={CHART_NEUTRAL} opacity="0.35" />
          </svg>
          last {g.recent.n} shaded
        </li>
        {g.rule && (
          <li className="flex items-center gap-1">
            <svg width="14" height="6" viewBox="0 0 14 6" aria-hidden="true">
              <line x1="0" x2="14" y1="3" y2="3" stroke={CHART_INK} strokeWidth="1.2" strokeDasharray="4 3" />
            </svg>
            expected if held
          </li>
        )}
        {g.legend.map((l) => (
          <li key={l.code} className="flex items-center gap-1 text-ink">
            <AnnotationKey code={l.code} />
            {l.label}
          </li>
        ))}
      </ul>
      <figcaption className="sr-only">Last {g.dots.length} played games for {name}</figcaption>
    </figure>
  );
}
