"use client";
import { cn } from "@/lib/ui";

/**
 * The same games as rows of bars, one stat a row (D267). The chosen game is one band down every row
 * with its numbers at the right. Drag across or tap to change game; the buttons carry the words.
 */
export function GameRows({ rows, dots, sel, onSelect, tall = false }) {
  const n = dots.length;
  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - box.left) / box.width) * n);
    if (i >= 0 && i < n && i !== sel) onSelect(i);
  };
  const h = tall ? "h-16" : "h-10";
  return (
    <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_2.75rem] gap-x-2" data-game-rows>
      <div aria-hidden="true">
        {rows.map((r) => (
          <p key={r.key} className={cn("flex flex-col justify-end pb-0.5", h)}>
            <span className="text-meta font-semibold leading-tight text-ink">{r.label}</span>
            <span className="figure text-micro leading-tight text-secondary">{r.avgText} avg</span>
          </p>
        ))}
      </div>
      <div className="relative touch-pan-y" onPointerMove={(e) => (e.pointerType !== "mouse" || e.buttons) && pick(e)}>
        <span className="absolute -inset-y-1 rounded-[4px] bg-elevated transition-[left] duration-150 motion-reduce:transition-none" style={{ left: `${(sel / n) * 100}%`, width: `${100 / n}%` }} aria-hidden="true" />
        {rows.map((r) => (
          <div key={r.key} className={cn("relative flex items-end border-b border-border pt-2", h)} aria-hidden="true">
            <div className="relative flex h-full w-full items-end">
              {r.cells.map((c, i) => (
                <span key={i} className="flex h-full flex-1 items-end px-[1.5px]">
                  <span className={cn("block w-full rounded-t-[2px]", c.above ? "bg-accent" : "bg-muted/50")} style={{ height: `${c.pct}%`, minHeight: c.pct ? 2 : 0 }} />
                </span>
              ))}
              <span className="absolute inset-x-0 border-t border-dashed border-ink/60" style={{ bottom: `${r.avgPct}%` }} />
            </div>
          </div>
        ))}
        <div className="absolute inset-0 flex">
          {dots.map((d) => (
            <button
              key={d.i}
              type="button"
              aria-pressed={d.i === sel}
              aria-label={[d.text, ...rows.map((r) => `${r.label} ${r.cells[d.i].text}`)].join(", ")}
              onClick={() => onSelect(d.i)}
              onFocus={() => onSelect(d.i)}
              className="h-full flex-1 rounded-sm focus-visible:outline-2 focus-visible:outline-accent"
            />
          ))}
        </div>
      </div>
      <div aria-hidden="true">
        {rows.map((r) => (
          <p key={r.key} className={cn("figure flex items-end justify-end pb-0.5 text-lede font-semibold leading-none", h, r.cells[sel].above ? "text-ink" : "text-muted")}>
            {r.cells[sel].text}
          </p>
        ))}
      </div>
    </div>
  );
}
