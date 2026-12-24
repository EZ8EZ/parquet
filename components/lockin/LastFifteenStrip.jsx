"use client";
import { useState } from "react";
import { Segmented } from "@/components/ui/Segmented";
import { CHART_ACCENT, CHART_FAINT, CHART_GRID, CHART_INK, CHART_NEUTRAL } from "@/lib/chart-colors";
import { cn } from "@/lib/ui";
import { fmt } from "@/lib/lockin/view";
import { GameRows } from "./GameRows";
import { AnnotationKey, AnnotationMark } from "./StateIcon";

const pctX = (v, W) => `${(v / W) * 100}%`;
/** Padding that keeps a line of text to the width of the score bars. */
const underBars = (g) => ({ paddingLeft: pctX(g.plot.x0, g.W), paddingRight: pctX(g.W - g.plot.x1, g.W) });
const pctY = (v, H) => `${(v / H) * 100}%`;

function defaultIndex(g) {
  return g.now ? g.now.i : g.dots.length - 1;
}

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

function ScoreBars({ g, sel, setSel }) {
  return (
    <>
      <div className="relative" style={{ aspectRatio: `${g.W} / ${g.H}` }}>
        <svg viewBox={`0 0 ${g.W} ${g.H}`} className="absolute inset-0 block h-full w-full" aria-hidden="true">
          <rect x={g.recent.x} y={g.plot.y0 - 2} width={g.recent.w} height={Math.max(0, g.plot.y1 - g.plot.y0 + 2)} fill={CHART_NEUTRAL} opacity="0.2" rx="3" />
          {g.ticks.map((t) => (
            <line key={t.value} x1={g.plot.x0} x2={g.plot.x1} y1={t.y} y2={t.y} stroke={CHART_GRID} strokeWidth="0.6" />
          ))}
          {g.dots.map((p) => (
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
    </>
  );
}

/** Which team each game was for, under its bars, when some were for an old one (D268). */
function Teams({ g, view }) {
  return (
    <div data-old-team>
      <div className={cn("mt-1.5 flex gap-0.5", view && "pl-20 pr-[3.25rem]")} style={view ? undefined : underBars(g)} aria-hidden="true">
        {g.teams.runs.map((r, i) => (
          <span key={i} className={cn("min-w-0 border-t-2 pt-0.5 text-center text-micro font-semibold leading-tight", r.old ? "border-dashed border-secondary text-secondary" : "border-ink text-ink")} style={{ flex: `${r.n} 1 0%` }}>
            {r.n > 1 ? r.team : "\u00a0"}
          </span>
        ))}
      </div>
      <p className="mt-2 text-note text-ink">{g.teams.text}</p>
    </div>
  );
}

/** The chosen game in words, above the bars so a tap changes something in view. */
function Readout({ d, box }) {
  const more = [box ? null : d.margin, d.oldTeam, d.opponentText, ...d.annotations.map((a) => a.text)].filter(Boolean);
  const when = d.text.split(": ")[0];
  return (
    <div aria-live="polite" className={cn("mb-3", box ? "min-h-[4.75rem]" : "min-h-[3.75rem]")} data-strip-readout>
      <div key={d.i} className="swap-in">
        <p className="flex items-baseline justify-between gap-3">
          <span className="text-body font-semibold text-ink">{when}</span>
          <span className="figure text-body font-semibold text-ink">{fmt(d.fp)} score · {fmt(d.minutes)} min</span>
        </p>
        {box && d.box && <p className="figure mt-0.5 text-meta text-muted">{d.box}</p>}
        <p className="mt-0.5 line-clamp-2 text-meta text-muted first-letter:uppercase">
          {d.now ? "The score on the table. " : ""}
          {[box ? d.margin : null, ...more].filter(Boolean).join(" \u00b7 ")}
        </p>
      </div>
    </div>
  );
}

/**
 * The last 15 games three ways (D230, D267): the score against the one on the table, every stat on a
 * row of its own, and minutes beside what he did with them. One game is chosen across all three.
 * `g` is stripChart() output.
 */
export function LastFifteenStrip({ g, name }) {
  const [sel, setSel] = useState(() => defaultIndex(g));
  const [mode, setMode] = useState("score");
  const d = g.dots[sel] ?? g.dots[g.dots.length - 1];
  const view = g.rows[mode];
  const refName = g.ref.kind === "table" ? `beat the ${fmt(g.ref.value)} on the table` : "above his average";
  return (
    <figure className="m-0">
      <p className="sr-only">{g.alt}</p>
      <Segmented label="What the bars show" options={g.rows.stats.rows.length ? MODES : MODES.filter((m) => m.value !== "stats")} value={mode} onChange={setMode} className="mb-3 bg-surface-2" />
      <Readout d={d} box={mode === "score"} />
      {view ? <GameRows rows={view.rows} dots={g.dots} sel={d.i} onSelect={setSel} tall={mode === "minutes"} /> : <ScoreBars g={g} sel={sel} setSel={setSel} />}
      <div className={cn("mt-1 flex justify-between text-micro text-muted", view && "pl-20 pr-[3.25rem]")} style={view ? undefined : underBars(g)} aria-hidden="true">
        <span>{g.dots[0].text.split(/ (?:at|vs) /)[0]}</span>
        <span>{g.dots[g.dots.length - 1].text.split(/ (?:at|vs) /)[0]}</span>
      </div>
      {g.teams && <Teams g={g} view={view} />}
      {view?.note && (
        <p className="mt-3 text-note text-ink" data-rows-note>
          {view.note}
        </p>
      )}
      {!view && g.split && (
        <p className="mt-2 text-note text-muted" data-matchup-split>
          <span className="figure font-semibold text-ink">{fmt(g.split.soft)}</span> a game against the 10 softest opponents ({g.split.nSoft} games), <span className="figure font-semibold text-ink">{fmt(g.split.rest)}</span> against the rest ({g.split.nRest}).
        </p>
      )}
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-micro text-muted" aria-label="Key">
        {view && (
          <>
            <li className="flex items-center gap-1">
              <Key fill={CHART_ACCENT} />
              above his average
            </li>
            {mode === "minutes" && <li>per minute: league points for each minute played</li>}
          </>
        )}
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
        {!view && <li>last {g.recent.n} shaded</li>}
        {!view && g.legend.map((l) => (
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
