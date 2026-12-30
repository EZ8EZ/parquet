"use client";
import { useState } from "react";
import { ChevronDown, CornerDownRight, Lock } from "lucide-react";
import { cn } from "@/lib/ui";
import { DeckTrigger } from "./PlayerDeck";

const cellTone = (c, r) => (c.out ? "text-warn" : r.locked ? "text-secondary" : "text-ink");

function Row({ r, nights }) {
  const quiet = r.locked || (!r.live && !r.sub);
  return (
    <>
      <tr className="border-t border-border" data-week-row={r.slot ?? "BN"}>
        <th scope="row" className="py-0 pr-1 text-left align-middle font-normal">
          {r.playerId ? (
            <DeckTrigger playerId={r.playerId} hint="Show details" className="min-h-13 rounded-control py-1.5 focus-visible:outline-2 focus-visible:outline-accent">
              <span className={cn("block break-words text-note font-semibold leading-tight", quiet ? "text-secondary" : "text-ink")}>{r.short}</span>
              <span className="text-micro text-secondary">
                {r.slot}
                {r.slot && r.status && " · "}
                {r.status && <span className="font-semibold text-warn">{r.status}</span>}
                {r.inGame && <span className="font-semibold text-ink">{r.slot && " · "}live</span>}
                {!r.live && !r.status && !r.inGame && (r.slot ? " · done" : "done")}
              </span>
            </DeckTrigger>
          ) : (
            <span className="flex min-h-13 flex-col justify-center text-note font-semibold text-warn">
              {r.short}
              <span className="text-micro font-normal text-secondary">{r.slot}</span>
            </span>
          )}
        </th>
        <td className="pr-1 text-right align-middle">
          {r.score != null && (
            <span className="inline-flex items-center gap-1">
              {r.locked && <Lock size={12} aria-hidden="true" className="text-accent-text" />}
              {r.locked && <span className="sr-only">locked at </span>}
              <span className={cn("figure text-note font-bold", r.locked ? "text-secondary" : "text-ink")}>{r.score}</span>
            </span>
          )}
        </td>
        {r.cells.map((c, i) => (
          <td key={c.date} className={cn("px-0 text-center align-middle", nights[i].today && "bg-surface-2")}>
            <span aria-hidden="true" className="block leading-tight">
              {c.game ? (
                <>
                  <span className={cn("block text-micro font-semibold", cellTone(c, r), c.out && "line-through")}>{c.opponent}</span>
                  {r.slot && !r.locked && <span className={cn("figure block text-micro", c.out ? "text-warn" : c.line ? "font-semibold text-info" : "text-secondary")}>{c.out ? "out" : (c.line ?? (c.last ? "last" : ""))}</span>}
                </>
              ) : (
                <span className="text-faint">·</span>
              )}
            </span>
            <span className="sr-only">{c.sr}</span>
          </td>
        ))}
      </tr>
      {r.sub && (
        <tr data-week-sub>
          <td colSpan={nights.length + 2} className="pb-1.5">
            <DeckTrigger playerId={r.sub.playerId} hint="Show details" className="min-h-11 rounded-control bg-surface-2 px-2.5 py-1 text-meta text-secondary focus-visible:outline-2 focus-visible:outline-accent">
              <span className="flex min-h-9 items-center gap-1.5">
                <CornerDownRight size={14} aria-hidden="true" className="shrink-0" />
                <span>
                  <span className="font-semibold text-ink">{r.sub.name}</span> {r.sub.net ? "nets your team" : "is worth"} about <span className="figure font-semibold text-ink">{r.sub.gain}</span> more{r.sub.net ? "" : " here"}
                </span>
              </span>
            </DeckTrigger>
          </td>
        </tr>
      )}
    </>
  );
}

/** The week by slot (D264): the score each holds, then only the nights left, with the score worth locking at. */
export function WeekPlan({ plan }) {
  const [open, setOpen] = useState(false);
  if (!plan) return null;
  if (!plan.nights.length) return <p className="py-3 text-note text-muted">No games left this week.</p>;
  return (
    <div data-week-plan>
      <table className="w-full table-fixed border-collapse">
        <caption className="sr-only">Your slots and the games left this week, with the score worth locking at in each</caption>
        <colgroup>
          <col className="w-[29%]" />
          <col className="w-[13%]" />
          {plan.nights.map((n) => (
            <col key={n.date} />
          ))}
        </colgroup>
        <thead>
          <tr className="text-micro text-secondary">
            <th scope="col" className="pb-1.5 text-left align-bottom font-normal">
              <span className="sr-only">Player</span>
            </th>
            <th scope="col" className="pb-1.5 pr-1 text-right align-bottom font-normal">Now</th>
            {plan.nights.map((n) => (
              <th key={n.date} scope="col" className={cn("pb-1.5 text-center align-bottom font-normal leading-tight", n.today && "rounded-t-control bg-surface-2")}>
                <span className={cn("block text-meta font-semibold", n.today ? "text-ink" : "text-muted")}>{n.day}</span>
                <span className="figure font-semibold text-ink">{n.playing}</span>
                <span className="sr-only"> can play{n.today ? ", today" : ""}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {plan.rows.map((r, i) => (
            <Row key={`${r.slot}-${i}`} r={r} nights={plan.nights} />
          ))}
        </tbody>
        {plan.bench.length > 0 && (
          <tbody>
            <tr className="border-t border-border-strong">
              <th scope="row" colSpan={2} className="text-left font-normal">
                <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="press flex min-h-13 w-full items-center gap-1.5 rounded-control text-note font-semibold text-ink focus-visible:outline-2 focus-visible:outline-accent">
                  Bench
                  <span className="figure text-meta font-normal text-secondary">{plan.bench.length}</span>
                  <ChevronDown size={16} aria-hidden="true" className={cn("text-faint transition-transform", open && "rotate-180")} />
                </button>
              </th>
              {plan.benchPlaying.map((n, i) => (
                <td key={plan.nights[i].date} className={cn("text-center", plan.nights[i].today && "bg-surface-2")}>
                  <span className={cn("figure text-note", n ? "font-semibold text-ink" : "text-secondary")}>{n}</span>
                  <span className="sr-only"> can play {plan.nights[i].day}</span>
                </td>
              ))}
            </tr>
            {open && plan.bench.map((r) => <Row key={r.playerId} r={r} nights={plan.nights} />)}
          </tbody>
        )}
      </table>
      <p className="mt-2 text-micro text-secondary">
        Under each day: how many of yours can play. <span className="figure font-semibold text-info">21+</span> is the score worth locking at that night.
      </p>
    </div>
  );
}
