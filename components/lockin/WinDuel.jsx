"use client";
import { CountUp } from "@/components/ui/Motion";
import { cn } from "@/lib/ui";
import { deltaText } from "@/lib/lockin/scenario";
import { Fact } from "./Fact";
import { Fork } from "./Fork";
import { useScenarios } from "./Scenarios";

const whole = (n) => `${Math.round(n)}%`;

function Bar({ label, pctText, value, real, need = null }) {
  return (
    <span className="flex min-w-0 flex-col gap-1" data-win-bar={label}>
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-meta text-secondary">{label}</span>
        <span className={cn("figure text-body", real ? "font-bold text-ink" : "font-semibold text-secondary")}>{/^\d+%$/.test(pctText) ? <CountUp value={Math.round(value * 100)} format={whole} /> : pctText}</span>
      </span>
      <span aria-hidden="true" className="relative block h-2 overflow-hidden rounded-full bg-elevated">
        <span className={cn("tug absolute inset-0 rounded-full", real ? "bg-muted" : "bg-border-strong")} style={{ translate: `${Math.round(value * 100) - 100}%` }} />
      </span>
      {need && <span className="text-micro text-secondary" data-win-need>{need.text}</span>}
    </span>
  );
}

/** Rough win chance both ways: two neutral bars, never styled as the pick (D6); grey when the gap is inside the noise. */
function WinPair({ win, className }) {
  const real = win.real;
  return (
    <div className={className} data-win-compare data-win-real={String(real)}>
      {(!real || win.need) && <p className="text-micro text-secondary">{[!real && "Too close to call", win.need?.theirsText].filter(Boolean).join(" · ")}</p>}
      <div className="mt-1 grid grid-cols-2 gap-4">
        <Bar label="if lock" pctText={win.lockPct} value={win.lock} real={real} need={win.need?.lock} />
        <Bar label={win.other ? `if ${win.other}` : "if hold"} pctText={win.holdPct} value={win.hold} real={real} need={win.need?.hold} />
      </div>
      {win.situation && (
        <p className="mt-1.5 text-meta text-ink" data-situation={win.situation.kind}>
          {win.situation.text} <span className="text-secondary">({win.gainText})</span>
        </p>
      )}
    </div>
  );
}

/**
 * A call's rough win chance, one row in his sheet (D262). Open: what each side needs, and the switch for
 * how to read the opponent's scores the app cannot see (D253). The reading is one for the whole board,
 * and the closed row says so while it is not the usual one.
 */
export function WinFact({ playerId, win }) {
  const s = useScenarios();
  if (!win) return null;
  const n = s?.unknownCount ?? 0;
  const on = n > 0 && s.fork === "locked";
  const other = on ? s.ifLocked?.calls?.find((c) => c.playerId === playerId)?.win ?? null : null;
  const shown = other ?? win;
  const move = other ? [["Lock", deltaText(other.lock, win.lock)], [win.other ?? "hold", deltaText(other.hold, win.hold)]].map(([k, d]) => `${k} ${d ?? "unchanged"}`).join(", ") : null;
  const answer = (
    <span data-win-answer>
      {shown.real ? (
        <>
          <span className="figure font-semibold text-ink">{shown.lockPct}</span> lock · <span className="figure font-semibold text-ink">{shown.holdPct}</span> {shown.other ?? "hold"}
        </>
      ) : (
        <>about the same, <span className="figure font-semibold text-ink">{shown.lockPct}</span></>
      )}
      {on && <span className="block text-micro">if theirs are locked</span>}
    </span>
  );
  return (
    <Fact label="Win chance" answer={answer}>
      <div data-win-duel={on ? "locked" : "open"}>
        {win.disagree && <p className="mb-2 text-meta text-ink">{win.disagree}</p>}
        <WinPair win={shown} className={cn(on && !other && !s.failed && "opacity-60 transition-opacity")} />
        {n > 0 && (
          <div className="mt-3 flex items-center gap-3" data-unknown-switch>
            <p className="min-w-0 flex-1 text-meta text-secondary">
              Their {n} unknown {n === 1 ? "score is" : "scores are"}
            </p>
            <Fork
              className="w-52 shrink-0"
              label="Read their unknown scores as"
              value={s.fork}
              onChange={s.setFork}
              options={[
                { value: "open", label: "Not locked" },
                { value: "locked", label: n === 1 ? "Locked" : "All locked" },
              ]}
            />
          </div>
        )}
        {on && (
          <p aria-live="polite" className="mt-1.5 min-h-4 text-micro text-secondary" data-duel-move>
            {s.failed ? "Could not load that scenario." : move ? <span key={move} className="swap-in inline-block">{move}{/\d/.test(move) ? " in win chance" : ""}</span> : "Working it out…"}
          </p>
        )}
        <p className="mt-2 text-micro text-secondary">Rough: from simulated weeks.</p>
      </div>
    </Fact>
  );
}
