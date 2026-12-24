/**
 * Hand-rolled charts (docs/DECISIONS.md D3: no chart library), redrawn to docs/DESIGN.md's chart
 * rules. The props of every export are unchanged.
 *
 * LABELS ARE HTML, NEVER SVG <text> IN A SCALING viewBox (D96). Each chart is a
 * relative box of fixed pixel height: marks are SVG drawn with percentage x and pixel
 * y (or, for a path, a viewBox with preserveAspectRatio="none" and non-scaling strokes,
 * so it stretches horizontally without distorting), and every label is an absolutely
 * positioned span at a real type size (11px ticks, 12px values) on the same x. Text
 * therefore stays on the type scale at any width.
 *
 * Colour from lib/chart-colors.js only: one subject in CHART_ACCENT, rules in
 * CHART_GRID, numbers in CHART_INK. A printed number or a position carries every
 * value; colour never does alone. Every computed dimension is clamped so nothing
 * renders a negative or NaN attribute (the smoke e2e fails on that console error).
 */
import {
  CHART_ACCENT,
  CHART_FIELD,
  CHART_GRID,
  CHART_FAINT,
} from "@/lib/chart-colors";
const ACCENT = CHART_ACCENT;
const GRID = CHART_GRID;
const MUTED = CHART_FAINT;
/** Round to 2dp so server and client serialise coordinates identically. */
function r2(v) {
  return Math.round(v * 100) / 100;
}
/** A finite, non-negative number or the fallback. */
function safe(v, fallback = 0) {
  return Number.isFinite(v) && v >= 0 ? v : fallback;
}
/** x on a 0..W design axis, as a CSS/SVG percentage. */
function pct(x, W) {
  return `${r2((safe(x) / W) * 100)}%`;
}

/** A label centred on an x (percentage) at a pixel top. */
function Label({ left, top, children, className = "", align = "center" }) {
  const shift = align === "center" ? "-50%" : align === "end" ? "-100%" : "0";
  return (
    <span
      className={`pointer-events-none absolute whitespace-nowrap leading-none ${className}`}
      style={{ left, top, transform: `translateX(${shift})` }}
    >
      {children}
    </span>
  );
}

/** Line chart with dots and printed values. Good for trends over seasons. */
export function LineChart({ data, height = 140, yLabel, color = ACCENT, format = (n) => `${n}` }) {
  const W = 320;
  const H = Math.max(80, safe(height, 140));
  const padX = 30;
  const top = 26;
  const bottom = 26;
  if (data.length === 0) return null;
  const values = data.map((d) => d.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i) => r2(padX + (i * (W - padX * 2)) / Math.max(1, data.length - 1));
  const y = (v) => r2(top + (1 - (v - min) / span) * (H - top - bottom));
  const path = data.map((d, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(d.value)}`).join(" ");
  return (
    <div className="relative w-full" style={{ height: H }} role="img" aria-label={yLabel ?? "line chart"}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <line x1={padX} y1={H - bottom} x2={W - padX} y2={H - bottom} stroke={GRID} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <path
          d={path}
          fill="none"
          stroke={color}
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {data.map((d, i) => (
        <span key={i} aria-hidden="true">
          <span
            className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ left: pct(x(i), W), top: y(d.value), background: color }}
          />
          <Label left={pct(x(i), W)} top={Math.max(0, y(d.value) - 20)} className="figure text-meta font-semibold text-ink">
            {format(d.value)}
          </Label>
          <Label left={pct(x(i), W)} top={H - bottom + 8} className="text-micro text-secondary">
            {d.label}
          </Label>
        </span>
      ))}
    </div>
  );
}

/** Age distribution as a horizontal dot strip (roster age curve). */
export function AgeStrip({ ages, height = 64 }) {
  const W = 320;
  const H = Math.max(56, safe(height, 64));
  const min = 18;
  const max = 42;
  const x = (a) => r2(20 + ((Math.max(min, Math.min(max, a)) - min) / (max - min)) * (W - 40));
  const ticks = [20, 25, 30, 35, 40];
  const avg = ages.length ? ages.reduce((s, v) => s + v, 0) / ages.length : 0;
  const mid = Math.round(H / 2);
  return (
    <div
      className="relative w-full"
      style={{ height: H }}
      role="img"
      aria-label={`age distribution${avg > 0 ? `, average ${avg.toFixed(1)}` : ""}`}
    >
      <svg width="100%" height={H} className="absolute inset-0" aria-hidden="true">
        <line x1={pct(20, W)} y1={mid} x2={pct(W - 20, W)} y2={mid} stroke={GRID} strokeWidth={1} />
        {ticks.map((t) => (
          <line key={t} x1={pct(x(t), W)} y1={mid - 4} x2={pct(x(t), W)} y2={mid + 4} stroke={MUTED} strokeWidth={1} />
        ))}
        {avg > 0 && (
          <line
            x1={pct(x(avg), W)}
            y1={16}
            x2={pct(x(avg), W)}
            y2={mid + 8}
            stroke={CHART_FIELD}
            strokeWidth={1.5}
            strokeDasharray="3 2"
          />
        )}
        {ages.map((a, i) => (
          <circle key={i} cx={pct(x(a), W)} cy={mid} r={4} fill={ACCENT} opacity={0.55} />
        ))}
      </svg>
      {ticks.map((t) => (
        <Label key={t} left={pct(x(t), W)} top={H - 12} className="figure text-micro text-secondary">
          {t}
        </Label>
      ))}
      {avg > 0 && (
        <Label left={pct(x(avg), W)} top={0} className="figure text-micro font-semibold text-info">
          avg {avg.toFixed(1)}
        </Label>
      )}
    </div>
  );
}
