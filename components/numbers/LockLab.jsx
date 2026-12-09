"use client";
import { useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { cn } from "@/lib/ui";
import { teamColor } from "@/lib/teamColors";
import { CountUp } from "@/components/ui/Motion";

const f1 = (x) => (x == null ? "—" : (Math.round(x * 10) / 10).toFixed(1));
const pct = (x) => (x == null ? "—" : `${Math.round(x * 100)}%`);
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

/** How each leaders board shows its number. */
const SHOW = {
  risers: (p) => `${signed(p.gap)}`,
  fallers: (p) => `${signed(p.gap)}`,
  premium: (p) => `+${f1(p.premium)}`,
  ceiling: (p) => f1(p.p90),
  boom: (p) => pct(p.boom),
  week: (p) => f1(p.week),
};

// the chart's frame (SVG units)
const W = 340, H = 250, L = 34, R = 10, T = 14, B = 30;

/**
 * Sleeper's average (across) against how far lock value sits over or under what that average usually
 * brings (up, in points), one dot per player in his owner's colour. Above zero: worth more in lock-in
 * than Sleeper's number says; below: less. Tap near a dot to open that player; the leaders below and
 * the search do the same, so the chart is never the only way in.
 */
function Scatter({ players, selected, onPick, labels }) {
  const ref = useRef(null);
  const xMax = Math.ceil(Math.max(...players.map((p) => p.avg)) / 10) * 10 || 10;
  const hi = Math.max(1, ...players.map((p) => p.vsTypical));
  const lo = Math.min(-1, ...players.map((p) => p.vsTypical));
  const step = hi - lo > 16 ? 4 : 2;
  const yMax = Math.ceil(hi / step) * step;
  const yMin = Math.floor(lo / step) * step;
  const x = (v) => L + (v / xMax) * (W - L - R);
  const y = (v) => T + ((yMax - v) / (yMax - yMin)) * (H - T - B);
  const pts = useMemo(() => players.map((p) => ({ p, cx: x(p.avg), cy: y(p.vsTypical) })), [players, xMax, yMax]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (e) => {
    const svg = ref.current;
    if (!svg) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    let best = null;
    let bd = 22 * 22;
    for (const q of pts) {
      const dd = (q.cx - pt.x) ** 2 + (q.cy - pt.y) ** 2;
      if (dd < bd) {
        bd = dd;
        best = q.p;
      }
    }
    if (best) onPick(best.pid);
  };
  const ticksX = Array.from({ length: xMax / 10 + 1 }, (_, i) => i * 10);
  const ticksY = Array.from({ length: (yMax - yMin) / step + 1 }, (_, i) => yMax - i * step);
  const sel = pts.find((q) => q.p.pid === selected);
  const nameAt = (q, text, bold) => {
    const right = q.cx < W - 90;
    return (
      <text x={right ? q.cx + 6 : q.cx - 6} y={q.cy - 6} textAnchor={right ? "start" : "end"} fontSize={bold ? 10 : 8.5} fontWeight={bold ? 700 : 600} fill={bold ? "var(--color-ink)" : "var(--color-secondary)"}>
        {text}
      </text>
    );
  };
  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="block w-full touch-manipulation select-none" onPointerDown={pick} role="img" aria-label="Every player's Sleeper average against how far his lock value sits over or under what that average usually brings. Players above zero are worth more in lock-in than their average says." data-lab-scatter>
      {/* over the line is worth more here, under it less */}
      <rect x={L} y={T} width={W - L - R} height={y(0) - T} fill="var(--color-positive)" opacity="0.06" />
      <rect x={L} y={y(0)} width={W - L - R} height={H - B - y(0)} fill="var(--color-negative)" opacity="0.06" />
      {ticksY.map((t) => (
        <g key={`y${t}`}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--color-accent)" : "var(--color-border)"} strokeWidth={t === 0 ? 1.2 : 0.6} strokeDasharray={t === 0 ? "4 3" : undefined} />
          <text x={L - 6} y={y(t) + 3} textAnchor="end" fontSize="9" fill="var(--color-muted)">
            {t > 0 ? `+${t}` : t < 0 ? `−${-t}` : "0"}
          </text>
        </g>
      ))}
      <text x={W - R - 2} y={y(0) - 4} textAnchor="end" fontSize="8.5" fill="var(--color-accent-text)">
        typical for his average
      </text>
      {ticksX.map((t) => (
        <text key={`x${t}`} x={x(t)} y={H - B + 13} textAnchor="middle" fontSize="9" fill="var(--color-muted)">
          {t}
        </text>
      ))}
      <text x={(L + W - R) / 2} y={H - 3} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="var(--color-secondary)">
        Sleeper average →
      </text>
      <text x={9} y={(T + H - B) / 2} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="var(--color-secondary)" transform={`rotate(-90 9 ${(T + H - B) / 2})`}>
        Lock-in worth, pts ↑
      </text>
      {pts.map(({ p, cx, cy }) => (
        <circle key={p.pid} cx={cx} cy={cy} r={p.mine ? 3.6 : 3} fill={teamColor(p.rosterId)} fillOpacity={selected && p.pid !== selected ? 0.5 : 0.9} stroke={p.mine ? "var(--color-ink)" : "none"} strokeWidth="1" />
      ))}
      {labels.map((pid) => {
        const q = pts.find((z) => z.p.pid === pid);
        return q && pid !== selected ? <g key={`l${pid}`}>{nameAt(q, q.p.name.split(" ").at(-1), false)}</g> : null;
      })}
      {sel && (
        <g pointerEvents="none">
          <circle key={`ring-${sel.p.pid}`} className="pop" cx={sel.cx} cy={sel.cy} r="7" fill="none" stroke="var(--color-ink)" strokeWidth="1.5" />
          <circle cx={sel.cx} cy={sel.cy} r="4" fill={teamColor(sel.p.rosterId)} />
          {nameAt(sel, sel.p.name, true)}
        </g>
      )}
    </svg>
  );
}

/** A stat on the player card: the figure large, its name small, an optional note under it. */
function Tile({ label, value, n = null, format = f1, note, tone }) {
  return (
    <div className="rounded-control bg-surface-2 px-3 py-2">
      <p className="text-micro text-secondary">{label}</p>
      <p className={cn("figure text-lede font-bold", tone ?? "text-ink")}>{n != null ? <CountUp value={n} format={format} /> : value}</p>
      {note && <p className="text-micro text-muted">{note}</p>}
    </div>
  );
}

/** One player's lock-in stat line (D220). */
function PlayerCard({ p, total }) {
  const lo = p.p10 ?? 0;
  const hi = p.p90 ?? p.value;
  const span = Math.max(60, Math.ceil(hi / 10) * 10);
  const at = (v) => `${Math.max(0, Math.min(100, (v / span) * 100))}%`;
  return (
    <div className="rounded-card bg-surface p-4" data-lab-card={p.pid} aria-live="polite">
      <div key={p.pid} className="swap-in flex items-center gap-3">
        <PlayerAvatar name={p.name} team={p.nba} playerId={p.pid} size="md" decorative />
        <div className="min-w-0">
          <p className="text-lede font-bold text-ink">{p.name}</p>
          <p className="text-micro text-secondary">
            <span className="font-semibold text-accent-text">{p.pos}</span> · {p.nba ?? "FA"} ·{" "}
            <span className="inline-flex items-center gap-1">
              <span aria-hidden="true" className="size-2 rounded-full" style={{ background: teamColor(p.rosterId) }} />
              {p.mine ? "Your team" : p.team}
            </span>
          </p>
        </div>
      </div>
      <p key={`v-${p.pid}`} className="swap-in mt-3 text-note text-ink" data-lab-verdict>
        {p.gap > 0 ? (
          <>
            Lock-in ranks him <span className="font-bold text-positive">{p.gap} places higher</span> than Sleeper does: No. {p.lockRank} against No. {p.sleeperRank} of {total}.
          </>
        ) : p.gap < 0 ? (
          <>
            Lock-in ranks him <span className="font-bold text-negative">{-p.gap} places lower</span> than Sleeper does: No. {p.lockRank} against No. {p.sleeperRank} of {total}.
          </>
        ) : (
          <>Lock-in and Sleeper agree: No. {p.lockRank} of {total}.</>
        )}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Tile label="Sleeper average" n={p.avg} note={`No. ${p.sleeperRank}`} />
        <Tile label="Lock value" n={p.value} note={`No. ${p.lockRank}`} tone="text-accent-text" />
        <Tile label="Lock premium" n={p.premium} format={(x) => `+${f1(x)}`} note="from his spread" />
        <Tile label="Boom / bust" value={`${pct(p.boom)} / ${pct(p.bust)}`} note="last 30 games" />
      </div>
      {/* his range: a bad game to a big one, with his level marked */}
      <div className="mt-3" data-lab-range>
        <div className="flex items-baseline justify-between text-micro text-secondary">
          <span>Range, bad game to big game</span>
          <span className="figure text-ink">
            {f1(p.p10)}–{f1(p.p90)}
          </span>
        </div>
        <div className="relative mt-1.5 h-2.5 rounded-full bg-surface-2">
          <span className="absolute inset-y-0 rounded-full transition-[left,width] duration-500 ease-out motion-reduce:transition-none" style={{ left: at(lo), width: `calc(${at(hi)} - ${at(lo)})`, background: `linear-gradient(90deg, color-mix(in oklab, ${teamColor(p.rosterId)} 35%, transparent), ${teamColor(p.rosterId)})` }} />
          <span className="absolute -top-1 h-[18px] w-0.5 rounded-full bg-ink transition-[left] duration-500 ease-out motion-reduce:transition-none" style={{ left: at(p.avg) }} title="Sleeper average" />
        </div>
      </div>
      <p className="mt-3 text-micro text-secondary">
        This week: {p.games ?? 0} {p.games === 1 ? "game" : "games"} left, a slot banks <span className="figure font-semibold text-ink">{f1(p.week)}</span>
        {p.q != null && p.q < 0.85 ? ` · plays ${pct(p.q)}` : ""}
        {p.out ? ` · ${p.out.status}, back ${p.out.returnDate.slice(5).replace("-", "/")}` : ""}
      </p>
    </div>
  );
}

/**
 * LOCK LAB (D220): the stats Sleeper can't show, for the league's stats nerds. The scatter of
 * Sleeper's average against lock value, a player card behind every dot, search, and a leaders
 * board for each of our own stats.
 */
export function LockLab({ lab, stats }) {
  const byPid = useMemo(() => new Map(lab.players.map((p) => [p.pid, p])), [lab.players]);
  const [selected, setSelected] = useState(lab.featured);
  const [q, setQ] = useState("");
  const cardRef = useRef(null);
  const matches = q.trim().length >= 2 ? lab.players.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6) : [];
  const open = (pid, scroll = false) => {
    setSelected(pid);
    setQ("");
    if (scroll) cardRef.current?.scrollIntoView({ behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
  };
  const p = byPid.get(selected);
  // name the furthest from the line at each end
  const labels = useMemo(() => {
    const s = [...lab.players].sort((a, b) => b.vsTypical - a.vsTypical);
    return [...s.slice(0, 3), ...s.slice(-2)].map((r) => r.pid);
  }, [lab.players]);
  return (
    <div className="space-y-4" data-lock-lab>
      <section aria-labelledby="lab-scatter" className="rounded-card bg-surface p-4">
        <p className="text-micro font-bold uppercase tracking-wider text-accent-text">Sleeper vs lock-in</p>
        <h2 id="lab-scatter" className="mt-1 text-lede font-bold leading-snug text-ink">
          Sleeper scores every game. Lock-in scores the one you keep, so a player&apos;s spread is worth points.
        </h2>
        <p className="mt-1 text-meta text-secondary">Above the line: worth more in lock-in than his Sleeper average says. Below: less. Tap a dot.</p>
        <div className="mt-3">
          <Scatter players={lab.players} selected={selected} onPick={(pid) => open(pid)} labels={labels} />
        </div>
      </section>

      <div ref={cardRef} className="scroll-mt-20 space-y-2">
        <label className="relative block">
          <span className="sr-only">Find a player</span>
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find a player"
            className="min-h-11 w-full rounded-full bg-surface pl-10 pr-10 text-note text-ink placeholder:text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            data-lab-search
          />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label="Clear" className="absolute right-1 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:text-ink">
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </label>
        {matches.length > 0 && (
          <ul className="open-in overflow-hidden rounded-card bg-surface" aria-label="Matching players">
            {matches.map((m) => (
              <li key={m.pid} className="border-t border-border first:border-t-0">
                <button type="button" onClick={() => open(m.pid)} className="press flex min-h-11 w-full items-center gap-2 px-4 text-left text-note text-ink hover:bg-surface-2">
                  <span aria-hidden="true" className="size-2 rounded-full" style={{ background: teamColor(m.rosterId) }} />
                  {m.name}
                  <span className="text-micro text-secondary">{m.pos}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {q.trim().length >= 2 && matches.length === 0 && <p className="px-2 text-meta text-muted">No rostered player by that name.</p>}
        {p && <PlayerCard p={p} total={lab.n} />}
      </div>

      <section aria-labelledby="lab-leaders">
        <h2 id="lab-leaders" className="text-lede font-bold text-ink">
          Leaders
        </h2>
        <div className="no-scrollbar -mx-4 mt-2 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0" data-lab-leaders>
          {Object.entries(stats).map(([key, s]) => (
            <div key={key} className="w-[82%] shrink-0 snap-start rounded-card bg-surface p-3 sm:w-auto" data-lab-board={key}>
              <h3 className="text-note font-bold text-ink">{s.label}</h3>
              <p className="text-micro text-secondary">{s.note}</p>
              <ol className="mt-2">
                {lab.leaders[key].map((pid, i) => {
                  const r = byPid.get(pid);
                  return (
                    <li key={pid}>
                      <button type="button" onClick={() => open(pid, true)} aria-pressed={selected === pid} className={cn("press flex min-h-10 w-full items-center gap-2 rounded-control px-1.5 text-left", selected === pid ? "bg-accent-wash" : "hover:bg-surface-2")}>
                        <span className="figure w-3 text-micro text-muted">{i + 1}</span>
                        <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: teamColor(r.rosterId) }} />
                        <span className="min-w-0 flex-1 text-meta font-semibold text-ink">{r.name}</span>
                        <span className={cn("figure shrink-0 text-meta font-bold", key === "risers" ? "text-positive" : key === "fallers" ? "text-negative" : "text-ink")}>{SHOW[key](r)}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
