"use client";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/ui";
import { useRail } from "./useRail";
import { useSwipe } from "./useSwipe";
import { tabKeyTarget } from "./tabKeys";
import { track } from "@/lib/usage/track";

const noSubscribe = () => () => {};

/**
 * Tabs within a page. `items` = [{ id, label, count?, content }], content rendered
 * on the server and passed in. Inactive panels are `hidden`, so they cost no reading
 * and no layout. Arrow keys, Home and End move between tabs (WAI-ARIA tabs pattern).
 * `variant="segmented"` draws the pill control; the default is an underline bar.
 * `onChange(id)` reports a switch (for a URL or a parent); `value` makes it
 * controlled. A tab's `count` is printed in a small pill beside its label. `param` keeps the
 * open tab in that query parameter with the History API (no server round trip, D169), so a
 * reload, a shared link or the back button lands on the same tab. `spread` (underline only) sets the
 * tabs edge to edge with a tighter gap, so five or six short tabs fit a 390px screen instead of
 * running off it; a rail that still does not fit scrolls from the start as before. `swipe` lets a
 * thumb swipe the panel to the next or previous tab, which slides in from that side (D236).
 */
export function Tabs({ items, label, defaultId, value, onChange, trackAs = null, param = null, variant = "underline", spread = false, swipe = false, className, panelClassName }) {
  const [inner, setInner] = useState(null);
  // Back shows a remembered copy of the page, drawn with the tab it first loaded on; the address has
  // the tab that was open (D271), so until a tap it decides.
  const asked = useSyncExternalStore(noSubscribe, () => (param ? new URLSearchParams(window.location.search).get(param) : null), () => null);
  const active = value ?? inner ?? (items.some((t) => t.id === asked) ? asked : (defaultId ?? items[0]?.id));
  const setActive = (id) => {
    setInner(id);
    onChange?.(id);
    if (param && typeof window !== "undefined") {
      try {
        const u = new URL(window.location.href);
        if (u.searchParams.get(param) !== id) {
          u.searchParams.set(param, id);
          window.history.replaceState(null, "", `${u.pathname}${u.search.replace(/%2C/gi, ",")}${u.hash}`);
        }
      } catch {
        // a URL the browser will not take: the tab still switches
      }
    }
  };
  const base = useId();
  const tabRefs = useRef([]);
  const [railRef, railStyle] = useRail(active);
  // D222: one indicator slides to the open tab (measured after mount; before that, and without
  // script, the open tab draws its own underline or pill)
  const [ind, setInd] = useState(null);
  const activeIdx = items.findIndex((t) => t.id === active);
  useEffect(() => {
    const measure = () => {
      const el = tabRefs.current[activeIdx];
      if (!el || el.offsetWidth === 0) return;
      setInd((prev) => {
        const next = { left: el.offsetLeft, width: el.offsetWidth, glide: prev != null };
        return prev && prev.left === next.left && prev.width === next.width ? prev : next;
      });
    };
    measure();
    const rail = railRef.current;
    const ro = typeof ResizeObserver !== "undefined" && rail ? new ResizeObserver(measure) : null;
    ro?.observe(rail);
    return () => ro?.disconnect();
  }, [activeIdx, items.length, railRef]);

  const onKeyDown = (e, i) => {
    const next = tabKeyTarget(e.key, i, items.length);
    if (next == null) return;
    e.preventDefault();
    setActive(items[next].id);
    tabRefs.current[next]?.focus();
  };

  const [slide, setSlide] = useState(null);
  const step = (d) => {
    const to = items[activeIdx + d];
    if (!to) return;
    setSlide(d > 0 ? "slide-from-right" : "slide-from-left");
    setActive(to.id);
    if (trackAs) track(`${trackAs}_swipe`, to.id);
    // a swipe from deep in a long panel lands at the top of the new one, under the sticky header
    const top = railRef.current?.getBoundingClientRect().top;
    if (top != null && top < 0) window.scrollBy({ top: top - 72 });
  };
  const swipeHandlers = useSwipe({ onLeft: () => step(1), onRight: () => step(-1) });

  const seg = variant === "segmented";
  return (
    <div className={className}>
      <div
        ref={railRef}
        role="tablist"
        aria-label={label}
        className={cn(
          "no-scrollbar relative flex overflow-x-auto",
          seg ? "gap-1 rounded-full bg-surface p-1" : cn("border-b border-border", spread ? "justify-between gap-3" : "gap-5"),
        )}
        style={railStyle}
      >
        {ind && (
          <span
            aria-hidden="true"
            className={cn("tab-ind pointer-events-none absolute left-0", seg ? "inset-y-1 rounded-full bg-accent-wash" : "bottom-0 h-0.5 rounded-full bg-accent", ind.glide && "tab-ind-glide")}
            style={{ width: ind.width, transform: `translateX(${ind.left}px)` }}
          />
        )}
        {items.map((t, i) => {
          const selected = t.id === active;
          return (
            <button
              key={t.id}
              ref={(el) => (tabRefs.current[i] = el)}
              type="button"
              role="tab"
              id={`${base}-tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`${base}-panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              data-active={selected ? "true" : undefined}
              onClick={() => {
                setSlide(null);
                setActive(t.id);
                if (trackAs) track(`${trackAs}_tab`, t.id);
              }}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-note font-semibold transition-colors",
                seg
                  ? cn("relative flex-[1_0_0%] rounded-full px-3", selected ? cn(!ind && "bg-accent-wash", "text-accent-text") : "text-secondary hover:text-ink")
                  : cn(
                      "-mb-px shrink-0 border-b-2",
                      spread ? "px-0" : "px-0.5",
                      selected ? cn(ind ? "border-transparent" : "border-accent", "text-accent-text") : "border-transparent text-secondary hover:text-ink",
                    ),
              )}
            >
              {t.label}
              {t.count != null && (
                <span
                  className={cn(
                    "rounded-full px-1.5 figure text-micro",
                    selected ? "bg-accent-wash text-accent-text" : "bg-surface-2 text-secondary",
                  )}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {items.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${base}-panel-${t.id}`}
          aria-labelledby={`${base}-tab-${t.id}`}
          hidden={t.id !== active}
          className={cn("tab-panel pt-3", panelClassName, swipe && t.id === active && slide)}
          {...(swipe ? swipeHandlers : null)}
        >
          {t.content}
        </div>
      ))}
    </div>
  );
}
