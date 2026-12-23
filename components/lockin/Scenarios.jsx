"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Lock, RotateCcw } from "lucide-react";
import { scenarioKey, scenarioUrl, unknownScores, withFork } from "@/lib/lockin/scenario";
import { shareMark, useAssumeNav } from "./assumeNav";
import { track } from "@/lib/usage/track";

/**
 * Live scenarios on the lock board (D253). One store for every control: figures come from
 * GET /api/lockin/scenario (the board's own engine) and are kept by scenario for as long as the
 * board they belong to. `board` is the page's own scenario, so nothing is fetched for what already
 * shows. Also holds the undo offered after a one-tap lock.
 */
const Ctx = createContext(null);
export const useScenarios = () => useContext(Ctx);

const UNDO_MS = 10_000;

export function ScenarioProvider({ rosterId, stamp, board, applied, theirs, themName, rangeWin = null, children }) {
  const cache = useRef({ stamp: null, map: new Map() });
  const [fork, setForkState] = useState("open");
  const [undo, setUndo] = useState(null);
  const { go } = useAssumeNav();

  const load = useCallback(
    (list) => {
      const key = scenarioKey(list);
      if (board && key === board.key) return Promise.resolve(board);
      const c = cache.current;
      if (c.stamp !== stamp) cache.current = { stamp, map: new Map() };
      const map = cache.current.map;
      if (!map.has(key)) {
        const p = fetch(`${scenarioUrl(rosterId, list)}&v=${encodeURIComponent(stamp ?? "")}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
        map.set(key, p);
        p.catch(() => map.delete(key)); // a failed scenario may be asked for again
      }
      return map.get(key);
    },
    [board, rosterId, stamp],
  );

  // their scores the app cannot see the lock state of, that the viewer has not spoken for
  const unknown = useMemo(() => unknownScores(theirs).filter((t) => !applied.some((a) => a.side === "theirs" && a.slot === t.index)), [theirs, applied]);
  const forkList = useMemo(() => withFork(applied, unknown, "locked"), [applied, unknown]);
  // D254: the full scenario (a second board on the server) is fetched when a reader asks for it, not on every visit
  const locked = useScenario(unknown.length && board && fork === "locked" ? forkList : null, { load });

  useEffect(() => {
    if (!undo) return undefined;
    const t = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [undo]);

  const value = useMemo(
    () => ({
      board,
      applied,
      themName,
      load,
      unknownCount: board ? unknown.length : 0,
      ifLocked: locked.data,
      rangeWin,
      failed: locked.failed,
      fork,
      setFork: (f) => {
        track("scenario_fork", f);
        setForkState(f);
      },
      offerUndo: setUndo,
    }),
    [board, applied, themName, load, unknown.length, locked.data, locked.failed, fork, rangeWin],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-40 mx-auto flex max-w-md justify-center px-4">
        {undo && (
          <div className="toast-in pointer-events-auto flex min-h-12 w-full items-center gap-2.5 rounded-full bg-elevated py-1 pl-4 pr-1.5 text-note text-ink shadow-[var(--shadow-pop)] ring-1 ring-inset ring-border-strong" data-lock-undo>
            <Lock size={16} aria-hidden="true" className="stamp shrink-0 text-accent-text" />
            <span className="min-w-0 flex-1 font-semibold leading-tight">{undo.text}</span>
            <button
              type="button"
              onClick={() => {
                const side = undo.side ?? "mine";
                shareMark(side, undo.slotIndex, { side, slot: undo.slotIndex, state: "locked", said: true }, null);
                go(undo.before);
                setUndo(null);
                track("lock_undo");
              }}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 font-semibold text-accent-text hover:bg-border-strong"
            >
              <RotateCcw size={15} aria-hidden="true" />
              Undo
            </button>
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}

/**
 * The figures for a list, keeping the last ones on screen while the next arrive. `wait` holds a
 * request back until the list has been still that long (a slider being dragged). null: nothing.
 * -> { data, pending, failed }
 */
export function useScenario(list, { load, wait = 0 }) {
  const [state, setState] = useState({ key: null, data: null, failed: false });
  const key = list ? scenarioKey(list) : null;
  const latest = useRef(list);
  useEffect(() => {
    latest.current = list;
  });
  useEffect(() => {
    if (key == null) return undefined;
    let live = true;
    const t = setTimeout(() => {
      load(latest.current).then(
        (data) => live && setState({ key, data, failed: false }),
        () => live && setState((s) => ({ key, data: s.data, failed: true })),
      );
    }, wait);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [key, load, wait]);
  return { data: key == null ? null : state.data, pending: key != null && state.key !== key, failed: state.key === key && state.failed };
}
