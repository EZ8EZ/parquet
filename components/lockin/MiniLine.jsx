import { CHART_ACCENT, CHART_FIELD, CHART_MARK } from "@/lib/chart-colors";

/** The Line at the size of a row (D278): 20 ways the hold ends, and the score on the table. The words beside it say the count. */
export function MiniLine({ g }) {
  if (!g) return null;
  return (
    <svg viewBox={`0 0 ${g.W} ${g.h + 4}`} className="block w-full" aria-hidden="true" data-mini-line>
      <line x1={g.x} x2={g.x} y1="1" y2={g.h + 3} stroke={CHART_ACCENT} strokeWidth="2.5" strokeLinecap="round" />
      {g.marks.map((m, i) => (
        <circle key={i} cx={m.cx} cy={m.cy + 2} r={m.v > g.over ? g.r : g.r - 0.5} fill={m.v > g.over ? CHART_FIELD : "var(--color-surface)"} stroke={m.v > g.over ? "none" : CHART_MARK} strokeWidth="1" />
      ))}
    </svg>
  );
}
