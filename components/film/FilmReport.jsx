"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Lock, RotateCcw } from "lucide-react";

const WHY = { does_not_fit: "That score no longer fits the week. Reload and try again.", no_database: "Reports are not being saved right now." };

/**
 * "Which one did you lock?" (D261): the games this slot could have banked, one tap each. A report is a
 * fact for the whole league, checked by the server against the week's official total; it often
 * settles the manager's other slots too. `reported` offers to take it back.
 */
export function FilmReport({ week, rosterId, playerId, options, reported }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const busy = pending || sending;
  const send = async (score) => {
    if (busy) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/film/locks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ week, rosterId, playerId, score }) });
      const out = await res.json().catch(() => ({}));
      if (!out.saved) setError(WHY[out.reason] ?? "That did not save. Try again.");
      else start(() => router.refresh());
    } catch {
      setError("That did not save. Try again.");
    } finally {
      setSending(false);
    }
  };
  const btn = "press inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-note font-semibold disabled:opacity-60";
  return (
    <div className="pt-2" data-film-report aria-busy={busy}>
      {reported ? (
        <button type="button" disabled={busy} onClick={() => send(null)} className={`${btn} bg-surface-2 text-ink`}>
          <RotateCcw size={14} aria-hidden="true" />
          Not the one I locked
        </button>
      ) : (
        <>
          <p className="text-note font-semibold text-ink">Which one did you bank?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {options.map((o) => (
              <button key={`${o.day}-${o.score}`} type="button" disabled={busy} onClick={() => send(o.score)} className={`${btn} bg-accent-wash text-accent-text ring-1 ring-inset ring-accent-edge`}>
                <Lock size={13} aria-hidden="true" />
                <span className="figure">{o.day} {o.score.toFixed(1)}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-meta text-secondary">Saved for everyone in the league.</p>
        </>
      )}
      <p role="status" className="mt-2 text-meta text-warn empty:hidden">{error}</p>
    </div>
  );
}
