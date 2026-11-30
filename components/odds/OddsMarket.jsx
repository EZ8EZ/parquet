"use client";
import { useState } from "react";
import { Check, Copy, Image as ImageIcon } from "lucide-react";
import { cn } from "@/lib/ui";
import { marketImageLayout, marketText, shownRows } from "@/lib/odds/share";

const pct = (x) => (x < 0.005 ? "<1%" : `${Math.round(x * 100)}%`);

/** Draw the market on a canvas (dark card, 1080 wide) and return a PNG blob: kicker, title, rows. */
async function marketPng(layout) {
  const W = 1080, pad = 72, rowH = 68, top = 196;
  const H = top + layout.rows.length * rowH + 64;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  const font = (w, px) => `${w} ${px}px Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
  g.fillStyle = "#0d0f12";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#15181d";
  g.beginPath();
  g.roundRect(24, 24, W - 48, H - 48, 36);
  g.fill();
  g.fillStyle = "#a99fff";
  g.font = font(700, 24);
  g.fillText(layout.kicker.toUpperCase(), pad, 96, W - pad * 2);
  g.fillStyle = "#eef0f3";
  g.font = font(800, 52);
  g.fillText(layout.heading, pad, 156, W - pad * 2);
  layout.rows.forEach((r, i) => {
    const y = top + i * rowH;
    if (i % 2 === 0) {
      g.fillStyle = "#1b1f25";
      g.fillRect(pad - 20, y, W - (pad - 20) * 2, rowH);
    }
    g.fillStyle = "#6b7280";
    g.font = font(600, 26);
    g.fillText(String(i + 1), pad, y + 44);
    g.fillStyle = "#eef0f3";
    g.font = font(600, 34);
    g.fillText(r.team, pad + 56, y + 45, W - pad * 2 - 280);
    g.textAlign = "right";
    g.font = font(800, 36);
    g.fillText(r.odds, W - pad, y + 46);
    g.textAlign = "left";
  });
  return new Promise((res) => c.toBlob(res, "image/png"));
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * One market of the odds board: the table (the model's chance and its fair price), with Share
 * text and Share image. On a phone both open the share sheet; on a
 * desktop text is copied and the image downloads.
 */
export function OddsMarket({ board, market, meRosterId = null }) {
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
    <section className="rounded-card bg-surface p-4" aria-labelledby={`odds-${market.id}`} data-odds-market={market.id}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`odds-${market.id}`} className="text-lede font-bold text-ink">
            {market.title}
          </h2>
          <p className="text-meta text-secondary">{market.subtitle}</p>
        </div>
      </div>
      <table className="mt-3 w-full text-note">
        <caption className="sr-only">{market.title}: the model&apos;s chance and its fair price in American odds</caption>
        <thead>
          <tr className="text-micro text-muted">
            <th scope="col" className="w-6 pb-1 text-left font-medium">#</th>
            <th scope="col" className="pb-1 text-left font-medium">Team</th>
            <th scope="col" className="pb-1 pl-2 text-right font-medium">Chance</th>
            <th scope="col" className="pb-1 pl-3 text-right font-medium">Odds</th>
          </tr>
        </thead>
        <tbody>
          {shownRows(market).map((r, i) => (
            <tr key={r.rosterId} className={cn("border-t border-border", r.rosterId === meRosterId && "bg-accent-wash")}>
              <td className="py-2 figure text-muted">{i + 1}</td>
              <td className="py-2">
                <span className="font-semibold text-ink">{r.team}</span>
                {r.rosterId === meRosterId && <span className="ml-1.5 text-micro font-semibold text-accent-text">you</span>}
              </td>
              <td className="py-2 pl-2 text-right figure text-secondary">{pct(r.fair)}</td>
              <td className="py-2 pl-3 text-right figure text-body font-bold text-ink">{r.odds}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-micro text-muted">Fair prices: no house margin. Each price is the chance beside it, rounded to the usual step.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={shareText} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-elevated px-3 text-note font-semibold text-ink transition-colors hover:bg-border-strong">
          {done === "text" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {done === "text" ? "Copied" : "Share as text"}
        </button>
        <button type="button" onClick={shareImage} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-elevated px-3 text-note font-semibold text-ink transition-colors hover:bg-border-strong">
          {done === "image" ? <Check size={16} aria-hidden="true" /> : <ImageIcon size={16} aria-hidden="true" />}
          {done === "image" ? "Saved" : "Share as image"}
        </button>
      </div>
    </section>
  );
}
