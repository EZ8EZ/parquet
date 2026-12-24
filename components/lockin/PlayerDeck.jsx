"use client";
import { createContext, startTransition, useCallback, useContext, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Sheet } from "@/components/ui";
import { cn } from "@/lib/ui";
import { useSwipe } from "@/components/ui/useSwipe";
import { track } from "@/lib/usage/track";

/**
 * One controlled Sheet for every player on the board, with previous / next in its
 * footer so a manager can compare players without closing it. Triggers anywhere on
 * the board open it through context (DeckTrigger). A panel's body is rendered on the server
 * when it is first opened (`load`, D254) and kept until the board changes (`stamp`); a newer
 * board's body replaces it in place. Only the open one is mounted. Focus returns to the trigger on close
 * (native modal <dialog>). On a phone, swiping the panel sideways pages too (D236).
 */
const Deck = createContext(null);

export function PlayerDeck({ panels, initialOpen = null, stamp = null, load = null, ask = null, children }) {
  const order = panels.map((p) => p.id);
  const [idx, setIdx] = useState(() => (initialOpen ? order.indexOf(initialOpen) : -1));
  const [isOpen, setOpen] = useState(() => idx >= 0);

  const open = (id) => {
    const i = order.indexOf(id);
    if (i < 0) return;
    setIdx(i);
    setOpen(true);
    track("deck_open");
  };

  const p = idx >= 0 ? panels[idx] : null;
  const { body, failed, retry } = usePanelBody({ panel: isOpen ? p : null, stamp, load, ask });
  const prev = idx > 0 ? panels[idx - 1] : null;
  const next = idx >= 0 && idx < panels.length - 1 ? panels[idx + 1] : null;
  // D236: swipe left for the next player, right for the previous; the panel slides in from that side
  const [dir, setDir] = useState(null);
  const go = (d) => {
    const to = d === "next" ? next : prev;
    if (!to) return;
    setDir(d);
    setIdx(idx + (d === "next" ? 1 : -1));
  };
  const swipe = useSwipe({ onLeft: () => go("next"), onRight: () => go("prev") });
  return (
    <Deck.Provider value={open}>
      {children}
      <Sheet
        open={isOpen && !!p}
        onOpenChange={setOpen}
        title={p?.title}
        leading={p?.leading}
        subtitle={p?.subtitle}
        footer={
          p && panels.length > 1 ? (
            <nav aria-label="Other players" className="grid w-full grid-cols-2 gap-2">
              <PageButton panel={prev} dir="prev" onGo={() => go("prev")} />
              <PageButton panel={next} dir="next" onGo={() => go("next")} />
            </nav>
          ) : null
        }
      >
        <div key={p?.id} {...swipe} data-deck-panel className={dir === "next" ? "slide-from-right" : dir === "prev" ? "slide-from-left" : undefined}>
          {body ??
            (failed ? (
              <div role="alert" className="py-8 text-center text-note text-secondary">
                <p>Could not load his details.</p>
                <button type="button" onClick={retry} className="mt-3 min-h-11 rounded-full bg-surface-2 px-5 font-semibold text-ink">
                  Try again
                </button>
              </div>
            ) : (
              <div role="status" className="space-y-3 pt-4" data-panel-loading>
                <span className="sr-only">Loading</span>
                {["h-24", "h-40", "h-32"].map((k) => (
                  <div key={k} aria-hidden="true" className={cn("animate-pulse rounded-card bg-surface-2 motion-reduce:animate-none", k)} />
                ))}
              </div>
            ))}
        </div>
      </Sheet>
    </Deck.Provider>
  );
}

/** The open panel's body: what came with the page, else fetched once per player and board. */
function usePanelBody({ panel, stamp, load, ask }) {
  const [got, setGot] = useState({}); // player id -> { stamp, body } | { stamp, failed }
  const [tries, setTries] = useState(0);
  const id = panel?.id ?? null;
  const own = panel?.content ?? null;
  const rosterId = ask?.rosterId;
  const assume = ask?.assume;
  const replay = ask?.replay;
  const methodHref = ask?.methodHref;
  const have = id && got[id]?.stamp === stamp && !got[id]?.failed;
  useEffect(() => {
    if (!id || own || have || !load) return;
    let live = true;
    // a transition: the body arrives as server-rendered React and suspends once, and a plain update
    // would hide the whole page behind the route's loading screen while it does (production only)
    const keep = (r) => live && startTransition(() => setGot((g) => ({ ...g, [id]: r })));
    load({ playerId: id, rosterId, assume, replay, methodHref }).then(
      (body) => keep(body ? { stamp, body } : { stamp, failed: true }),
      () => keep({ stamp, failed: true }),
    );
    return () => {
      live = false;
    };
  }, [id, own, have, load, stamp, rosterId, assume, replay, methodHref, tries]);
  const retry = useCallback(() => {
    setGot((g) => ({ ...g, [id]: undefined }));
    setTries((n) => n + 1);
  }, [id]);
  return { body: own ?? got[id]?.body ?? null, failed: !!got[id]?.failed, retry };
}

function PageButton({ panel, dir, onGo }) {
  if (!panel) return <span />;
  const Icon = dir === "prev" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.currentTarget.closest("dialog")?.querySelector('[role="region"]')?.scrollTo?.(0, 0);
        onGo();
      }}
      className={cn(
        "flex min-h-11 min-w-0 items-center gap-1 rounded-full bg-surface-2 px-3.5 text-note font-semibold text-ink transition-colors hover:bg-elevated",
        dir === "next" && "justify-end text-right",
      )}
    >
      {dir === "prev" && <Icon size={16} aria-hidden="true" className="shrink-0" />}
      <span className="min-w-0">
        <span className="sr-only">{dir === "prev" ? "Previous: " : "Next: "}</span>
        {panel.title}
      </span>
      {dir === "next" && <Icon size={16} aria-hidden="true" className="shrink-0" />}
    </button>
  );
}

/** The deck's opener, for client components that open a player from elsewhere (null outside a deck). */
export function useDeck() {
  return useContext(Deck);
}

/**
 * Opens one player's panel in the deck. Children are its visible face, and they are
 * also its accessible name (no aria-label override, WCAG 2.5.3): context a listener
 * needs goes inside the face as sr-only text, and `hint` (usually "Show details") is
 * appended after it.
 */
export function DeckTrigger({ playerId, hint, className, children }) {
  const open = useContext(Deck);
  return (
    <button type="button" aria-haspopup="dialog" onClick={() => open?.(playerId)} className={cn("press block w-full text-left", className)}>
      {children}
      {hint && <span className="sr-only">{hint}</span>}
    </button>
  );
}
