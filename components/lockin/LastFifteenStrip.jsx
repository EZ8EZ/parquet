"use client";
import { useState } from "react";
import { Segmented } from "@/components/ui/Segmented";
import { CHART_ACCENT, CHART_FAINT, CHART_FIELD, CHART_GRID, CHART_INK, CHART_MARK, CHART_NEUTRAL } from "@/lib/chart-colors";
import { cn } from "@/lib/ui";
import { fmt } from "@/lib/lockin/view";
import { AnnotationKey, AnnotationMark } from "./StateIcon";

const pctX = (v, W) => `${(v / W) * 100}%`;
const pctY = (v, H) => `${(v / H) * 100}%`;

function defaultIndex(g) {
  return g.now ? g.now.i : g.dots.length - 1;
}

const MADE_FILL = { scoring: CHART_ACCENT, rebounds: CHART_MARK, assists: CHART_FIELD, defence: CHART_INK, bonus: CHART_NEUTRAL };
const MODES = [
  { value: "score", label: "Score" },
  { value: "stats", label: "Stats" },
  { value: "minutes", label: "Minutes" },
];

const Key = ({ fill }) => (
  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
    <rect width="10" height="10" rx="2" fill={fill} />
  </svg>
);

/**
 * Last-15 bars (D230, D263). The same fifteen games three ways: the score, what it was made of, and
 * his minutes, with each opponent's defence rank under its bar. `g` is stripChart() output. A bar in the accent beat the reference
 * line (the score on the table, else his last-15 average); the last five sit on a shaded
 * strip. Tap or focus a bar for that game's line, with anything notable about it.
 */
export function LastFifteenStrip({ g, name }) {
  const [sel, setSel] = useState(() => defaultIndex(g));
  const [mode, setMode] = useState("score");
  const hasStats = g.made.length > 0;
  const ticks = mode === "minutes" ? g.minutes.ticks : g.ticks;
  const d = g.dots[sel] ?? g.dots[g.dots.length - 1];
  const refName = g.ref.kind === "table" ? `beat the ${fmt(g.ref.value)} on the table` : "above his average";
  return (
    <figure className="m-0">
      <p className="sr-only">{g.alt}</p>
      <Segmented label="What the bars show" options={hasStats ? MODES : MODES.filter((m) => m.value !== "stats")} value={mode} onChange={setMode} className="mb-2 bg-surface-2" />
      <div className="relative" style={{ aspectRatio: `${g.W} / ${g.H}` }}>
        <svg viewBox={`0 0 ${g.W} ${g.H}`} className="absolute inset-0 block h-full w-full" aria-hidden="true">
          <rect x={g.recent.x} y={g.plot.y0 - 2} width={g.recent.w} height={Math.max(0, g.plot.y1 - g.plot.y0 + 2)} fill={CHART_NEUTRAL} opacity="0.2" rx="3" />
          {ticks.map((t) => (
            <line key={t.value} x1={g.plot.x0} x2={g.plot.x1} y1={t.y} y2={t.y} stroke={CHART_GRID} strokeWidth="0.6" />
          ))}
          {mode === "stats" &&
            g.dots.map((p) => (
              <g key={p.i} opacity={p.i === sel ? 1 : 0.8}>
                {p.segs.map((s) => (
                  <rect key={s.key} x={p.barX} y={s.y} width={p.barW} height={Math.max(0.5, s.h - 0.8)} fill={MADE_FILL[s.key]} />
                ))}
                {/* his score, after turnovers and fouls */}
                <line x1={p.barX - 1.5} x2={p.barX + p.barW + 1.5} y1={p.scoreY} y2={p.scoreY} stroke={CHART_INK} strokeWidth="1.6" />
                {p.i === sel && <rect x={p.barX - 2} y={(p.segs.at(-1)?.y ?? p.barY) - 2} width={p.barW + 4} height={g.plot.y1 - (p.segs.at(-1)?.y ?? p.barY) + 3} rx="2" fill="none" stroke={CHART_INK} strokeWidth="1" />}
              </g>
            ))}
          {mode === "minutes" && g.dots.map((p) => <rect key={p.i} x={p.barX} y={p.minBar.y} width={p.barW} height={p.minBar.h} rx="2" fill={CHART_MARK} opacity={p.i === sel ? 1 : 0.6} />)}
          {mode === "score" && g.dots.map((p) => (
            <rect
              key={p.i}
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
          {mode === "minutes" ? (
            <line x1={g.plot.x0} x2={g.plot.x1} y1={g.minutes.y} y2={g.minutes.y} stroke={CHART_INK} strokeWidth="1.4" />
          ) : (
            <line x1={g.plot.x0} x2={g.plot.x1} y1={g.ref.y} y2={g.ref.y} stroke={CHART_ACCENT} strokeWidth="1.4" />
          )}
          {mode === "score" && g.rule && <line x1={g.plot.x0} x2={g.plot.x1} y1={g.rule.y} y2={g.rule.y} stroke={CHART_INK} strokeWidth="1.2" strokeDasharray="4 3" />}
          <g color={CHART_INK}>
            {g.markers.map((m) => (
              <AnnotationMark key={`${m.i}-${m.code}`} code={m.code} cx={m.cx} cy={m.cy} />
            ))}
          </g>
        </svg>
        {ticks.map((t) => (
          <span key={t.value} className="figure pointer-events-none absolute left-0 -translate-y-1/2 text-micro leading-none" style={{ top: pctY(t.y, g.H), color: CHART_FAINT }} aria-hidden="true">
            {t.value}
          </span>
        ))}
        {(mode === "minutes" ? [{ key: "min", y: g.minutes.y, text: `${fmt(g.minutes.avg)} avg` }] : mode === "stats" ? g.labels.filter((l) => l.key === "ref") : g.labels).map((l) => (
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
      {g.hasDefence && (
        <div className="relative mt-1 h-5 text-micro leading-none" aria-hidden="true" data-defence-strip>
          {g.dots.map((p) => (
            <span
              key={p.i}
              className={cn("figure absolute inset-y-0 flex items-center justify-center rounded-[3px]", p.defence?.soft ? "bg-border-strong font-semibold text-ink" : p.defence?.tough ? "text-ink ring-1 ring-inset ring-border-strong" : "text-secondary")}
              style={{ left: pctX(p.hitX + 0.6, g.W), width: pctX(p.hitW - 1.2, g.W) }}
            >
              {p.defence?.rank ?? "·"}
            </span>
          ))}
          <span className="absolute inset-y-0 flex items-center whitespace-nowrap text-secondary" style={{ left: pctX(g.plot.x1 + 6, g.W) }}>
            defence
          </span>
        </div>
      )}
      <div className="mt-1 flex justify-between text-micro text-muted" aria-hidden="true">
        <span>{g.dots[0].text.split(":")[0]}</span>
        <span>{g.dots[g.dots.length - 1].text.split(":")[0]}</span>
      </div>
      <p aria-live="polite" className="mt-2 min-h-12 rounded-control bg-surface-2 px-3 py-2 text-meta leading-snug text-ink" data-strip-readout>
        <span key={sel} className="swap-in block">
          <span className="figure font-semibold">{d?.text}</span>
          {d?.now && <span className="text-secondary"> · the score on the table</span>}
          {d?.details.map((t) => (
            <span key={t} className="block text-muted">
              {t}
            </span>
          ))}
          {d?.annotations.map((a) => (
            <span key={a.code + a.text} className="block text-muted">
              {a.text}
            </span>
          ))}
        </span>
      </p>
      {g.split && (
        <p className="mt-2 text-note text-muted" data-defence-split>
          <span className="figure font-semibold text-ink">{fmt(g.split.soft)}</span> a game against bottom-10 defences ({g.split.nSoft} games), <span className="figure font-semibold text-ink">{fmt(g.split.rest)}</span> against the rest ({g.split.nRest}).
        </p>
      )}
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-micro text-muted" aria-label="Key">
        {mode === "stats" &&
          g.made.map((p) => (
            <li key={p.key} className="flex items-center gap-1">
              <Key fill={MADE_FILL[p.key]} />
              {p.label}
            </li>
          ))}
        {mode === "stats" && <li>White line: final score, after turnovers and fouls</li>}
        {mode === "score" && (
          <>
            <li className="flex items-center gap-1">
              <Key fill={CHART_ACCENT} />
              {refName}
            </li>
            <li className="flex items-center gap-1">
              <Key fill={CHART_NEUTRAL} />
              below it
            </li>
            {g.rule && (
              <li className="flex items-center gap-1">
                <svg width="14" height="6" viewBox="0 0 14 6" aria-hidden="true">
                  <line x1="0" x2="14" y1="3" y2="3" stroke={CHART_INK} strokeWidth="1.2" strokeDasharray="4 3" />
                </svg>
                expected if held
              </li>
            )}
          </>
        )}
        <li>last {g.recent.n} shaded</li>
        {g.hasDefence && <li>defence: rank by points allowed, 1 is best, filled is bottom 10</li>}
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
