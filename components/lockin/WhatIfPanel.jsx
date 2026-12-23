"use client";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Lock, LockOpen, Minus, Plus, RotateCcw, SlidersHorizontal } from "lucide-react";
import { Sheet } from "@/components/ui";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { cn } from "@/lib/ui";
import { ASSUME_SCORE_MAX } from "@/lib/lockin/assume";
import { clearPick, deltaText, lockAt, lockable, modelLocked, onlySaid, scenarioKey, slotIn, toggleLock, unknownScores, winText, withFork } from "@/lib/lockin/scenario";
import { surname } from "@/lib/lockin/duel";
import { parseTypedScore, withAssume } from "@/lib/lockin/assumeView";
import { shareMark, useAssumeNav } from "./assumeNav";
import { SlotBenchList } from "./AssumeTile";
import { useDeck } from "./PlayerDeck";
import { Fork } from "./Fork";
import { useScenario, useScenarios } from "./Scenarios";
import { Tick, TugBar, WinFigure } from "./WinMeter";
import { track } from "@/lib/usage/track";

const keyOf = (t) => `${t.side}:${t.index}`;
const one = (n) => Number(n).toFixed(1);
// a single game past this is off any NBA scoring sheet; the box and the buttons still go to 150
const SLIDER_MAX = Math.min(100, ASSUME_SCORE_MAX);

/** The result, pinned to the top of the sheet while the slots scroll under it. */
function Readout({ data, pending, failed, base, themName }) {
  const d = deltaText(data.win, base.win);
  return (
    <div className="sticky top-0 z-10 -mx-4 bg-surface px-4 pb-3 pt-1" data-scenario-readout data-pending={pending ? "" : undefined}>
      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
        <p className="text-meta text-secondary">
          You
          <span className="figure block text-lede font-bold text-ink">{data.mine == null ? "—" : <><Tick value={data.mine} /> <span className="text-micro font-normal text-secondary">proj</span></>}</span>
        </p>
        <p className="text-center">
          <span className="figure block text-hero font-extrabold leading-none tracking-tight" data-scenario-win>
            <WinFigure value={data.win} />
          </span>
          <span className="mt-1 block text-micro text-secondary">
            rough · {d ? <><span className="figure font-semibold text-ink">{d}</span> vs no what-ifs</> : "same as no what-ifs"}
          </span>
        </p>
        <p className="min-w-0 text-right text-meta text-secondary">
          <span className="line-clamp-1">{themName ?? "Them"}</span>
          <span className="figure block text-lede font-bold text-ink">{data.theirs == null ? "—" : <><Tick value={data.theirs} /> <span className="text-micro font-normal text-secondary">proj</span></>}</span>
        </p>
      </div>
      <TugBar value={data.win} className="mt-2" />
      <span aria-hidden="true" className={cn("mt-1 block h-0.5 rounded-full", pending && "scan")} />
      <p className="sr-only" aria-live="polite">{pending ? "" : `Rough win chance ${winText(data.win)} percent`}</p>
      {failed && <p className="text-meta text-warn">That one did not load; these are the last figures. Change anything to try again.</p>}
    </div>
  );
}

/** Lock and hold for each open call on one 0 to 100 line, so what moves is visible across all of them. */
function CallLines({ calls, title = "Your calls in this scenario", names = true }) {
  if (!calls.length) return null;
  return (
    <section aria-labelledby="scenario-calls">
      <h3 id="scenario-calls" className="text-note font-semibold text-ink">{title}</h3>
      <ul className="mt-1.5 space-y-3 rounded-card bg-surface-2 p-3">
        {calls.map((c) => {
          const lock = Math.round(c.win.lock * 100);
          const hold = Math.round(c.win.hold * 100);
          return (
            <li key={c.playerId} data-scenario-call={c.playerId}>
              <p className="flex items-baseline justify-between gap-2 text-meta">
                <span className="min-w-0 font-semibold text-ink">{names ? c.name : "Win chance"}</span>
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
function SlotRow({ t, now, onToggle, onScore, onClear, onEdit, onCancel, onInvalid, solo = false }) {
  const [open, setOpen] = useState(solo || now.score != null);
  const [draft, setDraft] = useState(null);
  const value = t.value ?? t.banked ?? null;
  const score = now.score ?? (value > 0 ? value : t.bench?.occupant?.expected ?? 30);
  const input = useRef(null);
  // not a number yet: what was set before he started typing stands, and nothing can be kept (D260)
  const bad = draft != null && draft.trim() !== "" && parseTypedScore(draft) == null;
  const settle = () => {
    setDraft(null);
    onInvalid(false);
  };
  const set = (v) => {
    settle();
    onScore(Math.round(Math.max(0, Math.min(ASSUME_SCORE_MAX, v)) * 10) / 10);
  };
  const type = (text) => {
    const n = parseTypedScore(text);
    setDraft(text);
    onInvalid(n == null && text.trim() !== "");
    if (n == null) onCancel();
    else onScore(n);
  };
  const canToggle = lockable(t) || modelLocked(t) || now.pinned;
  const id = `score-${keyOf(t)}`;
  const who = `${t.side === "mine" ? "Your" : "Their"} ${t.label}`;
  const left = t.gamesLeft == null ? null : t.gamesLeft === 0 ? "no games left" : `${t.gamesLeft} ${t.gamesLeft === 1 ? "game" : "games"} left`;
  return (
    <li className="px-3 py-2.5" data-scenario-slot={keyOf(t)}>
      <div className="flex items-center gap-2.5">
        {!solo && <PlayerAvatar name={t.name ?? t.playerId} team={t.team} playerId={t.playerId} size="sm" decorative />}
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)} className="flex min-h-11 min-w-0 flex-1 items-center gap-1 text-left">
          <span className="min-w-0 flex-1">
            <span className="block text-note font-semibold leading-tight text-ink">{solo ? <><span className="sr-only">{t.name}, </span>{now.locked ? "Locked" : t.key === "benched" && !t.assumed ? "Cannot be locked" : t.key === "unknown" && !t.assumed ? (t.side === "mine" ? "Not locked, as far as we know" : "Sleeper hides whether he is locked") : "Not locked"}</> : t.name}</span>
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
            onClick={() => {
              settle();
              onToggle();
            }}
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
            <input
              ref={input}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              aria-label={`${who} score`}
              value={draft ?? one(score)}
              aria-invalid={bad || undefined}
              aria-describedby={bad ? `${id}-bad` : undefined}
              onFocus={() => draft == null && onEdit()}
              onChange={(e) => type(e.target.value)}
              onBlur={() => !bad && setDraft(null)}
              className="figure min-h-11 w-20 rounded-control bg-surface-2 px-2 text-right text-lede font-bold text-ink focus-visible:outline-2 focus-visible:outline-accent"
            />
          </div>
          <p id={`${id}-bad`} role="status" className="text-meta text-warn empty:hidden">{bad ? `Type a number from 0 to ${ASSUME_SCORE_MAX}.` : ""}</p>
          <div className="mt-1 flex items-center gap-2">
            <button type="button" aria-label="Half a point less" onClick={() => set(score - 0.5)} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink"><Minus size={16} aria-hidden="true" /></button>
            <input id={`${id}-r`} type="range" min={0} max={SLIDER_MAX} step={0.5} value={Math.min(SLIDER_MAX, score)} aria-valuetext={`${one(score)} points`} onChange={(e) => set(Number(e.target.value))} className="score-range min-w-0 flex-1" style={{ "--side": t.side === "mine" ? undefined : "var(--color-them)", "--at": `${(Math.min(SLIDER_MAX, score) / SLIDER_MAX) * 100}%` }} />
            <button type="button" aria-label="Half a point more" onClick={() => set(score + 0.5)} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink"><Plus size={16} aria-hidden="true" /></button>
          </div>
          {now.score != null && (
            <button type="button" onClick={() => { settle(); onClear(); input.current?.focus(); }} className="min-h-11 text-meta font-semibold text-accent-text">Back to what he has</button>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * What the Sleeper app shows, apart from the what-ifs: it is saved for everyone in the league, so it
 * says so and never sits among the things you are only trying (D260).
 */
function Report({ t, onReport }) {
  const at = one(t.value ?? t.banked ?? 0);
  // only a real report can be taken back; a what-if on him never hides the way to make one
  const undo = t.reported || t.said;
  if (!undo && (!lockable(t) || modelLocked(t))) return null;
  return (
    <section aria-label="In Sleeper" className="rounded-card p-3 ring-1 ring-inset ring-border-strong" data-lock-report>
      <button type="button" onClick={() => onReport(t, !undo)} className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full bg-elevated px-3.5 text-note font-semibold text-ink">
        {undo ? <LockOpen size={15} aria-hidden="true" /> : <Lock size={15} aria-hidden="true" className="text-accent-text" />}
        {undo ? "Not locked in Sleeper after all" : t.side === "mine" ? `I already locked this ${at} in Sleeper` : `Sleeper shows this ${at} locked`}
      </button>
      <p className="mt-1.5 text-center text-micro text-secondary">Not a what-if: this updates the board for everyone in the league</p>
    </section>
  );
}

/** The sheet's body. Mounted fresh each time the sheet opens, so it always starts from the board's own marks. */
function Lab({ mine, theirs, store, themName, focus = null, onKeep, onReport, onDetails }) {
  const rows = useMemo(() => [...mine, ...theirs].filter((t) => t.choices && t.playerId), [mine, theirs]);
  const [pins, setPins] = useState(store.applied);
  const [fork, setFork] = useState("open");
  const [every, setEvery] = useState(!focus);
  const [bad, setBad] = useState(false);
  const [round, setRound] = useState(0);
  const before = useRef(pins);
  const more = useRef(null);
  // the button that opened the rest is gone: put focus on what it opened
  const single = !!focus;
  useEffect(() => {
    if (!single || !every) return;
    const h = more.current?.querySelector("h3");
    h?.setAttribute("tabindex", "-1");
    h?.focus();
  }, [every, single]);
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
  const shown = focus ? rows.find((t) => keyOf(t) === keyOf(focus)) ?? null : null;
  const call = shown?.side === "mine" ? data.calls.filter((c) => c.playerId === shown.playerId) : [];
  const slotRow = (t, solo = false) => <SlotRow key={`${keyOf(t)}:${round}`} t={t} solo={solo} now={slotIn(t, pins, unknown, fork)} onToggle={() => pick(toggleLock(pins, t, unknown, fork))} onScore={(v) => setPins((p) => lockAt(p, t, v))} onClear={() => pick(clearPick(pins, t))} onEdit={() => { before.current = pins; }} onCancel={() => setPins(before.current)} onInvalid={setBad} />;
  const section = (side, title) => {
    const l = rows.filter((t) => t.side === side && t !== shown);
    if (!l.length) return null;
    return (
      <section aria-label={title}>
        <h3 className="text-note font-semibold text-ink">{title}</h3>
        <ul className="mt-1.5 divide-y divide-border overflow-hidden rounded-card bg-surface-2">
          {l.map((t) => slotRow(t))}
        </ul>
      </section>
    );
  };
  return (
    <div className="space-y-4 text-left" data-whatif-panel>
      <Readout data={data} pending={live.pending} failed={live.failed} base={store.board.base} themName={themName} />
      {shown && (
        <>
          {shown.key === "benched" && !shown.assumed && <p className="rounded-control bg-surface-2 px-3 py-2 text-note text-ink">He left your lineup after this game, so Sleeper will not lock it. It counts until his next game replaces it.</p>}
          {shown.contradiction && <p className="rounded-control bg-warn-wash px-3 py-2 text-note text-ink">{shown.contradiction}</p>}
          <CallLines calls={call} title="Lock or hold" names={false} />
          <section aria-label="Try it">
            <h3 className="text-note font-semibold text-ink">Try it</h3>
            <ul className="mt-1.5 overflow-hidden rounded-card bg-surface-2">{slotRow(shown, true)}</ul>
          </section>
          <Report t={shown} onReport={onReport} />
          {shown.bench && <SlotBenchList bench={shown.bench} label={shown.label} />}
          {onDetails && (
            <button type="button" onClick={onDetails} className="flex min-h-11 w-full items-center justify-between rounded-control px-1 text-note font-semibold text-accent-text">
              {shown.name}: charts, record and method
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          )}
          {!every && (
            <button type="button" onClick={() => setEvery(true)} className="min-h-11 w-full rounded-full bg-surface-2 text-note font-semibold text-ink">
              Try other players too
            </button>
          )}
        </>
      )}
      {every && (
      <div ref={more} className="space-y-4">
      {loose.length > 0 && (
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
      </div>
      )}
      <div className="sticky bottom-[calc((env(safe-area-inset-bottom)+1.25rem)*-1)] -mx-4 -mb-[calc(env(safe-area-inset-bottom)+1.25rem)] flex gap-2 border-t border-border bg-surface px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3">
        <button
          type="button"
          data-whatif-preset="model"
          disabled={list.every((a) => a.said) && !bad}
          onClick={() => {
            setPins(onlySaid(store.applied));
            setBad(false);
            setRound((n) => n + 1);
            setFork("open");
            track("whatif_preset", "model");
          }}
          className="inline-flex min-h-12 items-center gap-1.5 rounded-full bg-elevated px-4 text-note font-semibold text-ink disabled:opacity-50"
        >
          <RotateCcw size={15} aria-hidden="true" />
          Clear
        </button>
        <button type="button" disabled={bad} onClick={() => onKeep(list, changed)} className="min-h-12 flex-1 rounded-full bg-accent text-body font-semibold text-accent-ink transition-colors hover:bg-accent-strong disabled:opacity-50">
          {changed ? "Keep on my board" : "Done"}
        </button>
      </div>
    </div>
  );
}

const WhatIf = createContext(null);
/** Opens What if: with "mine:0" on that player, with null on every slot. Null when the board has nothing to try. */
export const useWhatIf = () => useContext(WhatIf);

/**
 * What if, live (D253). Flip a lock on either side, drag a score, or switch the reading of the
 * scores nobody can see: the win chance, both projections and every open call answer as you go.
 * Nothing outside the sheet changes until "Keep on my board", which puts the picks in ?assume= as
 * before (marks are kept until changed, D141; chosen scores last the visit).
 * D260: one sheet for the whole box. A tap on a player opens it on him, the button opens it on every slot.
 */
export function WhatIfRoot({ mine, theirs, themName, children }) {
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(null);
  const [visit, setVisit] = useState(0);
  const { go, pending } = useAssumeNav();
  const openDeck = useDeck();
  const store = useScenarios();
  const all = [...mine, ...theirs];
  const usable = !!store?.board && all.some((t) => t.choices);
  const t = focus ? all.find((x) => keyOf(x) === focus) ?? null : null;

  const show = (key) => {
    setFocus(key);
    track("whatif_open", key ? "player" : "scoreboard");
    setVisit((n) => n + 1);
    setOpen(true);
  };
  // closing the sheet pops its history entry first (Sheet.jsx); anything that navigates waits for that
  const closeThen = (fn) => {
    setOpen(false);
    if (!fn) return;
    let done = false;
    const fire = () => {
      if (done) return;
      done = true;
      fn();
    };
    window.addEventListener("popstate", fire, { once: true });
    setTimeout(fire, 400);
  };
  const keep = (list, changed) => {
    if (changed) track("whatif_apply", String(list.length));
    closeThen(changed ? () => go(list) : null);
  };
  // what Sleeper shows, not a what-if: shared with everyone in the league (D195), one tap to undo
  const report = (tile, locked) => {
    const before = store.applied;
    const was = before.find((a) => a.side === tile.side && a.slot === tile.index) ?? null;
    const next = withAssume(before, tile.side, tile.index, locked ? "locked" : tile.reported ? "open" : null, null, locked);
    const sent = shareMark(tile.side, tile.index, was, next.find((a) => a.side === tile.side && a.slot === tile.index) ?? null, !!tile.reported);
    if (locked) store.offerUndo({ text: `${surname(tile.name)} locked at ${one(tile.value ?? tile.banked)}`, side: tile.side, slotIndex: tile.index, before });
    // taking one back: the board must not be read again before the report is gone (2 s at most)
    closeThen(() => (locked ? go(next) : Promise.race([sent, new Promise((r) => setTimeout(r, 2000))]).then(() => go(next))));
  };

  return (
    <WhatIf.Provider value={usable ? show : null}>
      {/* the box answers while the board is worked out again */}
      <div aria-busy={pending || undefined} data-pending={pending ? "" : undefined} className={cn(pending && "animate-pulse motion-reduce:opacity-70 motion-reduce:animate-none")}>{children}</div>
      {usable && (
        <Sheet
          open={open}
          onOpenChange={setOpen}
          title={t ? t.name : "What if?"}
          subtitle={t ? `${t.side === "mine" ? "Your" : "Their"} ${t.label}` : null}
          leading={t ? <PlayerAvatar name={t.name ?? t.playerId} team={t.team} playerId={t.playerId} size="md" decorative /> : null}
        >
          <Lab key={visit} mine={mine} theirs={theirs} store={store} themName={themName} focus={t} onKeep={keep} onReport={report} onDetails={openDeck && t?.side === "mine" ? () => closeThen(() => openDeck(t.playerId)) : null} />
        </Sheet>
      )}
    </WhatIf.Provider>
  );
}

/** Every slot at once, under the win chance it changes. */
export function WhatIfButton() {
  const show = useWhatIf();
  if (!show) return null;
  return (
    <button type="button" aria-haspopup="dialog" onClick={() => show(null)} data-whatif-open className="group -my-1 inline-flex min-h-11 items-center rounded-full focus-visible:outline-2 focus-visible:outline-accent">
      <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent-wash px-3 text-meta font-semibold text-accent-text ring-1 ring-inset ring-accent-edge transition-colors group-active:bg-elevated">
        <SlidersHorizontal size={14} aria-hidden="true" />
        <span>
          What if
          <span className="sr-only">: lock players or try scores, on either side</span>
        </span>
      </span>
    </button>
  );
}
