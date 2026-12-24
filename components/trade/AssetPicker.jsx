"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { Segmented } from "@/components/ui";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { fmtValue, fold } from "@/lib/ui";

/** Full-screen list of one side's players or picks. Tap one to put it in the deal. */
export function AssetPicker({ title, players, picks, showOwner, onPick, onClose }) {
  const ref = useRef(null);
  const [kind, setKind] = useState("player");
  const [q, setQ] = useState("");
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const rows = useMemo(() => {
    const s = fold(q.trim());
    const text = (a) => fold([a.name ?? a.label, a.position, a.team, a.owner].filter(Boolean).join(" "));
    return (kind === "player" ? players : picks).filter((a) => !s || text(a).includes(s)).slice(0, 60);
  }, [kind, q, players, picks]);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title} className="m-0 h-dvh max-h-none w-full max-w-none bg-bg text-ink">
      <div className="mx-auto flex h-full max-w-2xl flex-col px-4 pb-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="min-w-0 text-lede font-semibold">{title}</h2>
          <button type="button" onClick={() => ref.current.close()} aria-label="Close" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted hover:text-ink">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <Segmented label="Players or picks" value={kind} onChange={setKind} options={[{ value: "player", label: "Players" }, { value: "pick", label: "Picks" }]} />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search"
          aria-label={kind === "player" ? "Search players" : "Search picks"}
          className="my-2 h-11 w-full shrink-0 rounded-full border border-border-strong bg-surface px-4 text-[16px] text-ink placeholder:text-secondary focus:border-accent focus:outline-none"
        />
        <p className="flex justify-end px-4 pb-1 text-meta text-secondary" aria-hidden="true">Price</p>
        <div className="flex-1 overflow-y-auto">
          {rows.length ? (
            <ul className="divide-y divide-border overflow-hidden rounded-card bg-surface">
              {rows.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => onPick(kind, a)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface-2">
                    {kind === "player" && <PlayerAvatar name={a.name} team={a.team} playerId={a.id} size="md" decorative />}
                    <span className="min-w-0 flex-1">
                      <span className="block text-body font-semibold">{a.name ?? a.label}</span>
                      <span className="block text-meta text-secondary">
                        {[a.position, a.age && Math.floor(a.age), showOwner && a.owner].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="figure shrink-0 text-body font-semibold text-muted">
                      <span className="sr-only">Price </span>
                      {fmtValue(a.value)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-body text-muted">No {kind}s match.</p>
          )}
        </div>
      </div>
    </dialog>
  );
}
