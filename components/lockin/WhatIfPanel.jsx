"use client";
import { useMemo, useState } from "react";
import { ChevronDown, Lock, LockOpen, Minus, Plus, RotateCcw, SlidersHorizontal } from "lucide-react";
import { Sheet } from "@/components/ui";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { cn } from "@/lib/ui";
import { ASSUME_SCORE_MAX } from "@/lib/lockin/assume";
import { clearPick, deltaText, lockAt, lockable, modelLocked, scenarioKey, slotIn, toggleLock, unknownScores, withFork } from "@/lib/lockin/scenario";
import { useAssumeNav } from "./assumeNav";
import { Fork } from "./Fork";
import { useScenario, useScenarios } from "./Scenarios";
import { Tick, TugBar, WinFigure } from "./WinMeter";
import { track } from "@/lib/usage/track";

const keyOf = (t) => `${t.side}:${t.index}`;
const one = (n) => Number(n).toFixed(1);
// a single game past this is off any NBA scoring sheet; the text field on the tile still takes up to 150
const SLIDER_MAX = Math.min(100, ASSUME_SCORE_MAX);

/** The result, pinned to the top of the sheet while the slots scroll under it. */
function Readout({ data, pending, failed, base, themName }) {
  const d = deltaText(data.win, base.win);
  return (
    <div className="sticky top-0 z-10 -mx-4 bg-surface px-4 pb-3 pt-1" data-scenario-readout data-pending={pending ? "" : undefined}>
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
        <p className="text-meta text-secondary">
          You
          <span className="figure block text-lede font-bold text-ink">{data.mine == null ? "—" : <Tick value={data.mine} />}</span>
        </p>
        <p className="text-center">
          <span className="figure block text-hero font-extrabold leading-none tracking-tight" data-scenario-win>
            <WinFigure value={data.win} />
          </span>
          <span className="mt-1 block text-micro text-secondary">
            rough · {d ? <><span className="figure font-semibold text-ink">{d}</span> on no what-ifs</> : "same as no what-ifs"}
          </span>
        </p>
        <p className="min-w-0 text-right text-meta text-secondary">
          <span className="line-clamp-1">{themName ?? "Them"}</span>
          <span className="figure block text-lede font-bold text-ink">{data.theirs == null ? "—" : <Tick value={data.theirs} />}</span>
        </p>
      </div>
      <TugBar value={data.win} className="mt-2" />
      <span aria-hidden="true" className={cn("mt-1 block h-0.5 rounded-full", pending && "scan")} />
      <p className="sr-only" aria-live="polite">{pending ? "" : `Rough win chance ${Math.round(data.win * 100)} percent`}</p>
      {failed && <p className="text-meta text-warn">That one did not load; these are the last figures. Change anything to try again.</p>}
    </div>
  );
}

/** Lock and hold for each open call on one 0 to 100 line, so what moves is visible across all of them. */
function CallLines({ calls }) {
  if (!calls.length) return null;
  return (
    <section aria-labelledby="scenario-calls">
      <h3 id="scenario-calls" className="text-note font-semibold text-ink">Your calls in this scenario</h3>
      <ul className="mt-1.5 space-y-3 rounded-card bg-surface-2 p-3">
        {calls.map((c) => {
          const lock = Math.round(c.win.lock * 100);
          const hold = Math.round(c.win.hold * 100);
          return (
            <li key={c.playerId} data-scenario-call={c.playerId}>
              <p className="flex items-baseline justify-between gap-2 text-meta">
                <span className="min-w-0 font-semibold text-ink">{c.name}</span>
                <span className="figure shrink-0 text-secondary">
                  lock <span className="font-semibold text-accent-text"><Tick value={lock} />%</span> · hold <span className="font-semibold text-info"><Tick value={hold} />%</span>
                </span>
              </p>
              <div aria-hidden="true" className="mt-2 overflow-x-clip px-1.5">
                <div className="relative h-3">
                <span className="absolute inset-x-0 top-1/2 h-px bg-border-strong" />
                <span className="tug-x absolute inset-0" style={{ translate: `${hold}%` }}><span className="absolute left-0 top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-info bg-surface-2" /></span>
                <span className="tug-x absolute inset-0" style={{ translate: `${lock}%` }}><span className="absolute left-0 top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent" /></span>
                </div>
              </div>
              {!c.win.real && <p className="mt-1 text-micro text-secondary">Too close to call</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** One slot: a lock switch that answers at once, and a score you can drag. */
function SlotRow({ t, now, onToggle, onScore, onClear }) {
  const [open, setOpen] = useState(now.score != null);
  const value = t.value ?? t.banked ?? null;
  const score = now.score ?? (value > 0 ? value : t.bench?.occupant?.expected ?? 30);
  const set = (v) => onScore(Math.round(Math.max(0, Math.min(SLIDER_MAX, v)) * 10) / 10);
  const canToggle = lockable(t) || modelLocked(t) || now.pinned;
  const id = `score-${keyOf(t)}`;
  const who = `${t.side === "mine" ? "Your" : "Their"} ${t.label}`;
  const left = t.gamesLeft == null ? null : t.gamesLeft === 0 ? "no games left" : `${t.gamesLeft} ${t.gamesLeft === 1 ? "game" : "games"} left`;
  return (
    <li className="px-3 py-2.5" data-scenario-slot={keyOf(t)}>
      <div className="flex items-center gap-2.5">
        <PlayerAvatar name={t.name ?? t.playerId} team={t.team} playerId={t.playerId} size="sm" decorative />
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)} className="flex min-h-11 min-w-0 flex-1 items-center gap-1 text-left">
          <span className="min-w-0 flex-1">
            <span className="block text-note font-semibold leading-tight text-ink">{t.name}</span>
            <span className="block text-micro text-secondary">
              <span className="sr-only">{who}, </span>
              <span aria-hidden="true">{t.label} · </span>
              {now.score != null ? <span className="figure font-semibold text-accent-text">locked at {one(now.score)}</span> : value > 0 ? <span className="figure">has {one(value)}</span> : "no score yet"}
              {left && ` · ${left}`}
            </span>
          </span>
          <ChevronDown size={16} aria-hidden="true" className={cn("shrink-0 text-secondary transition-transform duration-200", open && "rotate-180")} />
          <span className="sr-only">Try a score</span>
        </button>
        {canToggle && (
          <button
            type="button"
            role="switch"
            aria-checked={now.locked}
            aria-label={`${who} locked`}
            onClick={onToggle}
            className={cn("inline-flex min-h-11 w-24 shrink-0 items-center justify-center gap-1.5 rounded-full text-meta font-semibold transition-colors duration-200", now.locked ? (t.side === "mine" ? "bg-accent-wash text-accent-text ring-1 ring-inset ring-accent-edge" : "bg-them-wash text-them-text ring-1 ring-inset ring-them") : "bg-elevated text-muted")}
          >
            {now.locked ? <Lock key="on" size={14} aria-hidden="true" className="stamp" /> : <LockOpen key="off" size={14} aria-hidden="true" />}
            {now.locked ? "Locked" : "Open"}
          </button>
        )}
      </div>
      {open && (
        <div id={id} className="open-in mt-1.5 rounded-control bg-bg px-3 py-2">
          <div className="flex items-center justify-between gap-2 text-meta text-secondary">
            <label htmlFor={`${id}-r`}>{t.side === "mine" ? "What if you lock him at" : "What if they lock him at"}</label>
            <output htmlFor={`${id}-r`} className="figure text-lede font-bold text-ink">{one(score)}</output>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <button type="button" aria-label="Half a point less" onClick={() => set(score - 0.5)} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink"><Minus size={16} aria-hidden="true" /></button>
            <input id={`${id}-r`} type="range" min={0} max={SLIDER_MAX} step={0.5} value={Math.min(SLIDER_MAX, score)} aria-valuetext={`${one(score)} points`} onChange={(e) => set(Number(e.target.value))} className="score-range min-w-0 flex-1" style={{ "--at": `${(Math.min(SLIDER_MAX, score) / SLIDER_MAX) * 100}%` }} />
            <button type="button" aria-label="Half a point more" onClick={() => set(score + 0.5)} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink"><Plus size={16} aria-hidden="true" /></button>
          </div>
          {now.score != null && (
            <button type="button" onClick={onClear} className="min-h-11 text-meta font-semibold text-accent-text">Back to what he has</button>
          )}
        </div>
      )}
    </li>
  );
}

/** The sheet's body. Mounted fresh each time the sheet opens, so it always starts from the board's own marks. */
function Lab({ mine, theirs, store, themName, onKeep }) {
  const rows = useMemo(() => [...mine, ...theirs].filter((t) => t.choices && t.playerId), [mine, theirs]);
  const [pins, setPins] = useState(store.applied);
  const [fork, setFork] = useState("open");
  const unknown = useMemo(() => unknownScores(rows), [rows]);
  // the fork speaks only for the scores the viewer has not
  const loose = unknown.filter((t) => !pins.some((a) => a.side === t.side && a.slot === t.index));
  const list = useMemo(() => withFork(pins, unknown, fork), [pins, unknown, fork]);
  const live = useScenario(list, { load: store.load, wait: 140 });
  const data = live.data ?? store.board;
  const changed = scenarioKey(list) !== store.board.key;
  const myScores = rows.filter((t) => t.side === "mine" && lockable(t) && !modelLocked(t));
  const allMine = myScores.length > 0 && myScores.every((t) => slotIn(t, pins, unknown, fork).locked);
  const pick = (next) => {
    setPins(next);
    track("whatif_pick");
  };
  const section = (side, title) => {
    const l = rows.filter((t) => t.side === side);
    if (!l.length) return null;
    return (
      <section aria-label={title}>
        <h3 className="text-note font-semibold text-ink">{title}</h3>
        <ul className="mt-1.5 divide-y divide-border overflow-hidden rounded-card bg-surface-2">
          {l.map((t) => (
            <SlotRow key={keyOf(t)} t={t} now={slotIn(t, pins, unknown, fork)} onToggle={() => pick(toggleLock(pins, t, unknown, fork))} onScore={(v) => setPins((p) => lockAt(p, t, v))} onClear={() => pick(clearPick(pins, t))} />
          ))}
        </ul>
      </section>
    );
  };
  return (
    <div className="space-y-4 text-left" data-whatif-panel>
      <Readout data={data} pending={live.pending} failed={live.failed} base={store.board.base} themName={themName} />
      {(loose.length > 0 || fork === "locked") && (
        <section aria-label="Their unknown scores">
          <h3 className="text-note font-semibold text-ink">
            {loose.length === 1 ? "Their 1 unknown score is" : `Their ${loose.length} unknown scores are`}
          </h3>
          <Fork
            className="mt-1.5"
            label="Their unknown scores"
            value={fork}
            onChange={(f) => {
              setFork(f);
              track("whatif_preset", `opp-${f}`);
            }}
            options={[
              { value: "open", label: "Not locked", icon: <LockOpen size={14} aria-hidden="true" /> },
              { value: "locked", label: "All locked", icon: <Lock size={14} aria-hidden="true" /> },
            ]}
          />
          <p className="mt-1.5 text-micro text-secondary">Sleeper hides their locks. The page assumes not locked; slots you set yourself stay as you set them.</p>
        </section>
      )}
      <CallLines calls={data.calls} />
      {section("mine", "Your slots")}
      {myScores.length > 1 && !allMine && (
        <button type="button" data-whatif-preset="lock-mine" onClick={() => pick(myScores.reduce((p, t) => (slotIn(t, p, unknown, fork).locked ? p : toggleLock(p, t, unknown, fork)), pins))} className="min-h-11 w-full rounded-full bg-surface-2 text-note font-semibold text-ink">
          Lock all {myScores.length} of mine as they stand
        </button>
      )}
      {section("theirs", themName ? `${themName}'s slots` : "Their slots")}
      <div className="sticky bottom-[calc((env(safe-area-inset-bottom)+1.25rem)*-1)] -mx-4 -mb-[calc(env(safe-area-inset-bottom)+1.25rem)] flex gap-2 border-t border-border bg-surface px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3">
        <button
          type="button"
          data-whatif-preset="model"
          disabled={!list.length}
          onClick={() => {
            setPins([]);
            setFork("open");
            track("whatif_preset", "model");
          }}
          className="inline-flex min-h-12 items-center gap-1.5 rounded-full bg-elevated px-4 text-note font-semibold text-ink disabled:opacity-50"
        >
          <RotateCcw size={15} aria-hidden="true" />
          Clear
        </button>
        <button type="button" onClick={() => onKeep(list, changed)} className="min-h-12 flex-1 rounded-full bg-accent text-body font-semibold text-accent-ink transition-colors hover:bg-accent-strong">
          {changed ? "Keep on my board" : "Done"}
        </button>
      </div>
    </div>
  );
}

/**
 * What if, live (D253). Flip a lock on either side, drag a score, or switch the reading of the
 * scores nobody can see: the win chance, both projections and every open call answer as you go.
 * Nothing outside the sheet changes until "Keep on my board", which puts the picks in ?assume= as
 * before (marks are kept until changed, D141; chosen scores last the visit).
 */
export function WhatIfPanel({ mine, theirs, themName, compact = false }) {
  const [open, setOpen] = useState(false);
  const [visit, setVisit] = useState(0);
  const { go, pending } = useAssumeNav();
  const store = useScenarios();
  if (!store?.board || ![...mine, ...theirs].some((t) => t.choices)) return null;

  const keep = (list, changed) => {
    setOpen(false);
    if (!changed) return;
    track("whatif_apply", String(list.length));
    // closing the sheet pops its history entry first (Sheet.jsx); navigate after that lands
    let done = false;
    const fire = () => {
      if (done) return;
      done = true;
      go(list);
    };
    window.addEventListener("popstate", fire, { once: true });
    setTimeout(fire, 400);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(v) => {
        if (v) {
          track("whatif_open", compact ? "scoreboard" : "foot");
          setVisit((n) => n + 1);
        }
        setOpen(v);
      }}
      trigger={
        <span className={cn("inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-accent-wash px-3.5 text-meta font-semibold text-accent-text ring-1 ring-inset ring-accent-edge", pending && "animate-pulse motion-reduce:animate-none")} data-whatif-open>
          <SlidersHorizontal size={14} aria-hidden="true" />
          <span>
            What if
            <span className="sr-only">: lock players or try scores, on either side</span>
          </span>
        </span>
      }
      triggerClassName="inline-flex w-auto rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      title="What if?"
    >
      <Lab key={visit} mine={mine} theirs={theirs} store={store} themName={themName} onKeep={keep} />
    </Sheet>
  );
}
