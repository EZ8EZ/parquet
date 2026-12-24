"use client";
import { useState } from "react";
import { inTen } from "@/lib/trade/desk";
import { cn } from "@/lib/ui";

const points = (x) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(1)}`;
const pct = (x) => `${(100 * x).toFixed(1)}%`;
const FILL = { you: "bg-accent", them: "bg-them" };
const TEXT = { you: "text-accent-text", them: "text-them-text" };

/** Title odds after the deal, and what they were. */
function Odds({ who, name, title }) {
  const moved = pct(title.to) !== pct(title.from);
  return (
    <div className="flex min-w-0 flex-col justify-end">
      <p className={cn("text-note font-semibold leading-tight", TEXT[who])}>{name}</p>
      <p className="figure text-display font-bold tracking-tight text-ink">{pct(title.to)}</p>
      <p className="figure text-note text-muted">{moved ? `from ${pct(title.from)}` : "about the same"}</p>
    </div>
  );
}

const BAR = 40;
const LABEL = 22;
/** One team's bars, up or down from its zero line, with only as much room each way as they need. */
function Bars({ who, seasons, max }) {
  const bars = seasons.map((s) => ({ ...s, h: s.way === "even" || s.way === "same" ? 0 : Math.max(4, (Math.abs(s.points) / max) * BAR), down: s.way === "down" }));
  const room = (list) => (list.length ? Math.max(...list.map((b) => b.h)) + LABEL : 6);
  const zero = room(bars.filter((b) => !b.down));
  return (
    <div className="relative grid" style={{ height: zero + room(bars.filter((b) => b.down)), gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}>
      <span className="absolute inset-x-0 h-px bg-border-strong" style={{ top: zero }} />
      {bars.map((b, i) => (
        <div key={i} className="relative">
          {b.h > 0 && (
            <span
              className={cn("absolute left-1/2 w-8 -translate-x-1/2 transition-[height,top] duration-200 motion-reduce:transition-none", FILL[who], b.down ? "rounded-b-[4px]" : "rounded-t-[4px]")}
              style={{ height: b.h, top: b.down ? zero : zero - b.h }}
            />
          )}
          <span className={cn("figure absolute inset-x-0 text-center leading-4", b.h ? "text-body font-bold text-ink" : "text-note font-medium text-muted")} style={{ top: b.down ? zero + b.h + 4 : zero - b.h - 20 }}>
            {b.h ? points(b.points) : b.way}
          </span>
        </div>
      ))}
    </div>
  );
}

const says = (s) => (s.way === "same" ? "no change" : s.way === "even" ? "too close to call" : `${inTen(s.chance)} chance of ${s.way === "up" ? "more" : "fewer"} points`);

/**
 * THE SHAPE OF A DEAL (D269): what it does to each lineup's points a week this season and the next three,
 * yours above, theirs below, on one scale. Tap a season for how sure it is.
 */
export function ShapeChart({ labels, you, them, youName, themName, live, hasPicks }) {
  const rows = [["you", youName, you], ...(them ? [["them", themName, them]] : [])].map(([who, name, side]) => ({ who, name, side, seasons: live ? [side.now, ...side.later] : side.later }));
  const shown = live ? labels : labels.slice(1);
  const [picked, setPicked] = useState(0);
  const sel = Math.min(picked, shown.length - 1);
  const max = Math.max(4, ...rows.flatMap((r) => r.seasons.map((s) => Math.abs(s.points))));
  const mine = rows[0].seasons[sel];
  const paper = live && sel === 0 ? you.now.paper : null;
  return (
    <section aria-label="What it does to each lineup" className="rounded-card bg-surface p-4" data-shape>
      {live && (
        <>
          <h2 className="text-lede font-semibold text-ink">Title odds this season</h2>
          <div className="mt-2 grid grid-cols-2 gap-4">
            {rows.map((r) => (
              <Odds key={r.who} who={r.who} name={r.name} title={r.side.now.title} />
            ))}
          </div>
        </>
      )}
      <h2 className={cn("text-lede font-semibold text-ink", live && "mt-5")}>Lineup points a week</h2>
      <div className="relative mt-2">
        <span
          aria-hidden="true"
          className="absolute -inset-y-1 rounded-control bg-elevated transition-[left] duration-150 motion-reduce:transition-none"
          style={{ left: `${(100 * sel) / shown.length}%`, width: `${100 / shown.length}%` }}
        />
        <div aria-hidden="true" className="relative">
          {rows.map((r, i) => (
            <div key={r.who}>
              <p className={cn("pl-1.5 text-note font-semibold", TEXT[r.who], i > 0 && "mt-2")}>{r.name}</p>
              <Bars who={r.who} seasons={r.seasons} max={max} />
            </div>
          ))}
          <div className="mt-1.5 grid" style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}>
            {shown.map((l, i) => (
              <span key={l} className={cn("figure text-center text-meta", i === sel ? "font-semibold text-ink" : "text-secondary")}>{l}</span>
            ))}
          </div>
        </div>
        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}>
          {shown.map((l, i) => (
            <button
              key={l}
              type="button"
              aria-pressed={i === sel}
              aria-label={[l, ...rows.map((r) => `${r.name} ${points(r.seasons[i].points)}, ${says(r.seasons[i])}`)].join(". ")}
              onClick={() => setPicked(i)}
              className="rounded-control focus-visible:outline-2 focus-visible:outline-accent"
            />
          ))}
        </div>
      </div>
      <div className="mt-3 rounded-control bg-surface-2 p-3" aria-live="polite">
        <p className="text-body font-semibold text-ink">{shown[sel]}{rows[0].name !== "You" && `, ${rows[0].name}`}: {says(mine)}</p>
        <p className="figure mt-0.5 text-note text-muted">
          {mine.way === "same" ? "The best seven stays as it is." : `8 in 10 trades like it land between ${points(mine.low)} and ${points(mine.high)}.`}
          {paper != null && Math.abs(paper - mine.points) >= 3 && ` Player for player it's ${points(paper)}; only the best seven count.`}
          {hasPicks && !(live && sel === 0) && " Firsts count by their chance of a top-6 pick, later rounds as the average of past ones."}
        </p>
      </div>
    </section>
  );
}
