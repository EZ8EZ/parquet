"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Image as ImageIcon } from "lucide-react";
import { cn } from "@/lib/ui";
import { fieldShares, marketImageLayout, marketText, payout, shownRows } from "@/lib/odds/share";
import { teamColor } from "@/lib/teamColors";

// one decimal, so two chances that round to the same whole percent (12.4% and 11.7%) still read apart
const pct = (x) => (x < 0.0005 ? "<0.1%" : `${(Math.round(x * 1000) / 10).toFixed(1)}%`);

/**
 * The Parquet mark (D96: basket-weave block parquet, square grid, grain turned between neighbours)
 * and wordmark, right-aligned at (right, top), in the brand violet.
 */
function drawMark(g, right, top, size, font) {
  const grad = g.createLinearGradient(0, top, 0, top + size);
  grad.addColorStop(0, "#a99fff");
  grad.addColorStop(1, "#8b7dff");
  g.fillStyle = grad;
  const gap = size * 0.06, block = (size - gap) / 2, seam = block * 0.08, slat = (block - 2 * seam) / 3;
  const left = right - size;
  [[0, 0, true], [1, 0, false], [0, 1, false], [1, 1, true]].forEach(([i, j, flat]) => {
    const bx = left + i * (block + gap), by = top + j * (block + gap);
    for (let k = 0; k < 3; k++) {
      const o = k * (slat + seam);
      if (flat) g.fillRect(bx, by + o, block, slat);
      else g.fillRect(bx + o, by, slat, block);
    }
  });
  g.fillStyle = "#eef0f3";
  g.font = font(800, size * 0.62);
  g.textAlign = "right";
  g.fillText("Parquet", left - size * 0.28, top + size * 0.78);
  g.textAlign = "left";
}

/** The board's split-flap tiles for one price, right-aligned at (right, baseline). Returns the left edge. */
function drawFlaps(g, text, right, base, px, font, color) {
  const cw = px * 0.74, h = px * 1.42, gap = px * 0.1;
  g.font = font(800, px);
  let x = right - text.length * (cw + gap) + gap;
  const left = x;
  for (const ch of text) {
    const top = base - h * 0.74;
    const grad = g.createLinearGradient(0, top, 0, top + h);
    grad.addColorStop(0, "#262e40");
    grad.addColorStop(0.49, "#232a3a");
    grad.addColorStop(0.51, "#171c2a");
    grad.addColorStop(1, "#1a2030");
    g.fillStyle = grad;
    g.beginPath();
    g.roundRect(x, top, cw, h, 7);
    g.fill();
    g.fillStyle = "rgba(0,0,0,0.6)";
    g.fillRect(x, top + h / 2 - 1, cw, 2);
    g.fillStyle = color;
    g.textAlign = "center";
    g.fillText(ch, x + cw / 2, base);
    x += cw + gap;
  }
  g.textAlign = "left";
  return left;
}

const hexA = (hex, a) => `${hex}${Math.round(a * 255).toString(16).padStart(2, "0")}`;

/**
 * Draw the market on a canvas (1080 wide) and return a PNG blob, in the board's look (D219): a night
 * arena lit in the favourite's colour, the field as one bar of team-coloured slices, then each team
 * with its colour, a lane as long as its price against the favourite's, and its odds on split-flap
 * tiles. The mark sits top right; nothing else (D148).
 */
async function marketPng(layout) {
  const W = 1080, pad = 72, rowH = 76, top = 262;
  const H = top + layout.rows.length * rowH + 72;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  const font = (w, px) => `${w} ${px}px Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
  const fav = layout.rows[0]?.color ?? "#8b7dff";
  g.fillStyle = "#0b0e16";
  g.fillRect(0, 0, W, H);
  // the card, lit from the top right in the favourite's colour
  g.save();
  g.beginPath();
  g.roundRect(24, 24, W - 48, H - 48, 40);
  g.clip();
  g.fillStyle = "#151a25";
  g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W - 80, 40, 0, W - 80, 40, W * 0.95);
  glow.addColorStop(0, hexA(fav, 0.42));
  glow.addColorStop(0.55, hexA(fav, 0.08));
  glow.addColorStop(1, hexA(fav, 0));
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  const low = g.createRadialGradient(60, H, 0, 60, H, W * 0.7);
  low.addColorStop(0, "rgba(139,125,255,0.16)");
  low.addColorStop(1, "rgba(139,125,255,0)");
  g.fillStyle = low;
  g.fillRect(0, 0, W, H);
  g.restore();
  drawMark(g, W - pad, 64, 46, font);
  g.fillStyle = "#a99fff";
  g.font = font(700, 24);
  g.fillText(layout.kicker.toUpperCase(), pad, 96, W - pad * 2 - 260);
  g.fillStyle = "#f3f5fa";
  g.font = font(800, 56);
  g.fillText(layout.heading, pad, 162, W - pad * 2);
  // the field: one bar, a slice per team
  const fy = 196, fh = 16, span = W - pad * 2, gap = 3;
  const n = layout.rows.length;
  g.save();
  g.beginPath();
  g.roundRect(pad, fy, span, fh, fh / 2);
  g.clip();
  g.fillStyle = "#1d2331";
  g.fillRect(pad, fy, span, fh);
  let fx = pad;
  const usable = span - gap * (n - 1);
  layout.rows.forEach((r) => {
    const w = Math.max(4, usable * (r.slice ?? 1 / n));
    g.fillStyle = r.color;
    g.fillRect(fx, fy, w, fh);
    fx += w + gap;
  });
  g.restore();
  if (layout.columns) {
    g.textAlign = "right";
    g.fillStyle = "#8b919c";
    g.font = font(600, 22);
    g.fillText(layout.columns[0], W - pad - 210, top - 14);
    g.fillText(layout.columns[1], W - pad, top - 14);
    g.textAlign = "left";
  }
  layout.rows.forEach((r, i) => {
    const y = top + i * rowH, h = rowH - 10;
    // the lane, as long as this price against the favourite's
    const lw = Math.max(10, (W - (pad - 16) * 2) * (r.lane ?? 0));
    const lane = g.createLinearGradient(pad - 16, 0, pad - 16 + lw, 0);
    lane.addColorStop(0, hexA(r.color, 0.04));
    lane.addColorStop(1, hexA(r.color, 0.3));
    g.save();
    g.beginPath();
    g.roundRect(pad - 16, y, W - (pad - 16) * 2, h, 14);
    g.clip();
    g.fillStyle = "rgba(255,255,255,0.025)";
    g.fillRect(pad - 16, y, W, h);
    g.fillStyle = lane;
    g.fillRect(pad - 16, y, lw, h);
    // the rail along the bottom, so the lane never cuts through a name
    g.fillStyle = r.color;
    g.fillRect(pad - 16, y + h - 4, lw, 4);
    g.restore();
    if (i === 0) {
      g.strokeStyle = hexA(r.color, 0.85);
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(pad - 16, y, W - (pad - 16) * 2, h, 14);
      g.stroke();
    }
    const mid = y + h / 2;
    g.fillStyle = "#8b919c";
    g.font = font(700, 24);
    g.fillText(String(i + 1), pad, mid + 9);
    g.fillStyle = r.color;
    g.beginPath();
    g.arc(pad + 62, mid, 9, 0, Math.PI * 2);
    g.fill();
    const priceLeft = layout.columns ? W - pad - 210 - 150 : W - pad - 190;
    g.fillStyle = "#f3f5fa";
    g.font = font(700, 34);
    g.fillText(r.team, pad + 88, mid + 12, priceLeft - (pad + 88) - 20);
    if (layout.columns) {
      drawFlaps(g, r.odds, W - pad - 210, mid + 12, 30, font, "#f3f5fa");
      drawFlaps(g, r.no ?? "", W - pad, mid + 12, 30, font, "#c9cdd4");
    } else drawFlaps(g, r.odds, W - pad, mid + 12, 32, font, "#f3f5fa");
  });
  return new Promise((res) => c.toBlob(res, "image/png"));
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const STAKES = [5, 20, 100];
const money = (x) => `$${x.toLocaleString("en-US", { minimumFractionDigits: x % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** A number that counts up to its value whenever the value changes (or just shows it, with reduced motion). */
function CountUp({ value, format }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      from.current = value;
      setShown(value);
      return undefined;
    }
    let raf;
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 600);
      setShown(k < 1 ? start + (value - start) * (1 - (1 - k) ** 3) : value);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value]);
  return format(shown);
}

/** A price on split-flap tiles; `d` staggers it after the rows above, each tile after the one before. */
function Flaps({ text, d, className }) {
  return (
    <span className={cn("inline-flex gap-[2px]", className)} aria-hidden="true">
      {[...text].map((ch, c) => (
        <span key={c} className="flap" style={{ "--d": d, "--c": c }}>
          {ch}
        </span>
      ))}
    </span>
  );
}

/** A pretend ticket on one team (D219): pick a stake, see what it returns at the posted price. */
function Slip({ id, row, color }) {
  const [stake, setStake] = useState(20);
  const back = payout(row.odds, stake);
  if (back == null) return null;
  return (
    <div id={id} className="bets-slip mt-1 rounded-control px-4 py-3" data-bets-slip>
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 text-meta text-secondary">
          <span className="font-semibold text-ink">{money(stake)}</span> on{" "}
          <span className="font-semibold" style={{ color }}>
            {row.team}
          </span>{" "}
          at {row.odds} returns
        </p>
        <p className="figure shrink-0 text-score font-extrabold text-ink" aria-live="polite">
          <CountUp value={back} format={money} />
        </p>
      </div>
      <div className="mt-2 flex items-center gap-2" role="group" aria-label="Stake">
        {STAKES.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={stake === s}
            onClick={() => setStake(s)}
            className={cn("min-h-9 rounded-full px-3 text-meta font-bold transition-colors", stake === s ? "bg-ink text-bg" : "bg-elevated text-secondary hover:text-ink")}
          >
            {money(s)}
          </button>
        ))}
        <span className="ml-auto text-micro text-muted">Pretend money</span>
      </div>
    </div>
  );
}

/**
 * One market of the odds board (D219: a live board): the field as one bar of team colours, then a
 * row per team with its lane, its price on split-flap tiles and (unlocked) the model's chance. Tap a
 * row for a pretend ticket. Share text and Share image: on a phone both open the share sheet; on a
 * desktop text is copied and the image downloads.
 */
export function OddsMarket({ board, market, meRosterId = null, showChance = true }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(null);
  // play the board's entrance once, when it first comes into sight
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) return undefined;
    el.setAttribute("data-armed", "");
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          requestAnimationFrame(() => el.setAttribute("data-live", ""));
          io.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const rows = shownRows(market);
  const top = Math.max(...rows.map((r) => r.implied ?? 0));
  const field = new Map(fieldShares(market).map((f) => [f.rosterId, f.share]));
  const fav = teamColor(rows[0]?.rosterId);
  const [done, setDone] = useState(null);
  const flash = (what) => {
    setDone(what);
    setTimeout(() => setDone(null), 1800);
  };
  const shareText = async () => {
    const text = marketText(board, market);
    try {
      if (navigator.share && window.matchMedia?.("(pointer: coarse)").matches) {
        await navigator.share({ title: market.title, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      flash("text");
    } catch {
      // share sheet dismissed, or clipboard refused: nothing to undo
    }
  };
  const shareImage = async () => {
    try {
      const blob = await marketPng(marketImageLayout(board, market));
      if (!blob) return;
      const file = new File([blob], `${slug(board.league || "league")}-${slug(market.title)}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: market.title });
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      flash("image");
    } catch {
      // share sheet dismissed
    }
  };
  return (
    <section ref={ref} className="bets-board rounded-card p-4" style={{ "--fav": fav }} aria-labelledby={`odds-${market.id}`} data-odds-market={market.id}>
      <h2 id={`odds-${market.id}`} className="scroll-mt-20 text-lede font-bold text-ink">
        {market.title}
      </h2>
      <p className="text-meta text-secondary">{market.subtitle}</p>
      {/* the field: each posted team's slice of one bar, sized by its price. D221: tapping a slice opens
          that team's row; the rows below are the keyboard and screen-reader route to the same thing */}
      <div
        className="mt-1 -mb-2 cursor-pointer py-2"
        aria-hidden="true"
        onClick={(e) => {
          const id = Number(e.target.closest("[data-slice]")?.dataset.slice);
          if (!Number.isFinite(id)) return;
          setOpen(id);
          ref.current?.querySelector(`[data-bets-row="${id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }}
      >
        <div className="bets-field" data-bets-field {...(open != null ? { "data-picked": "" } : {})}>
          {rows.map((r, i) => (
            <span
              key={r.rosterId}
              data-slice={r.rosterId}
              className="bets-slice"
              {...(open === r.rosterId ? { "data-on": "" } : {})}
              style={{ flexGrow: field.get(r.rosterId) ?? 0, flexBasis: 0, "--team": teamColor(r.rosterId), "--d": i }}
            />
          ))}
        </div>
      </div>
      {market.twoWay && (
        <div className="mt-3 flex justify-end gap-6 pr-3 text-micro font-medium text-muted" aria-hidden="true">
          <span>Yes</span>
          <span>No</span>
        </div>
      )}
      <ol className="mt-3 space-y-1.5" aria-label={`${market.title}: ${showChance ? "the model's chance and " : ""}its fair price in American odds`}>
        {rows.map((r, i) => {
          const color = teamColor(r.rosterId);
          const mine = r.rosterId === meRosterId;
          const isOpen = open === r.rosterId;
          const slipId = `slip-${market.id}-${r.rosterId}`;
          return (
            <li key={r.rosterId} data-bets-row={r.rosterId} {...(mine ? { "data-mine": "" } : {})}>
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : r.rosterId)}
                aria-expanded={isOpen}
                aria-controls={isOpen ? slipId : undefined}
                className={cn("bets-row flex min-h-12 w-full items-center gap-2.5 px-3 py-2 text-left", i === 0 && "bets-chalk", mine && "ring-1 ring-accent/60")}
                style={{ "--team": color }}
              >
                <span className="bets-lane" aria-hidden="true">
                  <i style={{ "--lane": top > 0 ? (r.implied ?? 0) / top : 0, "--d": i }} />
                </span>
                <span className="figure w-4 shrink-0 text-meta text-muted">{i + 1}</span>
                <span className="bets-dot size-2.5 shrink-0 rounded-full" />
                <span className="min-w-0 flex-1">
                  <span className="block text-note leading-tight font-semibold text-ink">
                    {r.team}
                    {mine && <span className="ml-1.5 inline-block rounded-full bg-accent px-1.5 py-px align-[1px] text-micro font-bold uppercase tracking-wide text-accent-ink">you</span>}
                  </span>
                  {/* D162: the public view shows prices only; the model's chance needs the password */}
                  {showChance && <span className="block figure text-micro text-muted">{pct(r.fair)}</span>}
                </span>
                <Flaps text={r.odds} d={i} className="figure text-body font-extrabold text-ink" />
                <span className="sr-only">{market.twoWay ? `yes ${r.odds}, no ${r.no}` : r.odds}</span>
                {market.twoWay && <Flaps text={r.no ?? ""} d={i} className="figure text-note font-bold text-secondary" />}
              </button>
              {isOpen && <Slip id={slipId} row={r} color={color} />}
            </li>
          );
        })}
      </ol>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={shareText} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-elevated px-3 text-note font-semibold text-ink transition-colors hover:bg-border-strong">
          {done === "text" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {done === "text" ? "Copied" : "Share as text"}
        </button>
        <button type="button" onClick={shareImage} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-elevated px-3 text-note font-semibold text-ink transition-colors hover:bg-border-strong">
          {done === "image" ? <Check size={16} aria-hidden="true" /> : <ImageIcon size={16} aria-hidden="true" />}
          {done === "image" ? "Saved" : "Share as image"}
        </button>
      </div>
    </section>
  );
}
