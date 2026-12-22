"use client";
import { cn } from "@/lib/ui";
import { deltaText } from "@/lib/lockin/scenario";
import { Fork } from "./Fork";
import { WinPair } from "./CallList";
import { useScenarios } from "./Scenarios";

/**
 * A call's rough win chance both ways, under either reading of the scores the app cannot see (D253):
 * the opponent's unknown scores not locked (what every figure on the page assumes) or all locked.
 * One switch for the whole board, so the calls can be compared under the same reading. The line
 * under it says how far each side moved; it never names a pick (D6).
 */
export function WinDuel({ playerId, win, className }) {
  const s = useScenarios();
  const n = s?.unknownCount ?? 0;
  const on = n > 0 && s.fork === "locked";
  const other = on ? s.ifLocked?.calls?.find((c) => c.playerId === playerId)?.win ?? null : null;
  const shown = other ?? win;
  const move = other ? [["Lock", deltaText(other.lock, win.lock)], ["hold", deltaText(other.hold, win.hold)]].map(([k, d]) => `${k} ${d ?? "unchanged"}`).join(", ") : null;
  return (
    <div className={className} data-win-duel={on ? "locked" : "open"}>
      <WinPair win={shown} className={cn(on && !other && !s.failed && "opacity-60 transition-opacity")} />
      {n > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-micro text-secondary">
            {n === 1 ? "Their 1 score with an unknown lock is" : `Their ${n} scores with unknown locks are`}
          </p>
          <Fork
            label={`Their ${n} unknown ${n === 1 ? "score" : "scores"}`}
            value={s.fork}
            onChange={s.setFork}
            options={[
              { value: "open", label: "Not locked" },
              { value: "locked", label: "All locked" },
            ]}
          />
          <p aria-live="polite" className="mt-1.5 min-h-4 text-micro text-secondary" data-duel-move>
            {!on ? "What the page assumes" : s.failed ? "Could not load that scenario." : move ? <span key={move} className="swap-in inline-block">{move}{/\d/.test(move) ? " in win chance" : ""}</span> : "Working it out…"}
          </p>
        </div>
      )}
    </div>
  );
}
